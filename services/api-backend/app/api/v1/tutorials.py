import httpx
from fastapi import APIRouter, HTTPException, status

from app.schemas.tutorial import (
    Tutorial,
    TutorialGenerateRequest,
    TutorialProgressRequest,
    TutorialProgressResponse,
)
from app.services.tutorial_engine import generate_any_tutorial, save_progress

router = APIRouter(prefix="/tutorials", tags=["tutorials"])


@router.post("/generate", response_model=Tutorial)
async def create_tutorial(request: TutorialGenerateRequest) -> Tutorial:
    try:
        return await generate_any_tutorial(request)
    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Official VS Code documentation is unavailable for this tutorial topic.",
        ) from error


@router.post("/progress", response_model=TutorialProgressResponse)
def update_tutorial_progress(
    request: TutorialProgressRequest,
) -> TutorialProgressResponse:
    return save_progress(request)
