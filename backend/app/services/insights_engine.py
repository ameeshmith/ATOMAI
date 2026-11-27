"""Automated insight discovery engine grounded in actual statistical calculations."""

import uuid
import numpy as np
import pandas as pd

from ..schemas import DatasetProfile, InsightItem
from .python_engine import run_correlation_analysis, run_outlier_detection, run_trend_and_forecast


def generate_dataset_insights(df: pd.DataFrame, profile: DatasetProfile) -> list[InsightItem]:
    """Discover categorized, data-grounded insights for a dataset."""
    insights: list[InsightItem] = []

    num_cols = profile.numerical_columns
    cat_cols = profile.categorical_columns
    dt_cols = profile.datetime_columns

    # Pick primary metric column (prefer revenue, sales, amount, total, price, etc.)
    primary_metric = None
    for preferred in ("revenue", "sales", "total", "amount", "profit", "price", "value"):
        for c in num_cols:
            if preferred in c.lower():
                primary_metric = c
                break
        if primary_metric:
            break
    if not primary_metric and num_cols:
        primary_metric = num_cols[0]

    # 1. Trend insight
    if dt_cols and primary_metric:
        trend = run_trend_and_forecast(df, date_col=dt_cols[0], metric_col=primary_metric)
        if "error" not in trend:
            chg = trend["overall_change_pct"]
            direction = "upward" if chg > 5 else "downward" if chg < -5 else "stable"
            insights.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="Trends",
                    title=f"{primary_metric.replace('_', ' ').title()} shows a {direction} trajectory ({chg:+.1f}%)",
                    description=(
                        f"Across {trend['periods']} monthly periods, {primary_metric.replace('_', ' ')} peaked in "
                        f"{trend['peak_period']} ({trend['peak_value']:,.2f}) and reached its lowest point in "
                        f"{trend['low_period']} ({trend['low_value']:,.2f})."
                    ),
                    metric_value=f"{chg:+.1f}%",
                    severity="positive" if chg >= 0 else "warning",
                )
            )

    # 2. Category Performance insight
    if cat_cols and primary_metric:
        # Pick best categorical column with 2-15 unique values
        best_cat = None
        for c in cat_cols:
            u = df[c].nunique(dropna=True)
            if 2 <= u <= 15:
                best_cat = c
                break
        if best_cat:
            grouped = df.groupby(best_cat, dropna=True)[primary_metric].sum().sort_values(ascending=False)
            total_val = float(grouped.sum()) or 1.0
            top_name = str(grouped.index[0])
            top_val = float(grouped.iloc[0])
            top_share = (top_val / total_val) * 100
            insights.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="Performance",
                    title=f"'{top_name}' leads {best_cat.replace('_', ' ')} with {top_share:.1f}% share",
                    description=(
                        f"In {best_cat.replace('_', ' ')}, '{top_name}' generated {top_val:,.2f} in total "
                        f"{primary_metric.replace('_', ' ')}, accounting for {top_share:.1f}% of the dataset total ({total_val:,.2f})."
                    ),
                    metric_value=f"{top_share:.1f}%",
                    severity="positive",
                )
            )

    # 3. Anomaly detection insight
    if primary_metric:
        outliers = run_outlier_detection(df, metric_col=primary_metric)
        if "error" not in outliers and outliers["outlier_count"] > 0:
            insights.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="Anomalies",
                    title=f"{outliers['outlier_count']} statistical outliers detected in {primary_metric.replace('_', ' ')}",
                    description=(
                        f"{outliers['outlier_pct']}% of records fall outside expected IQR/multivariate bounds "
                        f"(median: {outliers['median']:,.2f}, upper IQR threshold: {outliers['iqr_upper']:,.2f}). "
                        f"Inspecting these records can reveal bulk orders or data entry anomalies."
                    ),
                    metric_value=f"{outliers['outlier_count']} rows",
                    severity="warning",
                )
            )

    # 4. Correlation insight
    if len(num_cols) >= 2:
        corr = run_correlation_analysis(df)
        if "error" not in corr and corr["pairs"]:
            top_pair = corr["pairs"][0]
            insights.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="Correlations",
                    title=f"{top_pair['strength'].title()} correlation between {top_pair['column_a']} and {top_pair['column_b']}",
                    description=(
                        f"Pearson correlation coefficient r = {top_pair['correlation']:+.3f} "
                        f"(p-value: {top_pair['p_value']}). Correlation indicates statistical association, not causation."
                    ),
                    metric_value=f"r = {top_pair['correlation']:+.2f}",
                    severity="info",
                )
            )

    # 5. Opportunity / Data Quality or Discount insight
    if "discount" in df.columns and primary_metric:
        discounted = df[df["discount"] > 0]
        full_price = df[df["discount"] == 0]
        if len(discounted) > 10 and len(full_price) > 10:
            avg_disc_rev = float(discounted[primary_metric].mean())
            avg_full_rev = float(full_price[primary_metric].mean())
            insights.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="Opportunities",
                    title="Discounted vs. full-price order performance",
                    description=(
                        f"Orders with discounts ({len(discounted):,} records) average {avg_disc_rev:,.2f} in "
                        f"{primary_metric}, compared to {avg_full_rev:,.2f} for full-price orders ({len(full_price):,} records). "
                        f"Targeted discount tier optimization could protect margins."
                    ),
                    metric_value=f"{len(discounted):,} orders",
                    severity="info",
                )
            )
    elif profile.missing_values > 0 or profile.duplicate_rows > 0:
        insights.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="Opportunities",
                title=f"Data quality score is {profile.data_quality_score}/100",
                description=(
                    f"Detected {profile.missing_values:,} missing cells ({profile.missing_pct}%) and "
                    f"{profile.duplicate_rows:,} duplicate rows. Cleaning these records will improve downstream accuracy."
                ),
                metric_value=f"{profile.data_quality_score}%",
                severity="info",
            )
        )

    return insights
