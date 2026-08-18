from fastapi import APIRouter

from app.schemas.classification import ClassificationRequest, ClassificationResponse
from app.services.context_classifier import classify_context

router = APIRouter(prefix="/context", tags=["context"])


@router.post("/classify", response_model=ClassificationResponse)
async def classify(request: ClassificationRequest) -> ClassificationResponse:
    return classify_context(request)
