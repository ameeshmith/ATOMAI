"""PDF Report generation and download endpoints."""

import json
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..config import REPORTS_DIR
from ..database import AnalysisRecord, Dataset, ReportRecord, get_db
from ..schemas import DatasetProfile, InsightItem, ReportGenerateRequest, ReportMetadata
from ..services.report_generator import generate_pdf_report

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("/generate", response_model=ReportMetadata)
def create_report(req: ReportGenerateRequest, db: Session = Depends(get_db)):
    """Generate a downloadable PDF analytics report for a dataset."""
    ds = db.query(Dataset).filter(Dataset.id == req.dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    profile = DatasetProfile.model_validate_json(ds.profile_json)
    insights = [InsightItem(**i) for i in json.loads(ds.insights_json or "[]")]
    recent = (
        db.query(AnalysisRecord)
        .filter(AnalysisRecord.dataset_id == ds.id)
        .order_by(AnalysisRecord.created_at.desc())
        .limit(5)
        .all()
    )
    recent_dicts = [{"question": r.question, "summary": r.summary} for r in recent]

    report_id = str(uuid.uuid4())
    title = req.title or f"{ds.name} — Executive Analytics Report"
    pdf_path = REPORTS_DIR / f"atom_ai_report_{report_id}.pdf"

    generate_pdf_report(
        output_path=pdf_path,
        title=title,
        profile=profile,
        insights=insights,
        recent_analyses=recent_dicts,
    )

    rec = ReportRecord(
        id=report_id,
        dataset_id=ds.id,
        title=title,
        file_path=str(pdf_path),
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    return ReportMetadata(
        id=rec.id,
        dataset_id=rec.dataset_id,
        dataset_name=ds.name,
        title=rec.title,
        created_at=rec.created_at,
        download_url=f"/api/reports/{rec.id}",
    )


@router.get("", response_model=list[ReportMetadata])
def list_reports(db: Session = Depends(get_db)):
    rows = (
        db.query(ReportRecord, Dataset.name)
        .join(Dataset, ReportRecord.dataset_id == Dataset.id)
        .order_by(ReportRecord.created_at.desc())
        .all()
    )
    return [
        ReportMetadata(
            id=r.id,
            dataset_id=r.dataset_id,
            dataset_name=ds_name,
            title=r.title,
            created_at=r.created_at,
            download_url=f"/api/reports/{r.id}",
        )
        for r, ds_name in rows
    ]


@router.get("/{report_id}")
def download_report(report_id: str, db: Session = Depends(get_db)):
    rec = db.query(ReportRecord).filter(ReportRecord.id == report_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Report not found.")
    path = Path(rec.file_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Report PDF file missing on disk.")
    return FileResponse(
        path=str(path),
        media_type="application/pdf",
        filename=f"{rec.title.lower().replace(' ', '_')}.pdf",
    )
