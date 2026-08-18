from enum import StrEnum

from pydantic import Field

from app.schemas.base import AetherSchema
from app.schemas.context import ContextPacket, Diagnostic, RequestType


class SkillLevel(StrEnum):
    BEGINNER = "beginner"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"


class AssistanceRoute(StrEnum):
    CLARIFICATION = "clarification"
    RAG = "rag"
    ANALYSIS = "analysis"
    TUTORIAL = "tutorial"


class ClassificationRequest(AetherSchema):
    context: ContextPacket
    user_question: str | None = Field(default=None, max_length=2_000)
    skill_level: SkillLevel = SkillLevel.BEGINNER


class ClassificationResponse(AetherSchema):
    intent: RequestType
    route: AssistanceRoute
    confidence: float = Field(ge=0, le=1)
    project_type: str
    frameworks: list[str]
    grouped_diagnostics: list[Diagnostic]
    context_characters: int = Field(ge=0)
    context_budget: int = Field(ge=500, le=12_000)
    response_mode: str
    clarification_question: str | None = None
    reasons: list[str]
