"""Safe read-only DuckDB SQL validation and execution engine."""

import re
import time
from typing import Any
import duckdb
import pandas as pd

from ..config import DUCKDB_PATH


FORBIDDEN_SQL_KEYWORDS = (
    "INSERT",
    "UPDATE",
    "DELETE",
    "DROP",
    "ALTER",
    "CREATE",
    "REPLACE",
    "TRUNCATE",
    "ATTACH",
    "DETACH",
    "COPY",
    "EXPORT",
    "IMPORT",
    "PRAGMA",
    "CALL",
    "EXECUTE",
    "MERGE",
    "GRANT",
    "REVOKE",
)


def validate_read_only_sql(sql: str) -> str:
    """Ensure SQL is a single read-only SELECT or WITH query."""
    cleaned = sql.strip()
    # Strip markdown code fences if present
    cleaned = re.sub(r"^```(?:sql)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    cleaned = cleaned.strip().rstrip(";")

    if not cleaned:
        raise ValueError("SQL query is empty.")

    # Disallow multiple statements
    if ";" in cleaned:
        raise ValueError("Multiple SQL statements are not permitted.")

    upper = cleaned.upper()
    if not (upper.startswith("SELECT") or upper.startswith("WITH")):
        raise ValueError("Only read-only SELECT or WITH queries are permitted.")

    for kw in FORBIDDEN_SQL_KEYWORDS:
        if re.search(rf"\b{kw}\b", upper):
            raise ValueError(f"Disallowed SQL keyword detected: {kw}")

    return cleaned


def normalize_dataset_table_reference(sql: str, actual_table: str) -> str:
    """Replace generic `FROM dataset` / `JOIN dataset` with the actual DuckDB table name."""
    return re.sub(
        r'\b(FROM|JOIN)\s+"?dataset"?\b',
        rf'\1 "{actual_table}"',
        sql,
        flags=re.IGNORECASE,
    )


def _serialize_value(val: Any) -> Any:
    if val is None or pd.isna(val):
        return None
    if isinstance(val, (pd.Timestamp,)):
        return val.isoformat()[:19]
    if hasattr(val, "item"):
        val = val.item()
    if isinstance(val, float):
        return round(val, 4)
    return val


def execute_sql_query(sql: str, actual_table: str, max_rows: int = 500) -> dict[str, Any]:
    """Validate and execute a read-only SQL query against DuckDB."""
    validated = validate_read_only_sql(sql)
    bound_sql = normalize_dataset_table_reference(validated, actual_table)

    start = time.perf_counter()
    conn = duckdb.connect(str(DUCKDB_PATH), read_only=True)
    try:
        rel = conn.sql(bound_sql)
        df = rel.df()
    except Exception as exc:
        raise ValueError(f"SQL execution error: {exc}") from exc
    finally:
        conn.close()

    elapsed_ms = int((time.perf_counter() - start) * 1000)

    if len(df) > max_rows:
        df = df.head(max_rows)

    columns = [str(c) for c in df.columns]
    rows: list[dict[str, Any]] = []
    for _, row in df.iterrows():
        rows.append({col: _serialize_value(row[col]) for col in columns})

    return {
        "sql": validated,
        "columns": columns,
        "rows": rows,
        "row_count": len(rows),
        "execution_ms": elapsed_ms,
    }


def load_table_dataframe(actual_table: str) -> pd.DataFrame:
    """Load an entire dataset table from DuckDB as a Pandas DataFrame."""
    conn = duckdb.connect(str(DUCKDB_PATH), read_only=True)
    try:
        return conn.sql(f'SELECT * FROM "{actual_table}"').df()
    finally:
        conn.close()
