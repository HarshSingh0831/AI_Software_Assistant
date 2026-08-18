from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.responses import Response

from app.api.v1.assistance import router as assistance_router
from app.api.v1.classification import router as classification_router
from app.api.v1.context import router as context_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.documentation import router as documentation_router
from app.api.v1.external_metadata import router as external_metadata_router
from app.api.v1.health import router as health_router
from app.api.v1.knowledge import router as knowledge_router
from app.api.v1.marketplace import router as marketplace_router
from app.api.v1.ollama import router as ollama_router
from app.api.v1.sessions import router as sessions_router
from app.api.v1.tutorials import router as tutorials_router
from app.api.v1.understanding import router as understanding_router
from app.api.v1.workspace_index import router as workspace_index_router
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.services.database import initialize_database


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    configure_logging()
    initialize_database()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title="Aether API",
        version=settings.app_version,
        docs_url="/docs" if settings.environment != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "Idempotency-Key", "X-Correlation-ID"],
    )

    @application.get("/", tags=["system"])
    async def root() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "status": "ok",
            "message": "Aether API is running.",
            "health": "/health",
            "documentation": "/docs",
        }

    @application.middleware("http")
    async def correlation_id(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request_id = request.headers.get("X-Correlation-ID") or str(uuid4())
        content_length = request.headers.get("content-length")
        if content_length and int(content_length) > 1_000_000:
            return JSONResponse(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                content={"detail": "Request body exceeds the 1 MB safety limit."},
                headers={"X-Correlation-ID": request_id},
            )
        response = await call_next(request)
        response.headers["X-Correlation-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        return response

    application.include_router(health_router)
    application.include_router(health_router, prefix="/api/v1")
    application.include_router(sessions_router, prefix="/api/v1")
    application.include_router(context_router, prefix="/api/v1")
    application.include_router(classification_router, prefix="/api/v1")
    application.include_router(knowledge_router, prefix="/api/v1")
    application.include_router(assistance_router, prefix="/api/v1")
    application.include_router(tutorials_router, prefix="/api/v1")
    application.include_router(dashboard_router, prefix="/api/v1")
    application.include_router(marketplace_router, prefix="/api/v1")
    application.include_router(ollama_router, prefix="/api/v1")
    application.include_router(understanding_router, prefix="/api/v1")
    application.include_router(workspace_index_router, prefix="/api/v1")
    application.include_router(documentation_router, prefix="/api/v1")
    application.include_router(external_metadata_router, prefix="/api/v1")
    return application


app = create_app()
