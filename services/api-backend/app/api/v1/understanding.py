from fastapi import APIRouter

from app.schemas.understanding import UnderstandingRequest, UnderstandingResponse
from app.services.understanding import understand

router = APIRouter(prefix="/understanding", tags=["program-understanding"])


@router.post("/analyze", response_model=UnderstandingResponse)
async def analyze(request: UnderstandingRequest) -> UnderstandingResponse:
    return understand(request)
