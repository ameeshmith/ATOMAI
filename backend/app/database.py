"""SQLite database setup and SQLAlchemy ORM models."""

import datetime as dt
import uuid
from sqlalchemy import create_engine, Column, String, Integer, Float, DateTime, Text, ForeignKey, Boolean
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from .config import SQLITE_PATH


DATABASE_URL = f"sqlite:///{SQLITE_PATH}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def _uuid() -> str:
    return str(uuid.uuid4())


def _utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Dataset(Base):
    __tablename__ = "datasets"

    id = Column(String, primary_key=True, default=_uuid)
    name = Column(String, nullable=False)
    filename = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    file_type = Column(String, nullable=False)  # csv | xlsx
    duckdb_table = Column(String, nullable=False, unique=True)
    row_count = Column(Integer, default=0)
    column_count = Column(Integer, default=0)
    missing_values = Column(Integer, default=0)
    duplicate_rows = Column(Integer, default=0)
    data_quality_score = Column(Float, default=100.0)
    is_sample = Column(Boolean, default=False)
    profile_json = Column(Text, default="{}")
    insights_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=_utcnow)

    conversations = relationship("Conversation", back_populates="dataset", cascade="all, delete-orphan")
    analyses = relationship("AnalysisRecord", back_populates="dataset", cascade="all, delete-orphan")
    reports = relationship("ReportRecord", back_populates="dataset", cascade="all, delete-orphan")


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(String, primary_key=True, default=_uuid)
    dataset_id = Column(String, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    title = Column(String, default="New Analysis")
    created_at = Column(DateTime, default=_utcnow)
    updated_at = Column(DateTime, default=_utcnow, onupdate=_utcnow)

    dataset = relationship("Dataset", back_populates="conversations")
    messages = relationship("Message", back_populates="conversation", cascade="all, delete-orphan", order_by="Message.created_at")


class Message(Base):
    __tablename__ = "messages"

    id = Column(String, primary_key=True, default=_uuid)
    conversation_id = Column(String, ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False)
    role = Column(String, nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    sql_query = Column(Text, nullable=True)
    operation_type = Column(String, nullable=True)
    chart_json = Column(Text, nullable=True)
    table_json = Column(Text, nullable=True)
    insights_json = Column(Text, nullable=True)
    workflow_steps_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=_utcnow)

    conversation = relationship("Conversation", back_populates="messages")


class AnalysisRecord(Base):
    __tablename__ = "analysis_records"

    id = Column(String, primary_key=True, default=_uuid)
    dataset_id = Column(String, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    question = Column(Text, nullable=False)
    operation_type = Column(String, nullable=False)
    sql_query = Column(Text, nullable=True)
    summary = Column(Text, nullable=False)
    chart_json = Column(Text, nullable=True)
    result_json = Column(Text, nullable=True)
    execution_ms = Column(Integer, default=0)
    mode = Column(String, default="demo")  # openai | anthropic | demo
    created_at = Column(DateTime, default=_utcnow)

    dataset = relationship("Dataset", back_populates="analyses")


class ReportRecord(Base):
    __tablename__ = "report_records"

    id = Column(String, primary_key=True, default=_uuid)
    dataset_id = Column(String, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    title = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    created_at = Column(DateTime, default=_utcnow)

    dataset = relationship("Dataset", back_populates="reports")


def init_db() -> None:
    """Create all SQLite tables if they do not exist."""
    Base.metadata.create_all(bind=engine)


def get_db():
    """FastAPI dependency yielding a SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
