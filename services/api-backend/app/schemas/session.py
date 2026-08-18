from enum import StrEnum
from typing import Literal

from pydantic import Field

from app.schemas.base import AetherSchema
from app.schemas.recommendation import RecommendationType


class AiProvider(StrEnum):
    DISABLED = "disabled"
    OLLAMA = "ollama"
    OPENAI_COMPATIBLE = "openai-compatible"


class PrivacyMode(StrEnum):
    LOCAL_ONLY = "local-only"
    ASK_BEFORE_CLOUD = "ask-before-cloud"


class SessionRequest(AetherSchema):
    session_id: str = Field(pattern=r"^[a-f0-9-]{36}$")
    client: Literal["vscode"]
    client_version: str = Field(max_length=50)
    ai_provider: AiProvider = AiProvider.DISABLED
    privacy_mode: PrivacyMode = PrivacyMode.LOCAL_ONLY


class SessionCapabilities(AetherSchema):
    commands: list[str]
    monitoring_enabled: Literal[False] = False
    mock_assistance: Literal[True] = True


class MockRecommendation(AetherSchema):
    id: str
    type: RecommendationType
    title: str
    summary: str
    why: str


class SessionResponse(AetherSchema):
    session_id: str
    capabilities: SessionCapabilities
    recommendations: list[MockRecommendation]
