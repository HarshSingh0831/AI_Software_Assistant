from typing import Any

from pydantic import Field

from app.schemas.base import AetherSchema
from app.schemas.understanding import Evidence, Relationship, Symbol, UnderstandingResponse


class IndexFileRequest(AetherSchema):
    workspace_id: str = Field(min_length=8, max_length=128)
    file: str = Field(min_length=1, max_length=500)
    language: str = Field(min_length=1, max_length=50)
    content: str = Field(max_length=250_000)
    document_version: int = Field(default=0, ge=0)
    project_context: dict[str, Any] | None = None


class DeleteFileRequest(AetherSchema):
    workspace_id: str = Field(min_length=8, max_length=128)
    file: str = Field(min_length=1, max_length=500)


class RenameFileRequest(DeleteFileRequest):
    new_file: str = Field(min_length=1, max_length=500)


class IndexFileResponse(AetherSchema):
    status: str
    changed: bool
    analysis: UnderstandingResponse | None = None


class WorkspaceGraphResponse(AetherSchema):
    workspace_id: str
    files: list[dict[str, Any]]
    symbols: list[Symbol]
    relationships: list[Relationship]
    evidence: list[Evidence]
