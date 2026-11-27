"""Dataset management endpoints: upload, list, detail, profile, preview, insights, delete."""

import json
import shutil
import uuid
from pathlib import Path
from typing import Optional

import duckdb
import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from ..config import DUCKDB_PATH, UPLOADS_DIR, get_settings
from ..database import Dataset, get_db
from ..schemas import DatasetPreviewResponse, DatasetProfile, DatasetSummary, InsightItem
from ..services.ingestion import drop_from_duckdb, read_dataset_file, store_in_duckdb
from ..services.insights_engine import generate_dataset_insights
from ..services.profiler import profile_dataframe

router = APIRouter(prefix="/datasets", tags=["datasets"])


def _get_dataset_or_404(db: Session, dataset_id: str) -> Dataset:
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    return ds


@router.post("/upload", response_model=DatasetSummary)
async def upload_dataset(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Upload a CSV or XLSX file, profile it, and store it in DuckDB + SQLite."""
    settings = get_settings()
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")

    suffix = Path(file.filename).suffix.lower()
    if suffix not in {".csv", ".xlsx", ".xls"}:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{suffix}'. Please upload a CSV or Excel (.xlsx) file.",
        )

    dataset_id = str(uuid.uuid4())
    safe_name = f"{dataset_id}{suffix}"
    dest_path = UPLOADS_DIR / safe_name

    try:
        with dest_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        size_mb = dest_path.stat().st_size / (1024 * 1024)
        if size_mb > settings.max_upload_size_mb:
            dest_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds maximum allowed size of {settings.max_upload_size_mb} MB.",
            )

        df, file_type = read_dataset_file(dest_path)
    except HTTPException:
        raise
    except ValueError as exc:
        dest_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        dest_path.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail=f"Failed to process uploaded file: {exc}") from exc

    table_name = f"ds_{dataset_id.replace('-', '_')}"
    store_in_duckdb(df, table_name)

    display_name = Path(file.filename).stem.replace("_", " ").replace("-", " ").title()
    profile = profile_dataframe(df, dataset_id, display_name)
    insights = generate_dataset_insights(df, profile)

    ds = Dataset(
        id=dataset_id,
        name=display_name,
        filename=file.filename,
        file_path=str(dest_path),
        file_type=file_type,
        duckdb_table=table_name,
        row_count=profile.row_count,
        column_count=profile.column_count,
        missing_values=profile.missing_values,
        duplicate_rows=profile.duplicate_rows,
        data_quality_score=profile.data_quality_score,
        is_sample=False,
        profile_json=profile.model_dump_json(),
        insights_json=json.dumps([i.model_dump() for i in insights]),
    )
    db.add(ds)
    db.commit()
    db.refresh(ds)

    return DatasetSummary(
        id=ds.id,
        name=ds.name,
        filename=ds.filename,
        file_type=ds.file_type,
        row_count=ds.row_count,
        column_count=ds.column_count,
        missing_values=ds.missing_values,
        duplicate_rows=ds.duplicate_rows,
        data_quality_score=ds.data_quality_score,
        is_sample=ds.is_sample,
        created_at=ds.created_at,
    )


@router.get("", response_model=list[DatasetSummary])
def list_datasets(db: Session = Depends(get_db)):
    """List all uploaded and sample datasets."""
    rows = db.query(Dataset).order_by(Dataset.created_at.desc()).all()
    return [
        DatasetSummary(
            id=d.id,
            name=d.name,
            filename=d.filename,
            file_type=d.file_type,
            row_count=d.row_count,
            column_count=d.column_count,
            missing_values=d.missing_values,
            duplicate_rows=d.duplicate_rows,
            data_quality_score=d.data_quality_score,
            is_sample=d.is_sample,
            created_at=d.created_at,
        )
        for d in rows
    ]


@router.get("/{dataset_id}", response_model=DatasetSummary)
def get_dataset(dataset_id: str, db: Session = Depends(get_db)):
    d = _get_dataset_or_404(db, dataset_id)
    return DatasetSummary(
        id=d.id,
        name=d.name,
        filename=d.filename,
        file_type=d.file_type,
        row_count=d.row_count,
        column_count=d.column_count,
        missing_values=d.missing_values,
        duplicate_rows=d.duplicate_rows,
        data_quality_score=d.data_quality_score,
        is_sample=d.is_sample,
        created_at=d.created_at,
    )


@router.get("/{dataset_id}/profile", response_model=DatasetProfile)
def get_dataset_profile(dataset_id: str, db: Session = Depends(get_db)):
    d = _get_dataset_or_404(db, dataset_id)
    return DatasetProfile.model_validate_json(d.profile_json)


@router.get("/{dataset_id}/insights", response_model=list[InsightItem])
def get_dataset_insights(dataset_id: str, db: Session = Depends(get_db)):
    d = _get_dataset_or_404(db, dataset_id)
    raw = json.loads(d.insights_json or "[]")
    return [InsightItem(**item) for item in raw]


@router.get("/{dataset_id}/preview", response_model=DatasetPreviewResponse)
def preview_dataset(
    dataset_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=100),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("asc", pattern="^(asc|desc)$"),
    filter_col: Optional[str] = Query(None),
    filter_val: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Paginated, searchable, sortable, filterable data explorer preview."""
    d = _get_dataset_or_404(db, dataset_id)
    profile = DatasetProfile.model_validate_json(d.profile_json)
    col_types = {c.name: c.semantic_type for c in profile.columns}
    valid_cols = set(col_types.keys())

    conn = duckdb.connect(str(DUCKDB_PATH), read_only=True)
    try:
        where_clauses: list[str] = []
        params: list[str] = []

        if filter_col and filter_col in valid_cols and filter_val is not None and filter_val != "":
            where_clauses.append(f'CAST("{filter_col}" AS VARCHAR) ILIKE ?')
            params.append(f"%{filter_val}%")

        if search and search.strip():
            term = f"%{search.strip()}%"
            or_parts = [f'CAST("{c}" AS VARCHAR) ILIKE ?' for c in valid_cols]
            where_clauses.append("(" + " OR ".join(or_parts) + ")")
            params.extend([term] * len(valid_cols))

        where_sql = (" WHERE " + " AND ".join(where_clauses)) if where_clauses else ""

        order_sql = ""
        if sort_by and sort_by in valid_cols:
            direction = "DESC" if sort_dir == "desc" else "ASC"
            order_sql = f' ORDER BY "{sort_by}" {direction} NULLS LAST'

        count_sql = f'SELECT COUNT(*) FROM "{d.duckdb_table}"{where_sql}'
        total_rows = int(conn.execute(count_sql, params).fetchone()[0])

        offset = (page - 1) * page_size
        data_sql = f'SELECT * FROM "{d.duckdb_table}"{where_sql}{order_sql} LIMIT {page_size} OFFSET {offset}'
        df = conn.execute(data_sql, params).df()
    finally:
        conn.close()

    rows = []
    for _, r in df.iterrows():
        row_dict = {}
        for col in df.columns:
            val = r[col]
            if val is None or pd.isna(val):
                row_dict[col] = None
            elif isinstance(val, pd.Timestamp):
                row_dict[col] = val.isoformat()[:10]
            elif hasattr(val, "item"):
                row_dict[col] = val.item()
            else:
                row_dict[col] = val
        rows.append(row_dict)

    total_pages = max(1, (total_rows + page_size - 1) // page_size)
    return DatasetPreviewResponse(
        dataset_id=dataset_id,
        columns=[{"name": c.name, "type": c.semantic_type} for c in profile.columns],
        rows=rows,
        total_rows=total_rows,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.delete("/{dataset_id}")
def delete_dataset(dataset_id: str, db: Session = Depends(get_db)):
    d = _get_dataset_or_404(db, dataset_id)
    if d.is_sample:
        raise HTTPException(status_code=400, detail="The built-in sample dataset cannot be deleted.")
    drop_from_duckdb(d.duckdb_table)
    Path(d.file_path).unlink(missing_ok=True)
    db.delete(d)
    db.commit()
    return {"status": "deleted", "dataset_id": dataset_id}
