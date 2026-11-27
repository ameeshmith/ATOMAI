"""Atom AI FastAPI application entry point."""

from contextlib import asynccontextmanager
import json

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import DATA_DIR
from .database import Dataset, SessionLocal, init_db
from .routers import analytics, datasets, reports, settings
from .services.ingestion import read_dataset_file, store_in_duckdb
from .services.insights_engine import generate_dataset_insights
from .services.profiler import profile_dataframe
from .services.sample_data import generate_sample_ecommerce_dataset


SAMPLE_DATASET_ID = "sample-ecommerce-sales"


def ensure_sample_dataset() -> None:
    """Generate and register the 5,200-row sample e-commerce dataset on startup."""
    db = SessionLocal()
    try:
        existing = db.query(Dataset).filter(Dataset.id == SAMPLE_DATASET_ID).first()
        if existing:
            return

        sample_csv = DATA_DIR / "sample_ecommerce_sales.csv"
        if not sample_csv.exists():
            generate_sample_ecommerce_dataset(sample_csv, n_rows=5200, seed=42)

        df, file_type = read_dataset_file(sample_csv)
        table_name = "ds_sample_ecommerce_sales"
        store_in_duckdb(df, table_name)

        profile = profile_dataframe(df, SAMPLE_DATASET_ID, "Global E-Commerce Sales (Sample)")
        insights = generate_dataset_insights(df, profile)

        ds = Dataset(
            id=SAMPLE_DATASET_ID,
            name="Global E-Commerce Sales (Sample)",
            filename="sample_ecommerce_sales.csv",
            file_path=str(sample_csv),
            file_type=file_type,
            duckdb_table=table_name,
            row_count=profile.row_count,
            column_count=profile.column_count,
            missing_values=profile.missing_values,
            duplicate_rows=profile.duplicate_rows,
            data_quality_score=profile.data_quality_score,
            is_sample=True,
            profile_json=profile.model_dump_json(),
            insights_json=json.dumps([i.model_dump() for i in insights]),
        )
        db.add(ds)
        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    ensure_sample_dataset()
    yield


app = FastAPI(
    title="Atom AI — Autonomous Data Analytics Agent",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(datasets.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(settings.router, prefix="/api")


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "atom-ai-backend"}
