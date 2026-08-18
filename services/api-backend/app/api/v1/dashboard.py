from fastapi import APIRouter, Query

from app.schemas.dashboard import (
    DashboardResponse,
    DataDeletionResponse,
    InteractionRequest,
    RecommendationHistoryItem,
)
from app.services.dashboard import (
    dashboard_summary,
    delete_user_data,
    recommendation_history,
    record_interaction,
)

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard/summary", response_model=DashboardResponse)
def get_dashboard_summary(
    session_id: str = Query(min_length=8, max_length=100),
) -> DashboardResponse:
    return dashboard_summary(session_id)


@router.get("/recommendations", response_model=list[RecommendationHistoryItem])
def get_recommendations(
    session_id: str = Query(min_length=8, max_length=100),
    status: str | None = Query(default=None, pattern="^(accepted|rejected|dismissed)$"),
    recommendation_type: str | None = None,
) -> list[RecommendationHistoryItem]:
    return recommendation_history(session_id, status, recommendation_type)


@router.post("/recommendations/interaction", response_model=RecommendationHistoryItem)
def create_recommendation_interaction(
    request: InteractionRequest,
) -> RecommendationHistoryItem:
    return record_interaction(request)


@router.delete("/user/data", response_model=DataDeletionResponse)
def clear_user_data(
    session_id: str = Query(min_length=8, max_length=100),
) -> DataDeletionResponse:
    deleted = delete_user_data(session_id)
    return DataDeletionResponse(deleted=True, records_deleted=deleted)
