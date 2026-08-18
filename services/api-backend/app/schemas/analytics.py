from pydantic import Field

from app.schemas.base import AetherSchema


class AnalyticsSummary(AetherSchema):
    skill_level: str = "beginner"
    recommendations_accepted: int = Field(default=0, ge=0)
    recommendations_rejected: int = Field(default=0, ge=0)
    recommendations_dismissed: int = Field(default=0, ge=0)
    tutorials_completed: int = Field(default=0, ge=0)
    average_quiz_score: float = Field(default=0, ge=0, le=1)
    estimated_actions_saved: int = Field(default=0, ge=0)
    features_learned: list[str] = Field(default_factory=list)
    repeated_error_categories: list[str] = Field(default_factory=list)
    weak_areas: list[str] = Field(default_factory=list)
    strong_areas: list[str] = Field(default_factory=list)
    weekly_summary: str = ""
    metric_explanations: dict[str, str] = Field(default_factory=dict)
