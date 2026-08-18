from datetime import datetime

from pydantic import Field

from app.schemas.analytics import AnalyticsSummary
from app.schemas.base import AetherSchema


class InteractionRequest(AetherSchema):
    session_id: str = Field(min_length=8, max_length=100)
    recommendation_id: str
    recommendation_type: str
    title: str = Field(max_length=200)
    summary: str = Field(max_length=2_000)
    action: str = Field(pattern="^(accepted|rejected|dismissed)$")
    topic: str | None = Field(default=None, max_length=100)
    estimated_actions_saved: int = Field(default=0, ge=0, le=100)


class RecommendationHistoryItem(AetherSchema):
    id: int
    recommendation_id: str
    recommendation_type: str
    title: str
    summary: str
    status: str
    topic: str | None
    created_at: datetime


class DashboardResponse(AetherSchema):
    summary: AnalyticsSummary
    generated_at: datetime


class DataDeletionResponse(AetherSchema):
    deleted: bool
    records_deleted: int = Field(ge=0)
