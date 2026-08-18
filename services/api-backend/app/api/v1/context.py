from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.schemas.context import ContextPacket, ContextValidationResponse
from app.services.redaction import redact_context

router = APIRouter(prefix="/context", tags=["context"])


@router.post(
    "/validate",
    response_model=ContextValidationResponse,
    responses={403: {"description": "Monitoring consent is disabled"}},
)
async def validate_context(
    packet: ContextPacket,
) -> ContextValidationResponse | JSONResponse:
    if not packet.privacy.monitoring_enabled:
        return JSONResponse(
            status_code=status.HTTP_403_FORBIDDEN,
            content={
                "error": {
                    "code": "MONITORING_CONSENT_REQUIRED",
                    "message": "Enable monitoring and preview the context before transmission.",
                    "correlation_id": "not-created",
                    "retryable": False,
                }
            },
        )

    result = redact_context(packet)
    warnings = []
    if not result.packet.selection and not result.packet.diagnostics:
        warnings.append("Only metadata is present in this context packet.")
    return ContextValidationResponse(
        packet=result.packet,
        redaction_count=result.count,
        warnings=warnings,
    )
