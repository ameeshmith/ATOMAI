"""Data ingestion engine for CSV and XLSX files with DuckDB storage."""

import re
from pathlib import Path
from typing import Tuple
import duckdb
import pandas as pd

from ..config import DUCKDB_PATH


ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}


def sanitize_column_name(name: str, existing: set[str]) -> str:
    """Normalize column names into clean SQL-safe identifiers."""
    clean = re.sub(r"[^a-zA-Z0-9_]+", "_", str(name).strip()).strip("_").lower()
    if not clean or clean[0].isdigit():
        clean = f"col_{clean}" if clean else "col"
    candidate = clean
    counter = 1
    while candidate in existing:
        candidate = f"{clean}_{counter}"
        counter += 1
    existing.add(candidate)
    return candidate


def read_dataset_file(file_path: Path) -> Tuple[pd.DataFrame, str]:
    """Validate and read a CSV or Excel dataset into a Pandas DataFrame."""
    suffix = file_path.suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Unsupported file format '{suffix}'. Please upload a CSV or XLSX file.")

    if not file_path.exists() or file_path.stat().st_size == 0:
        raise ValueError("Uploaded file is empty.")

    try:
        if suffix == ".csv":
            df = pd.read_csv(file_path, low_memory=False)
            file_type = "csv"
        else:
            df = pd.read_excel(file_path, engine="openpyxl")
            file_type = "xlsx"
    except Exception as exc:
        raise ValueError(f"Failed to parse {suffix.upper()} file: {exc}") from exc

    if df.empty or len(df.columns) == 0:
        raise ValueError("The uploaded dataset contains no rows or columns.")

    # Normalize column names for reliable DuckDB SQL querying
    seen: set[str] = set()
    df.columns = [sanitize_column_name(c, seen) for c in df.columns]

    # Attempt to parse date-like string columns
    for col in df.columns:
        if df[col].dtype == object:
            sample = df[col].dropna().astype(str).head(50)
            if len(sample) > 0 and ("date" in col or "time" in col or sample.str.match(r"^\d{4}-\d{2}-\d{2}").mean() > 0.7):
                parsed = pd.to_datetime(df[col], errors="coerce")
                if parsed.notna().sum() >= max(1, int(len(df[col].dropna()) * 0.7)):
                    df[col] = parsed

    return df, file_type


def store_in_duckdb(df: pd.DataFrame, table_name: str) -> None:
    """Persist a DataFrame into a dedicated DuckDB table."""
    conn = duckdb.connect(str(DUCKDB_PATH))
    try:
        conn.register("temp_df", df)
        conn.execute(f'CREATE OR REPLACE TABLE "{table_name}" AS SELECT * FROM temp_df')
    finally:
        conn.close()


def drop_from_duckdb(table_name: str) -> None:
    """Remove a dataset table from DuckDB if it exists."""
    conn = duckdb.connect(str(DUCKDB_PATH))
    try:
        conn.execute(f'DROP TABLE IF EXISTS "{table_name}"')
    finally:
        conn.close()
