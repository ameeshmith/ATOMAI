"""Generate a realistic 5,200-row e-commerce sales sample dataset."""

from pathlib import Path
import datetime as dt
import numpy as np
import pandas as pd


PRODUCTS_BY_CATEGORY = {
    "Electronics": [
        ("Noise-Cancelling Headphones", 249.0),
        ("4K UltraSharp Monitor", 529.0),
        ("Mechanical Keyboard Pro", 159.0),
        ("USB-C Docking Station", 189.0),
        ("Wireless Ergonomic Mouse", 89.0),
    ],
    "Home & Office": [
        ("Standing Desk Converter", 319.0),
        ("Ergonomic Mesh Chair", 449.0),
        ("LED Task Lamp", 69.0),
        ("Acoustic Desk Divider", 119.0),
        ("Smart Air Purifier", 229.0),
    ],
    "Apparel": [
        ("Merino Wool Sweater", 128.0),
        ("Waterproof Commuter Jacket", 195.0),
        ("Performance Chinos", 88.0),
        ("Organic Cotton Oxford", 74.0),
        ("All-Weather Sneakers", 142.0),
    ],
    "Accessories": [
        ("Leather Laptop Sleeve", 79.0),
        ("Minimalist Travel Backpack", 149.0),
        ("Insulated Titanium Flask", 44.0),
        ("Braided MagSafe Cable", 29.0),
        ("Polarized Sunglasses", 115.0),
    ],
    "Fitness": [
        ("Adjustable Dumbbell Set", 299.0),
        ("Smart Fitness Tracker", 179.0),
        ("Natural Cork Yoga Mat", 68.0),
        ("Percussion Massage Gun", 199.0),
        ("Resistance Band Kit", 49.0),
    ],
}

CITIES_BY_REGION = {
    "North America": ["New York", "San Francisco", "Chicago", "Austin", "Toronto"],
    "Europe": ["London", "Berlin", "Amsterdam", "Paris", "Stockholm"],
    "Asia Pacific": ["Singapore", "Tokyo", "Sydney", "Seoul", "Bengaluru"],
    "Latin America": ["Sao Paulo", "Mexico City", "Buenos Aires", "Bogota"],
}


def generate_sample_ecommerce_dataset(output_path: Path, n_rows: int = 5200, seed: int = 42) -> Path:
    """Create a realistic e-commerce dataset with seasonal trends, category patterns, and anomalies."""
    rng = np.random.default_rng(seed)

    start_date = dt.date(2024, 1, 1)
    total_days = 730  # 2 full years: 2024-2025

    # Build day weights with seasonality (Q4 spike, Q1 dip, steady growth)
    days = np.arange(total_days)
    dates = [start_date + dt.timedelta(days=int(d)) for d in days]
    months = np.array([d.month for d in dates])
    years = np.array([d.year for d in dates])

    seasonal_weight = np.ones(total_days)
    seasonal_weight += 0.25 * np.sin((months - 9) * np.pi / 6)  # Peak around Oct-Dec
    seasonal_weight[months == 11] *= 1.35  # Black Friday / November surge
    seasonal_weight[months == 12] *= 1.40  # Holiday December surge
    seasonal_weight[months == 2] *= 0.82   # February lull
    seasonal_weight[years == 2025] *= 1.18  # 18% YoY growth in 2025

    day_probs = seasonal_weight / seasonal_weight.sum()
    sampled_day_idx = rng.choice(days, size=n_rows, p=day_probs)
    sampled_dates = [dates[i] for i in sampled_day_idx]

    categories = list(PRODUCTS_BY_CATEGORY.keys())
    # Electronics dominates revenue share (~35-38%)
    category_probs = [0.27, 0.21, 0.22, 0.16, 0.14]
    sampled_categories = rng.choice(categories, size=n_rows, p=category_probs)

    regions = list(CITIES_BY_REGION.keys())
    region_probs = [0.42, 0.28, 0.21, 0.09]
    sampled_regions = rng.choice(regions, size=n_rows, p=region_probs)

    customer_pool = [f"CUST-{i:04d}" for i in range(1, 1251)]
    sampled_customers = rng.choice(customer_pool, size=n_rows)

    records = []
    for idx in range(n_rows):
        cat = str(sampled_categories[idx])
        region = str(sampled_regions[idx])
        city = str(rng.choice(CITIES_BY_REGION[region]))
        prod_name, base_price = PRODUCTS_BY_CATEGORY[cat][int(rng.integers(0, len(PRODUCTS_BY_CATEGORY[cat])))]

        # Small realistic price variation (+/- 4%)
        unit_price = round(float(base_price * rng.uniform(0.96, 1.04)), 2)

        # Quantity distribution
        qty = int(rng.choice([1, 2, 3, 4, 5], p=[0.56, 0.24, 0.11, 0.06, 0.03]))

        # Electronics and Q4 have higher average discounts
        order_dt = sampled_dates[idx]
        if cat == "Electronics":
            discount = float(rng.choice([0.0, 0.05, 0.10, 0.15, 0.20, 0.25], p=[0.18, 0.18, 0.25, 0.20, 0.12, 0.07]))
        elif order_dt.month in (11, 12):
            discount = float(rng.choice([0.0, 0.05, 0.10, 0.15, 0.20], p=[0.25, 0.25, 0.25, 0.15, 0.10]))
        else:
            discount = float(rng.choice([0.0, 0.05, 0.10, 0.15], p=[0.52, 0.24, 0.16, 0.08]))

        revenue = round(qty * unit_price * (1.0 - discount), 2)

        records.append(
            {
                "order_id": f"ORD-{100001 + idx}",
                "order_date": order_dt.isoformat(),
                "customer_id": str(sampled_customers[idx]),
                "product": prod_name,
                "category": cat,
                "quantity": qty,
                "unit_price": unit_price,
                "discount": discount,
                "revenue": revenue,
                "city": city,
                "region": region,
            }
        )

    df = pd.DataFrame(records)

    # Inject a few realistic anomalies (enterprise bulk orders & pricing anomalies)
    anomaly_indices = [412, 1689, 3104, 4520]
    for a_idx, bulk_qty in zip(anomaly_indices, [28, 35, 22, 40]):
        df.loc[a_idx, "quantity"] = bulk_qty
        df.loc[a_idx, "discount"] = 0.30
        df.loc[a_idx, "revenue"] = round(
            bulk_qty * float(df.loc[a_idx, "unit_price"]) * 0.70, 2
        )

    # Inject a small realistic number of missing values (~0.4% in city/discount) for data quality profiling
    miss_city_idx = rng.choice(n_rows, size=18, replace=False)
    df.loc[miss_city_idx, "city"] = np.nan

    # Sort chronologically by order_date
    df = df.sort_values("order_date").reset_index(drop=True)
    df["order_id"] = [f"ORD-{100001 + i}" for i in range(len(df))]

    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)
    return output_path
