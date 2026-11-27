"""Analytics endpoints: conversational chat, SQL execution, visualization, history, job progress."""

import json
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import AnalysisRecord, Conversation, Dataset, Message, get_db
from ..schemas import (
    AnalysisHistoryItem,
    ChartSpec,
    ChatRequest,
    ChatResponse,
    DatasetProfile,
    SqlQueryRequest,
    SqlQueryResponse,
    VisualizeRequest,
    VisualizeResponse,
    WorkflowStep,
)
from ..services.chart_engine import build_chart_from_sql_result
from ..services.duckdb_engine import execute_sql_query
from ..services.orchestrator import JOB_PROGRESS, run_analytics_workflow

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/jobs/{job_id}", response_model=list[WorkflowStep])
def get_job_progress(job_id: str):
    """Return live workflow step statuses for the Agent Activity Panel."""
    steps = JOB_PROGRESS.get(job_id)
    if not steps:
        return [
            WorkflowStep(id="understand", label="Understanding question", status="running"),
            WorkflowStep(id="schema", label="Inspecting dataset schema", status="pending"),
            WorkflowStep(id="select", label="Selecting analytical operation", status="pending"),
            WorkflowStep(id="generate", label="Generating query & parameters", status="pending"),
            WorkflowStep(id="execute", label="Executing analysis", status="pending"),
            WorkflowStep(id="visualize", label="Generating visualisation", status="pending"),
            WorkflowStep(id="explain", label="Preparing explanation", status="pending"),
        ]
    return [WorkflowStep(**s) for s in steps]


@router.post("/chat", response_model=ChatResponse)
def chat_with_dataset(req: ChatRequest, db: Session = Depends(get_db)):
    """Run an autonomous analytics workflow for a natural-language question."""
    ds = db.query(Dataset).filter(Dataset.id == req.dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    profile = DatasetProfile.model_validate_json(ds.profile_json)

    # Retrieve or create conversation
    if req.conversation_id:
        conv = (
            db.query(Conversation)
            .filter(Conversation.id == req.conversation_id, Conversation.dataset_id == ds.id)
            .first()
        )
        if not conv:
            conv = Conversation(id=req.conversation_id, dataset_id=ds.id, title=req.question[:60])
            db.add(conv)
            db.commit()
            db.refresh(conv)
    else:
        conv = Conversation(dataset_id=ds.id, title=req.question[:60])
        db.add(conv)
        db.commit()
        db.refresh(conv)

    # Load prior messages for conversational context
    prior_msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    history = [{"role": m.role, "content": m.content} for m in prior_msgs]

    # Save user message
    user_msg = Message(conversation_id=conv.id, role="user", content=req.question)
    db.add(user_msg)
    db.commit()

    # Run LangGraph orchestrator
    result = run_analytics_workflow(
        dataset_id=ds.id,
        table_name=ds.duckdb_table,
        question=req.question,
        profile=profile,
        history=history,
        job_id=req.job_id,
        persona=req.persona,
    )

    chart_obj: Optional[ChartSpec] = result.get("chart")
    chart_json_str = chart_obj.model_dump_json() if chart_obj else None

    assistant_msg = Message(
        id=str(uuid.uuid4()),
        conversation_id=conv.id,
        role="assistant",
        content=result["answer"],
        sql_query=result.get("sql_query"),
        operation_type=result["operation_type"],
        chart_json=chart_json_str,
        table_json=json.dumps({"columns": result["table_columns"], "rows": result["table_data"]}, default=str),
        insights_json=json.dumps(result["insights"]),
        workflow_steps_json=json.dumps([s.model_dump() for s in result["workflow_steps"]]),
    )
    db.add(assistant_msg)

    analysis_rec = AnalysisRecord(
        dataset_id=ds.id,
        question=req.question,
        operation_type=result["operation_type"],
        sql_query=result.get("sql_query"),
        summary=result["answer"],
        chart_json=chart_json_str,
        result_json=json.dumps(result["table_data"][:25], default=str),
        execution_ms=result["execution_ms"],
        mode=result["mode"],
    )
    db.add(analysis_rec)
    db.commit()

    return ChatResponse(
        conversation_id=conv.id,
        message_id=assistant_msg.id,
        answer=result["answer"],
        operation_type=result["operation_type"],
        sql_query=result.get("sql_query"),
        chart=chart_obj,
        table_data=result["table_data"],
        table_columns=result["table_columns"],
        insights=result["insights"],
        follow_up_questions=result["follow_up_questions"],
        workflow_steps=result["workflow_steps"],
        execution_ms=result["execution_ms"],
        mode=result["mode"],
    )


@router.get("/conversations/{dataset_id}")
def get_dataset_conversations(dataset_id: str, db: Session = Depends(get_db)):
    """Return the latest conversation and messages for a dataset."""
    conv = (
        db.query(Conversation)
        .filter(Conversation.dataset_id == dataset_id)
        .order_by(Conversation.updated_at.desc())
        .first()
    )
    if not conv:
        return {"conversation_id": None, "messages": []}

    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    formatted = []
    for m in msgs:
        table_obj = json.loads(m.table_json) if m.table_json else {"columns": [], "rows": []}
        formatted.append(
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "sql_query": m.sql_query,
                "operation_type": m.operation_type,
                "chart": json.loads(m.chart_json) if m.chart_json else None,
                "table_columns": table_obj.get("columns", []),
                "table_data": table_obj.get("rows", []),
                "insights": json.loads(m.insights_json) if m.insights_json else [],
                "workflow_steps": json.loads(m.workflow_steps_json) if m.workflow_steps_json else [],
                "created_at": m.created_at.isoformat(),
            }
        )
    return {"conversation_id": conv.id, "messages": formatted}


@router.post("/query", response_model=SqlQueryResponse)
def run_sql_query(req: SqlQueryRequest, db: Session = Depends(get_db)):
    """Execute a read-only SQL query directly against DuckDB."""
    ds = db.query(Dataset).filter(Dataset.id == req.dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    try:
        res = execute_sql_query(req.sql, ds.duckdb_table)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return SqlQueryResponse(
        columns=res["columns"],
        rows=res["rows"],
        row_count=res["row_count"],
        execution_ms=res["execution_ms"],
        sql=res["sql"],
    )


@router.post("/visualize", response_model=VisualizeResponse)
def generate_visualization(req: VisualizeRequest, db: Session = Depends(get_db)):
    """Generate a chart from a natural-language visualization request."""
    ds = db.query(Dataset).filter(Dataset.id == req.dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    profile = DatasetProfile.model_validate_json(ds.profile_json)
    result = run_analytics_workflow(
        dataset_id=ds.id,
        table_name=ds.duckdb_table,
        question=req.prompt,
        profile=profile,
        history=[],
    )

    chart: Optional[ChartSpec] = result.get("chart")
    if chart and req.preferred_chart_type:
        chart.chart_type = req.preferred_chart_type

    if not chart and result["table_data"] and result["table_columns"]:
        chart = build_chart_from_sql_result(
            result["table_columns"],
            result["table_data"],
            question=req.prompt,
            preferred_type=req.preferred_chart_type,
        )

    if not chart:
        raise HTTPException(
            status_code=400,
            detail="Could not build a chart from that request. Try specifying a metric and category or date column.",
        )

    return VisualizeResponse(
        chart=chart,
        sql_query=result.get("sql_query"),
        summary=result["answer"],
    )


@router.get("/history", response_model=list[AnalysisHistoryItem])
def get_analysis_history(
    dataset_id: Optional[str] = Query(None),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """List recent analytical queries across all datasets or a specific dataset."""
    query = db.query(AnalysisRecord, Dataset.name).join(Dataset, AnalysisRecord.dataset_id == Dataset.id)
    if dataset_id:
        query = query.filter(AnalysisRecord.dataset_id == dataset_id)
    records = query.order_by(AnalysisRecord.created_at.desc()).limit(limit).all()

    items: list[AnalysisHistoryItem] = []
    for rec, ds_name in records:
        chart_obj = ChartSpec.model_validate_json(rec.chart_json) if rec.chart_json else None
        items.append(
            AnalysisHistoryItem(
                id=rec.id,
                dataset_id=rec.dataset_id,
                dataset_name=ds_name,
                question=rec.question,
                operation_type=rec.operation_type,
                sql_query=rec.sql_query,
                summary=rec.summary,
                chart=chart_obj,
                execution_ms=rec.execution_ms,
                mode=rec.mode,
                created_at=rec.created_at,
            )
        )
    return items
