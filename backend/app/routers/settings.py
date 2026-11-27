"""Settings and LLM provider status endpoint."""

from fastapi import APIRouter
from ..config import get_settings
from ..schemas import SettingsStatusResponse

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=SettingsStatusResponse)
def get_settings_status():
    settings = get_settings()
    provider = settings.active_llm_provider
    model_name = (
        settings.groq_model
        if provider == "groq"
        else settings.openai_model
        if provider == "openai"
        else settings.anthropic_model
        if provider == "anthropic"
        else "Atom Deterministic Engine (Demo Mode)"
    )
    return SettingsStatusResponse(
        active_provider=provider,
        is_demo_mode=settings.is_demo_mode,
        groq_configured=bool(settings.groq_api_key.strip()),
        openai_configured=bool(settings.openai_api_key.strip()),
        anthropic_configured=bool(settings.anthropic_api_key.strip()),
        model_name=model_name,
    )
