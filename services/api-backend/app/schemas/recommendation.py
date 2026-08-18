from enum import StrEnum

from pydantic import Field

from app.schemas.base import AetherSchema


class RecommendationType(StrEnum):
    ERROR = "error"
    FEATURE = "feature"
    CODE = "code"
    ALGORITHM = "algorithm"


class Recommendation(AetherSchema):
    type: RecommendationType
    title: str = Field(max_length=200)
    summary: str = Field(max_length=2_000)
    confidence: float = Field(ge=0, le=1)
    requires_user_approval: bool = True
    sources: list[str] = Field(default_factory=list)
