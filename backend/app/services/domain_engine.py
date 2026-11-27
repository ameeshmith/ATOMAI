"""Domain-specific analytical tools for Business, CRM, Accounting/CA, and Sales Tax workflows."""

from typing import Any, Optional
import numpy as np
import pandas as pd


def _find_col(df: pd.DataFrame, keywords: tuple[str, ...], numeric_only: bool = False) -> Optional[str]:
    cols = list(df.select_dtypes(include=[np.number]).columns) if numeric_only else list(df.columns)
    for kw in keywords:
        for c in cols:
            if kw in c.lower():
                return c
    return None


def run_benford_audit(df: pd.DataFrame, amount_col: Optional[str] = None) -> dict[str, Any]:
    """Run Benford's Law first-digit audit for accountants and CAs to spot irregular amounts."""
    num_cols = list(df.select_dtypes(include=[np.number]).columns)
    target = amount_col if amount_col in num_cols else _find_col(
        df, ("revenue", "amount", "total", "invoice", "debit", "credit", "price", "sales"), numeric_only=True
    )
    if not target:
        target = num_cols[0] if num_cols else None
    if not target:
        return {"error": "No numerical amount column found for Benford's Law audit."}

    vals = pd.to_numeric(df[target], errors="coerce").dropna().abs()
    vals = vals[vals >= 1.0]
    if len(vals) < 30:
        return {"error": f"At least 30 positive records in '{target}' are needed for Benford's Law."}

    first_digits = vals.astype(str).str.lstrip("0.").str[0]
    valid_digits = first_digits[first_digits.isin([str(d) for d in range(1, 10)])].astype(int)
    total = len(valid_digits)
    counts = valid_digits.value_counts().to_dict()

    benford_expected = {d: float(np.log10(1 + 1 / d) * 100) for d in range(1, 10)}
    rows = []
    max_dev = 0.0
    max_dev_digit = 1
    for d in range(1, 10):
        actual_pct = round((counts.get(d, 0) / max(1, total)) * 100, 2)
        exp_pct = round(benford_expected[d], 2)
        dev = round(actual_pct - exp_pct, 2)
        if abs(dev) > abs(max_dev):
            max_dev = dev
            max_dev_digit = d
        rows.append(
            {
                "digit": str(d),
                "actual_pct": actual_pct,
                "expected_pct": exp_pct,
                "deviation_pct": dev,
                "count": int(counts.get(d, 0)),
            }
        )

    return {
        "target_column": target,
        "sample_size": total,
        "max_deviation_digit": max_dev_digit,
        "max_deviation_pct": max_dev,
        "audit_flag": abs(max_dev) > 5.0,
        "rows": rows,
    }


def run_reconciliation_check(df: pd.DataFrame) -> dict[str, Any]:
    """Check invoice/order arithmetic reconciliation and duplicate IDs for accounting/CA review."""
    id_col = _find_col(df, ("order_id", "invoice_id", "txn_id", "id"))
    qty_col = _find_col(df, ("quantity", "qty", "units"), numeric_only=True)
    price_col = _find_col(df, ("unit_price", "price", "rate"), numeric_only=True)
    disc_col = _find_col(df, ("discount", "disc"), numeric_only=True)
    total_col = _find_col(df, ("revenue", "total", "amount", "net_amount"), numeric_only=True)

    duplicate_ids = int(df[id_col].duplicated().sum()) if id_col else 0
    mismatches = 0
    mismatch_rows: list[dict[str, Any]] = []

    if qty_col and price_col and total_col:
        disc_vals = df[disc_col].fillna(0) if disc_col else 0
        expected = df[qty_col] * df[price_col] * (1.0 - disc_vals)
        diff = (df[total_col] - expected).abs()
        bad_mask = diff > 0.05
        mismatches = int(bad_mask.sum())
        if mismatches > 0:
            sub = df[bad_mask].head(10).copy()
            sub["_expected"] = expected[bad_mask].head(10).round(2)
            sub["_diff"] = diff[bad_mask].head(10).round(2)
            mismatch_rows = sub.replace({np.nan: None}).to_dict(orient="records")

    round_count = 0
    if total_col:
        s = pd.to_numeric(df[total_col], errors="coerce").dropna()
        round_count = int(((s >= 100) & (s % 100 == 0)).sum())

    return {
        "id_column": id_col,
        "total_column": total_col,
        "total_rows": int(len(df)),
        "duplicate_ids": duplicate_ids,
        "arithmetic_mismatches": mismatches,
        "round_number_entries": round_count,
        "sample_mismatches": mismatch_rows,
    }


def run_crm_retention_analysis(df: pd.DataFrame) -> dict[str, Any]:
    """Compute customer repeat rate, order frequency, and top customer tiers for CRM analysts."""
    cust_col = _find_col(df, ("customer_id", "client_id", "account_id", "customer", "email"))
    val_col = _find_col(df, ("revenue", "amount", "total", "sales", "spend"), numeric_only=True)

    if not cust_col:
        return {"error": "No customer/client identifier column found for CRM analysis."}

    grouped = df.groupby(cust_col, dropna=True)
    orders_per_cust = grouped.size()
    total_customers = int(len(orders_per_cust))
    repeat_customers = int((orders_per_cust > 1).sum())
    repeat_rate_pct = round((repeat_customers / max(1, total_customers)) * 100, 2)
    avg_orders = round(float(orders_per_cust.mean()), 2)

    top_customers: list[dict[str, Any]] = []
    if val_col:
        summary = (
            df.groupby(cust_col, dropna=True)[val_col]
            .agg(orders="count", total_spend="sum", avg_order="mean")
            .reset_index()
            .sort_values("total_spend", ascending=False)
            .head(12)
        )
        for _, r in summary.iterrows():
            top_customers.append(
                {
                    cust_col: str(r[cust_col]),
                    "orders": int(r["orders"]),
                    "total_spend": round(float(r["total_spend"]), 2),
                    "avg_order": round(float(r["avg_order"]), 2),
                }
            )

    return {
        "customer_column": cust_col,
        "value_column": val_col,
        "total_customers": total_customers,
        "repeat_customers": repeat_customers,
        "repeat_rate_pct": repeat_rate_pct,
        "avg_orders_per_customer": avg_orders,
        "top_customers": top_customers,
    }


def run_tax_compliance_scan(df: pd.DataFrame) -> dict[str, Any]:
    """Check place-of-supply/jurisdiction completeness and regional revenue concentration for tax practitioners."""
    region_col = _find_col(df, ("region", "state", "country", "jurisdiction", "zone"))
    city_col = _find_col(df, ("city", "district", "municipality"))
    val_col = _find_col(df, ("revenue", "taxable_value", "amount", "total", "sales"), numeric_only=True)

    missing_region = int(df[region_col].isna().sum()) if region_col else 0
    missing_city = int(df[city_col].isna().sum()) if city_col else 0

    breakdown: list[dict[str, Any]] = []
    group_col = region_col or city_col
    if group_col and val_col:
        grp = (
            df.groupby(group_col, dropna=False)[val_col]
            .agg(transactions="count", taxable_total="sum")
            .reset_index()
            .sort_values("taxable_total", ascending=False)
            .head(15)
        )
        grand_total = float(grp["taxable_total"].sum()) or 1.0
        for _, r in grp.iterrows():
            loc = "MISSING / UNASSIGNED" if pd.isna(r[group_col]) else str(r[group_col])
            tot = float(r["taxable_total"])
            breakdown.append(
                {
                    "jurisdiction": loc,
                    "transactions": int(r["transactions"]),
                    "taxable_total": round(tot, 2),
                    "share_pct": round((tot / grand_total) * 100, 2),
                }
            )

    return {
        "region_column": region_col,
        "city_column": city_col,
        "missing_region_rows": missing_region,
        "missing_city_rows": missing_city,
        "total_rows": int(len(df)),
        "breakdown": breakdown,
    }
