from fastapi import APIRouter

from app.schemas.assistance import AssistanceMode, AssistanceRequest, AssistanceResponse
from app.services.assistance import create_assistance

router = APIRouter(prefix="/assist", tags=["assistance"])


@router.post("/error", response_model=AssistanceResponse)
def explain_error(request: AssistanceRequest) -> AssistanceResponse:
    return create_assistance(AssistanceMode.ERROR, request)


@router.post("/feature", response_model=AssistanceResponse)
def recommend_feature(request: AssistanceRequest) -> AssistanceResponse:
    return create_assistance(AssistanceMode.FEATURE, request)


@router.post("/code", response_model=AssistanceResponse)
def improve_code(request: AssistanceRequest) -> AssistanceResponse:
    return create_assistance(AssistanceMode.CODE, request)


@router.post("/algorithm", response_model=AssistanceResponse)
def optimize_algorithm(request: AssistanceRequest) -> AssistanceResponse:
    return create_assistance(AssistanceMode.ALGORITHM, request)
