from enum import StrEnum

from pydantic import Field

from app.schemas.base import AetherSchema
from app.schemas.context import ContextPacket
from app.schemas.understanding import Evidence


class AnalysisTask(StrEnum):
    AUTOMATIC_REVIEW = "automatic_review"
    MANUAL_FILE_REVIEW = "manual_file_review"
    WORKSPACE_REVIEW = "workspace_review"


class ClaimKind(StrEnum):
    FACT = "fact"
    INFERENCE = "inference"
    ASSUMPTION = "assumption"


class ModelFinding(AetherSchema):
    claim: str = Field(min_length=1, max_length=2_000)
    evidence_ids: list[str] = Field(default_factory=list, max_length=20)
    kind: ClaimKind = ClaimKind.INFERENCE
    confidence: float = Field(default=0.5, ge=0, le=1)
    producer: str = "model"


class OllamaChatRequest(AetherSchema):
    question: str = Field(min_length=1, max_length=4_000)
    model: str | None = Field(default=None, max_length=100)
    task: AnalysisTask = AnalysisTask.MANUAL_FILE_REVIEW
    context: ContextPacket | None = None
    evidence: list[Evidence] = Field(default_factory=list, max_length=1_000)


class OllamaChatResponse(AetherSchema):
    observed_facts: list[ModelFinding]
    inferred_intent: str
    findings: list[ModelFinding]
    time_complexity: str
    space_complexity: str
    assumptions: list[str]
    recommendations: list[str]
    confidence: float = Field(ge=0, le=1)
    model: str
    requested_model: str
    provider: str = "ollama"
    local: bool = True
    task: AnalysisTask
    output_token_limit: int
    content_hash: str
    cached: bool = False
    fallback_used: bool = False


class OllamaStatusResponse(AetherSchema):
    available: bool
    base_url: str
    models: list[str]
    message: str
