from enum import StrEnum

from pydantic import Field

from app.schemas.base import AetherSchema
from app.schemas.context import ContextPacket
from app.schemas.knowledge import Citation


class AssistanceMode(StrEnum):
    ERROR = "error"
    FEATURE = "feature"
    CODE = "code"
    ALGORITHM = "algorithm"


class AssistanceRequest(AetherSchema):
    context: ContextPacket
    question: str | None = Field(default=None, max_length=2_000)


class AssistanceResponse(AetherSchema):
    mode: AssistanceMode
    title: str
    summary: str
    explanation: list[str]
    confidence: float = Field(ge=0, le=1)
    reliable: bool
    requires_user_approval: bool = True
    suggested_code: str | None = None
    current_complexity: str | None = None
    recommended_complexity: str | None = None
    current_space_complexity: str | None = None
    recommended_space_complexity: str | None = None
    assumptions: list[str] = Field(default_factory=list)
    tradeoffs: list[str] = Field(default_factory=list)
    verification_steps: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)
    fallback_message: str | None = None
