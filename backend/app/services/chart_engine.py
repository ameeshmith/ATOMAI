"""Visualization engine: automatic chart selection and Recharts-ready formatting."""

from typing import Any, Optional
import pandas as pd
from ..schemas import ChartSeries, ChartSpec


PALETTE = ["#0F172A", "#2563EB", "#059669", "#D97706", "#DC2626", "#64748B", "#7C3AED"]


def build_chart_from_sql_result(
    columns: list[str],
    rows: list[dict[str, Any]],
    question: str = "",
    preferred_type: Optional[str] = None,
    title: Optional[str] = None,
) -> Optional[ChartSpec]:
    """Automatically choose an appropriate chart type and build a ChartSpec from query results."""
    if not rows or len(columns) < 2:
        return None

    df = pd.DataFrame(rows)
    if df.empty:
        return None

    # Identify numeric vs non-numeric columns in result
    numeric_cols = []
    non_numeric_cols = []
    for col in columns:
        coerced = pd.to_numeric(df[col], errors="coerce")
        if coerced.notna().sum() >= max(1, int(len(df) * 0.7)):
            df[col] = coerced
            numeric_cols.append(col)
        else:
            non_numeric_cols.append(col)

    if not numeric_cols:
        return None

    q_lower = question.lower()

    # Determine x_key and y_keys
    if non_numeric_cols:
        x_key = non_numeric_cols[0]
        y_cols = numeric_cols[:3]
    else:
        # Both x and y are numeric -> scatter or line
        x_key = columns[0]
        y_cols = [c for c in numeric_cols if c != x_key][:2]
        if not y_cols:
            return None

    # Auto-select chart type
    chart_type = preferred_type
    if not chart_type:
        x_lower = x_key.lower()
        is_time = any(k in x_lower for k in ("date", "month", "year", "week", "day", "period", "time"))
        if is_time or any(k in q_lower for k in ("trend", "monthly", "over time", "timeline", "forecast")):
            chart_type = "line"
        elif not non_numeric_cols and len(df) > 10:
            chart_type = "scatter"
        elif ("share" in q_lower or "proportion" in q_lower or "breakdown" in q_lower) and len(df) <= 7 and len(y_cols) == 1:
            chart_type = "pie"
        elif "distribution" in q_lower or "histogram" in q_lower:
            chart_type = "histogram"
        else:
            chart_type = "bar"

    y_series = [
        ChartSeries(
            key=col,
            label=col.replace("_", " ").title(),
            color=PALETTE[i % len(PALETTE)],
        )
        for i, col in enumerate(y_cols)
    ]

    clean_rows = df.head(60).where(pd.notnull(df), None).to_dict(orient="records")
    chart_title = title or (
        f"{', '.join(s.label for s in y_series)} by {x_key.replace('_', ' ').title()}"
    )

    return ChartSpec(
        chart_type=chart_type,  # type: ignore[arg-type]
        title=chart_title,
        x_key=x_key,
        y_keys=y_series,
        data=clean_rows,
        x_label=x_key.replace("_", " ").title(),
        y_label=y_series[0].label if y_series else None,
    )
