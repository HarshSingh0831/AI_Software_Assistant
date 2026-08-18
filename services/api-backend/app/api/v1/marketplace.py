import httpx
from fastapi import APIRouter, HTTPException, status

from app.schemas.marketplace import MarketplaceSearchRequest, MarketplaceSearchResponse
from app.services.marketplace import search_marketplace

router = APIRouter(prefix="/marketplace", tags=["marketplace"])


@router.post("/search", response_model=MarketplaceSearchResponse)
async def marketplace_search(
    request: MarketplaceSearchRequest,
) -> MarketplaceSearchResponse:
    try:
        return await search_marketplace(request)
    except (httpx.HTTPError, KeyError, TypeError, ValueError) as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The VS Code Marketplace is temporarily unavailable. Try again later.",
        ) from error
