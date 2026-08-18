from fastapi import APIRouter, HTTPException

from app.schemas.documentation import DocumentationRecord, OfficialDocumentationRequest
from app.services.documentation import retrieve_official

router = APIRouter(prefix="/documentation", tags=["documentation"])


@router.post("/official", response_model=DocumentationRecord)
async def official(request: OfficialDocumentationRequest) -> DocumentationRecord:
    try:
        return await retrieve_official(request)
    except PermissionError as error:
        raise HTTPException(status_code=403, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
