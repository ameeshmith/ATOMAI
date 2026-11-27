"""Pydantic schemas for Atom AI API requests and responses."""

from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class ColumnProfile(BaseModel):
    name: str
    dtype: str
    semantic_type: Literal["numerical", "categorical", "datetime", "boolean", "text"]
    non_null_count: int
    missing_count: int
    missing_pct: float
    unique_count: int
    mean: Optional[float] = None
    median: Optional[float] = None
    std: Optional[float] = None
    min: Optional[Any] = None
    max: Optional[Any] = None
    q25: Optional[float] = None
    q75: Optional[float] = None
    top_values: list[dict[str, Any]] = Field(default_factory=list)
    histogram: list[dict[str, Any]] = Field(default_factory=list)


class DatasetProfile(BaseModel):
    dataset_id: str
    name: str
    row_count: int
    column_count: int
    missing_values: int
    missing_pct: float
    duplicate_rows: int
    data_quality_score: float
    numerical_columns: list[str]
    categorical_columns: list[str]
    datetime_columns: list[str]
    columns: list[ColumnProfile]
    correlations: list[dict[str, Any]] = Field(default_factory=list)


class DatasetSummary(BaseModel):
    id: str
    name: str
    filename: str
    file_type: str
    row_count: int
    column_count: int
    missing_values: int
    duplicate_rows: int
    data_quality_score: float
    is_sample: bool
    created_at: datetime


class DatasetPreviewResponse(BaseModel):
    dataset_id: str
    columns: list[dict[str, str]]
    rows: list[dict[str, Any]]
    total_rows: int
    page: int
    page_size: int
    total_pages: int


class ChartSeries(BaseModel):
    key: str
    label: str
    color: Optional[str] = None


class ChartSpec(BaseModel):
    chart_type: Literal["line", "bar", "pie", "scatter", "histogram", "heatmap", "area"]
    title: str
    subtitle: Optional[str] = None
    x_key: str
    y_keys: list[ChartSeries] = Field(default_factory=list)
    data: list[dict[str, Any]] = Field(default_factory=list)
    x_label: Optional[str] = None
    y_label: Optional[str] = None


class WorkflowStep(BaseModel):
    id: str
    label: str
    status: Literal["pending", "running", "completed", "error"]
    detail: Optional[str] = None


class ChatRequest(BaseModel):
    dataset_id: str
    question: str = Field(..., min_length=1, max_length=2000)
    conversation_id: Optional[str] = None
    job_id: Optional[str] = None
    persona: Literal["general", "business", "crm", "accounting", "tax"] = "general"


class ChatResponse(BaseModel):
    conversation_id: str
    message_id: str
    answer: str
    operation_type: str
    sql_query: Optional[str] = None
    chart: Optional[ChartSpec] = None
    table_data: list[dict[str, Any]] = Field(default_factory=list)
    table_columns: list[str] = Field(default_factory=list)
    insights: list[str] = Field(default_factory=list)
    follow_up_questions: list[str] = Field(default_factory=list)
    workflow_steps: list[WorkflowStep] = Field(default_factory=list)
    execution_ms: int = 0
    mode: str = "demo"


class SqlQueryRequest(BaseModel):
    dataset_id: str
    sql: str = Field(..., min_length=1, max_length=5000)


class SqlQueryResponse(BaseModel):
    columns: list[str]
    rows: list[dict[str, Any]]
    row_count: int
    execution_ms: int
    sql: str


class VisualizeRequest(BaseModel):
    dataset_id: str
    prompt: str = Field(..., min_length=1, max_length=1000)
    preferred_chart_type: Optional[Literal["line", "bar", "pie", "scatter", "histogram", "heatmap", "area"]] = None


class VisualizeResponse(BaseModel):
    chart: ChartSpec
    sql_query: Optional[str] = None
    summary: str


class InsightItem(BaseModel):
    id: str
    category: Literal["Trends", "Anomalies", "Correlations", "Performance", "Opportunities"]
    title: str
    description: str
    metric_value: Optional[str] = None
    severity: Literal["info", "positive", "warning"] = "info"


class AnalysisHistoryItem(BaseModel):
    id: str
    dataset_id: str
    dataset_name: str
    question: str
    operation_type: str
    sql_query: Optional[str] = None
    summary: str
    chart: Optional[ChartSpec] = None
    execution_ms: int
    mode: str
    created_at: datetime


class ReportGenerateRequest(BaseModel):
    dataset_id: str
    title: Optional[str] = None


class ReportMetadata(BaseModel):
    id: str
    dataset_id: str
    dataset_name: str
    title: str
    created_at: datetime
    download_url: str


class SettingsStatusResponse(BaseModel):
    active_provider: str
    is_demo_mode: bool
    groq_configured: bool
    openai_configured: bool
    anthropic_configured: bool
    model_name: str
