"""Application configuration and environment settings."""

import os
from pathlib import Path
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path("/tmp/atomai_data") if os.environ.get("VERCEL") else (BASE_DIR / "data")
UPLOADS_DIR = DATA_DIR / "uploads"
REPORTS_DIR = DATA_DIR / "reports"
SQLITE_PATH = DATA_DIR / "atomai.db"
DUCKDB_PATH = DATA_DIR / "atomai_analytics.duckdb"

# Ensure local storage directories exist
for _dir in (DATA_DIR, UPLOADS_DIR, REPORTS_DIR):
    _dir.mkdir(parents=True, exist_ok=True)


class Settings(BaseSettings):
    """Pydantic settings loaded from environment or .env file."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR.parent / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    llm_provider: str = ""
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-latest"
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"

    backend_host: str = "127.0.0.1"
    backend_port: int = 8000

    max_upload_size_mb: int = 50

    @property
    def active_llm_provider(self) -> str:
        """Return the active LLM provider or 'demo' if no valid key is configured."""
        provider = (self.llm_provider or "").strip().lower()
        if provider == "groq" and self.groq_api_key.strip():
            return "groq"
        if provider == "openai" and self.openai_api_key.strip():
            return "openai"
        if provider == "anthropic" and self.anthropic_api_key.strip():
            return "anthropic"
        if self.groq_api_key.strip():
            return "groq"
        if self.openai_api_key.strip():
            return "openai"
        if self.anthropic_api_key.strip():
            return "anthropic"
        return "demo"

    @property
    def is_demo_mode(self) -> bool:
        return self.active_llm_provider == "demo"


@lru_cache
def get_settings() -> Settings:
    return Settings()
