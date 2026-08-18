from fastapi import APIRouter, HTTPException

from app.schemas.external_metadata import DatabaseMetadataRequest, DatabaseMetadataResponse
from app.services.schema_adapters import parse_database_metadata

router = APIRouter(prefix="/schemas", tags=["schemas"])


@router.post("/database-metadata", response_model=DatabaseMetadataResponse)
async def database_metadata(request: DatabaseMetadataRequest) -> DatabaseMetadataResponse:
    try:
        relationships, evidence = parse_database_metadata(
            request.source, request.tables, request.approved
        )
    except PermissionError as error:
        raise HTTPException(status_code=403, detail=str(error)) from error
    return DatabaseMetadataResponse(relationships=relationships, evidence=evidence)
