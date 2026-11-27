"""Predefined Python statistical and ML analysis engine (no arbitrary LLM code execution)."""

from typing import Any, Optional
import numpy as np
import pandas as pd
from scipy import stats
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LinearRegression


def run_correlation_analysis(df: pd.DataFrame, target_col: Optional[str] = None) -> dict[str, Any]:
    """Compute Pearson correlation matrix and top correlated pairs."""
    num_df = df.select_dtypes(include=[np.number]).dropna(axis=1, how="all")
    if num_df.shape[1] < 2:
        return {"error": "At least two numerical columns are required for correlation analysis."}

    corr_matrix = num_df.corr().fillna(0.0)
    pairs: list[dict[str, Any]] = []
    cols = list(corr_matrix.columns)

    for i in range(len(cols)):
        for j in range(i + 1, len(cols)):
            c1, c2 = cols[i], cols[j]
            if target_col and target_col not in (c1, c2):
                continue
            r_val = float(corr_matrix.loc[c1, c2])
            # Compute p-value on pairwise non-null rows
            valid = num_df[[c1, c2]].dropna()
            p_val = None
            if len(valid) >= 3 and valid[c1].std() > 0 and valid[c2].std() > 0:
                _, p = stats.pearsonr(valid[c1], valid[c2])
                p_val = round(float(p), 5)
            pairs.append(
                {
                    "column_a": c1,
                    "column_b": c2,
                    "correlation": round(r_val, 4),
                    "abs_correlation": round(abs(r_val), 4),
                    "p_value": p_val,
                    "strength": (
                        "strong" if abs(r_val) >= 0.7 else "moderate" if abs(r_val) >= 0.4 else "weak"
                    ),
                }
            )

    pairs.sort(key=lambda x: x["abs_correlation"], reverse=True)
    heatmap_data = [
        {"x": c1, "y": c2, "value": round(float(corr_matrix.loc[c1, c2]), 3)}
        for c1 in cols[:8]
        for c2 in cols[:8]
    ]
    return {
        "pairs": pairs[:15],
        "heatmap": heatmap_data,
        "columns": cols[:8],
    }


def run_outlier_detection(df: pd.DataFrame, metric_col: Optional[str] = None) -> dict[str, Any]:
    """Detect statistical anomalies using IQR and IsolationForest."""
    num_cols = list(df.select_dtypes(include=[np.number]).columns)
    if not num_cols:
        return {"error": "No numerical columns available for outlier detection."}

    target = metric_col if metric_col in num_cols else (
        "revenue" if "revenue" in num_cols else num_cols[0]
    )
    series = pd.to_numeric(df[target], errors="coerce").dropna()
    if len(series) < 10:
        return {"error": f"Insufficient data in '{target}' for outlier detection."}

    q1 = float(series.quantile(0.25))
    q3 = float(series.quantile(0.75))
    iqr = q3 - q1
    lower_bound = q1 - 1.5 * iqr
    upper_bound = q3 + 1.5 * iqr

    # Also compute z-scores
    mean_val = float(series.mean())
    std_val = float(series.std()) or 1.0
    z_scores = (series - mean_val) / std_val

    # Multivariate IsolationForest when >= 2 numeric cols
    iso_flags = pd.Series(False, index=df.index)
    iso_cols = [c for c in num_cols if df[c].notna().sum() > 20][:5]
    if len(iso_cols) >= 2:
        clean_sub = df[iso_cols].dropna()
        if len(clean_sub) >= 25:
            clf = IsolationForest(contamination=0.015, random_state=42)
            preds = clf.fit_predict(clean_sub)
            iso_flags.loc[clean_sub.index] = preds == -1

    extreme_mask = (df[target] > upper_bound) | (df[target] < lower_bound) | (z_scores.reindex(df.index).abs() > 3.0)
    combined_mask = extreme_mask | iso_flags

    outliers_df = df[combined_mask].copy()
    outliers_df["_z_score"] = z_scores.reindex(outliers_df.index).round(2)
    outliers_df = outliers_df.sort_values(by=target, ascending=False).head(25)

    # Clean NaN for JSON serialization
    records = outliers_df.replace({np.nan: None}).to_dict(orient="records")
    for rec in records:
        for k, v in list(rec.items()):
            if isinstance(v, pd.Timestamp):
                rec[k] = v.isoformat()[:10]

    return {
        "target_column": target,
        "total_rows": int(len(df)),
        "outlier_count": int(combined_mask.sum()),
        "outlier_pct": round((int(combined_mask.sum()) / max(1, len(df))) * 100, 2),
        "mean": round(mean_val, 2),
        "median": round(float(series.median()), 2),
        "iqr_upper": round(upper_bound, 2),
        "iqr_lower": round(lower_bound, 2),
        "sample_outliers": records,
    }


def run_trend_and_forecast(
    df: pd.DataFrame,
    date_col: Optional[str] = None,
    metric_col: Optional[str] = None,
    periods_ahead: int = 3,
) -> dict[str, Any]:
    """Analyze monthly time-series trend and produce a linear regression forecast."""
    dt_cols = [c for c in df.columns if pd.api.types.is_datetime64_any_dtype(df[c])]
    if not dt_cols:
        # Try finding date-named column
        for c in df.columns:
            if "date" in c or "time" in c:
                parsed = pd.to_datetime(df[c], errors="coerce")
                if parsed.notna().sum() >= 10:
                    df = df.copy()
                    df[c] = parsed
                    dt_cols.append(c)
                    break

    if not dt_cols:
        return {"error": "No date/datetime column found for time-series trend analysis."}

    dcol = date_col if date_col in dt_cols else dt_cols[0]
    num_cols = list(df.select_dtypes(include=[np.number]).columns)
    if not num_cols:
        return {"error": "No numerical metric column found for trend analysis."}

    mcol = metric_col if metric_col in num_cols else (
        "revenue" if "revenue" in num_cols else num_cols[0]
    )

    ts = df[[dcol, mcol]].dropna().copy()
    ts["period"] = ts[dcol].dt.to_period("M").astype(str)
    monthly = ts.groupby("period", as_index=False)[mcol].sum().sort_values("period")

    if len(monthly) < 3:
        return {"error": "At least 3 time periods are needed for trend and forecast analysis."}

    X = np.arange(len(monthly)).reshape(-1, 1)
    y = monthly[mcol].values
    model = LinearRegression()
    model.fit(X, y)
    slope = float(model.coef_[0])
    r2 = float(model.score(X, y))

    # Build historical + forecast series
    last_period = pd.Period(monthly["period"].iloc[-1], freq="M")
    series_data = [
        {
            "period": row["period"],
            "actual": round(float(row[mcol]), 2),
            "trend": round(float(model.predict([[i]])[0]), 2),
            "forecast": None,
        }
        for i, (_, row) in enumerate(monthly.iterrows())
    ]

    for step in range(1, periods_ahead + 1):
        idx = len(monthly) - 1 + step
        next_p = str(last_period + step)
        pred_val = max(0.0, float(model.predict([[idx]])[0]))
        series_data.append(
            {
                "period": next_p,
                "actual": None,
                "trend": round(pred_val, 2),
                "forecast": round(pred_val, 2),
            }
        )

    first_val = float(monthly[mcol].iloc[0]) or 1.0
    last_val = float(monthly[mcol].iloc[-1])
    overall_growth_pct = round(((last_val - first_val) / abs(first_val)) * 100, 2)

    return {
        "date_column": dcol,
        "metric_column": mcol,
        "periods": len(monthly),
        "slope_per_month": round(slope, 2),
        "r_squared": round(r2, 4),
        "overall_change_pct": overall_growth_pct,
        "peak_period": str(monthly.loc[monthly[mcol].idxmax(), "period"]),
        "peak_value": round(float(monthly[mcol].max()), 2),
        "low_period": str(monthly.loc[monthly[mcol].idxmin(), "period"]),
        "low_value": round(float(monthly[mcol].min()), 2),
        "series": series_data,
    }


def run_regression_analysis(df: pd.DataFrame, target_col: str, feature_cols: list[str]) -> dict[str, Any]:
    """Fit a linear regression model and report feature coefficients and R^2."""
    valid_features = [c for c in feature_cols if c in df.columns and c != target_col and pd.api.types.is_numeric_dtype(df[c])]
    if target_col not in df.columns or not valid_features:
        return {"error": "Valid target and numerical feature columns are required for regression."}

    sub = df[[target_col] + valid_features].dropna()
    if len(sub) < 15:
        return {"error": "Not enough non-null rows for regression."}

    X = sub[valid_features].values
    y = sub[target_col].values
    model = LinearRegression()
    model.fit(X, y)
    r2 = float(model.score(X, y))

    coefficients = [
        {"feature": f, "coefficient": round(float(c), 4)}
        for f, c in zip(valid_features, model.coef_)
    ]
    return {
        "target": target_col,
        "features": valid_features,
        "r_squared": round(r2, 4),
        "intercept": round(float(model.intercept_), 4),
        "coefficients": coefficients,
        "sample_size": int(len(sub)),
    }


def run_group_comparison(df: pd.DataFrame, group_col: str, metric_col: str) -> dict[str, Any]:
    """Compare distributions across categories with ANOVA/Kruskal test."""
    if group_col not in df.columns or metric_col not in df.columns:
        return {"error": "Invalid group or metric column."}

    grouped = df.groupby(group_col, dropna=True)[metric_col].agg(["count", "sum", "mean", "median", "std"]).reset_index()
    grouped = grouped.sort_values("sum", ascending=False).head(15)

    groups_arrays = [
        g[metric_col].dropna().values
        for _, g in df.groupby(group_col)
        if len(g[metric_col].dropna()) >= 3
    ]
    p_value = None
    if len(groups_arrays) >= 2:
        try:
            _, p = stats.f_oneway(*groups_arrays[:10])
            if not np.isnan(p):
                p_value = round(float(p), 5)
        except Exception:
            p_value = None

    summary_rows = []
    for _, r in grouped.iterrows():
        summary_rows.append(
            {
                group_col: str(r[group_col]),
                "count": int(r["count"]),
                "sum": round(float(r["sum"]), 2),
                "mean": round(float(r["mean"]), 2),
                "median": round(float(r["median"]), 2),
                "std": round(float(r["std"]), 2) if not pd.isna(r["std"]) else 0.0,
            }
        )

    return {
        "group_column": group_col,
        "metric_column": metric_col,
        "anova_p_value": p_value,
        "statistically_significant": bool(p_value is not None and p_value < 0.05),
        "groups": summary_rows,
    }
