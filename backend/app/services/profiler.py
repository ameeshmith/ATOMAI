"""Data profiling engine for statistical summaries, distributions, and quality metrics."""

from typing import Any
import numpy as np
import pandas as pd

from ..schemas import ColumnProfile, DatasetProfile


def _safe_float(val: Any) -> float | None:
    if val is None or pd.isna(val) or np.isinf(val):
        return None
    return round(float(val), 4)


def _detect_semantic_type(series: pd.Series) -> str:
    if pd.api.types.is_bool_dtype(series):
        return "boolean"
    if pd.api.types.is_datetime64_any_dtype(series):
        return "datetime"
    if pd.api.types.is_numeric_dtype(series):
        return "numerical"
    non_null = series.dropna()
    if len(non_null) == 0:
        return "categorical"
    unique_ratio = non_null.nunique() / max(1, len(non_null))
    avg_len = non_null.astype(str).str.len().mean()
    if unique_ratio > 0.85 and avg_len > 30:
        return "text"
    return "categorical"


def profile_dataframe(df: pd.DataFrame, dataset_id: str, name: str) -> DatasetProfile:
    """Generate a comprehensive statistical profile of a DataFrame."""
    row_count = int(len(df))
    col_count = int(len(df.columns))
    total_cells = max(1, row_count * col_count)
    missing_values = int(df.isna().sum().sum())
    missing_pct = round((missing_values / total_cells) * 100, 2)
    duplicate_rows = int(df.duplicated().sum())

    # Data quality score (0-100): penalize missingness and duplicates
    dup_pct = (duplicate_rows / max(1, row_count)) * 100
    quality_score = round(max(0.0, min(100.0, 100.0 - (missing_pct * 1.5) - (dup_pct * 1.2))), 1)

    numerical_cols: list[str] = []
    categorical_cols: list[str] = []
    datetime_cols: list[str] = []
    column_profiles: list[ColumnProfile] = []

    for col in df.columns:
        s = df[col]
        semantic = _detect_semantic_type(s)
        if semantic == "numerical":
            numerical_cols.append(col)
        elif semantic == "datetime":
            datetime_cols.append(col)
        elif semantic in ("categorical", "boolean"):
            categorical_cols.append(col)

        non_null = s.dropna()
        non_null_count = int(len(non_null))
        col_missing = int(s.isna().sum())
        col_missing_pct = round((col_missing / max(1, row_count)) * 100, 2)
        unique_count = int(non_null.nunique())

        mean_v = median_v = std_v = q25_v = q75_v = None
        min_v: Any = None
        max_v: Any = None
        top_values: list[dict[str, Any]] = []
        histogram: list[dict[str, Any]] = []

        if semantic == "numerical" and non_null_count > 0:
            numeric_s = pd.to_numeric(non_null, errors="coerce").dropna()
            if len(numeric_s) > 0:
                mean_v = _safe_float(numeric_s.mean())
                median_v = _safe_float(numeric_s.median())
                std_v = _safe_float(numeric_s.std())
                min_v = _safe_float(numeric_s.min())
                max_v = _safe_float(numeric_s.max())
                q25_v = _safe_float(numeric_s.quantile(0.25))
                q75_v = _safe_float(numeric_s.quantile(0.75))

                # Histogram (up to 12 bins)
                if numeric_s.nunique() > 1:
                    counts, edges = np.histogram(numeric_s, bins=min(12, max(4, numeric_s.nunique())))
                    for idx, count in enumerate(counts):
                        histogram.append(
                            {
                                "bin": f"{edges[idx]:.1f}-{edges[idx+1]:.1f}",
                                "start": round(float(edges[idx]), 2),
                                "end": round(float(edges[idx+1]), 2),
                                "count": int(count),
                            }
                        )
        elif semantic == "datetime" and non_null_count > 0:
            min_v = str(non_null.min())[:10]
            max_v = str(non_null.max())[:10]
        else:
            if non_null_count > 0:
                vc = non_null.astype(str).value_counts().head(8)
                top_values = [
                    {
                        "value": str(k),
                        "count": int(v),
                        "pct": round((int(v) / max(1, non_null_count)) * 100, 1),
                    }
                    for k, v in vc.items()
                ]

        column_profiles.append(
            ColumnProfile(
                name=col,
                dtype=str(s.dtype),
                semantic_type=semantic,  # type: ignore[arg-type]
                non_null_count=non_null_count,
                missing_count=col_missing,
                missing_pct=col_missing_pct,
                unique_count=unique_count,
                mean=mean_v,
                median=median_v,
                std=std_v,
                min=min_v,
                max=max_v,
                q25=q25_v,
                q75=q75_v,
                top_values=top_values,
                histogram=histogram,
            )
        )

    # Correlation matrix for numerical columns (up to 8 columns)
    correlations: list[dict[str, Any]] = []
    corr_cols = numerical_cols[:8]
    if len(corr_cols) >= 2:
        corr_df = df[corr_cols].corr(numeric_only=True).fillna(0.0)
        for c1 in corr_cols:
            for c2 in corr_cols:
                correlations.append(
                    {
                        "x": c1,
                        "y": c2,
                        "value": round(float(corr_df.loc[c1, c2]), 3),
                    }
                )

    return DatasetProfile(
        dataset_id=dataset_id,
        name=name,
        row_count=row_count,
        column_count=col_count,
        missing_values=missing_values,
        missing_pct=missing_pct,
        duplicate_rows=duplicate_rows,
        data_quality_score=quality_score,
        numerical_columns=numerical_cols,
        categorical_columns=categorical_cols,
        datetime_columns=datetime_cols,
        columns=column_profiles,
        correlations=correlations,
    )
