import re
from enum import StrEnum

from pydantic import Field, field_validator, model_validator

from app.schemas.base import AetherSchema


class RequestType(StrEnum):
    EXPLAIN_ERROR = "explain_error"
    IMPROVE_CODE = "improve_code"
    ANALYZE_ALGORITHM = "analyze_algorithm"
    RECOMMEND_FEATURE = "recommend_feature"
    START_TUTORIAL = "start_tutorial"
    GENERAL_QUESTION = "general_question"


class Diagnostic(AetherSchema):
    severity: str
    message: str = Field(max_length=2_000)
    line: int | None = Field(default=None, ge=0)
    source: str | None = Field(default=None, max_length=100)
    code: str | None = Field(default=None, max_length=100)


class Consent(AetherSchema):
    diagnostics: bool = False
    selected_code: bool = False
    command_usage: bool = False
    learning_analytics: bool = False
    cloud_processing: bool = False
    workspace_parsing: bool = False
    runtime_inspection: bool = False
    tracing: bool = False
    test_execution: bool = False
    external_documentation: bool = False


class Privacy(AetherSchema):
    consent: Consent = Field(default_factory=Consent)
    monitoring_enabled: bool = False
    redaction_applied: bool = False
    content_scope: str = "metadata_only"


class Cursor(AetherSchema):
    line: int = Field(ge=0)
    character: int = Field(ge=0)


class WorkspaceSummary(AetherSchema):
    name: str | None = Field(default=None, max_length=200)
    frameworks: list[str] = Field(default_factory=list, max_length=20)
    top_level_entries: list[str] = Field(default_factory=list, max_length=50)


class ContextPacket(AetherSchema):
    request_type: RequestType
    language: str = Field(max_length=100)
    file_type: str = Field(max_length=30)
    file_path: str | None = Field(default=None, max_length=500)
    cursor: Cursor | None = None
    editor_id: str = Field(max_length=64)
    selection: str | None = Field(default=None, max_length=50_000)
    diagnostics: list[Diagnostic] = Field(default_factory=list, max_length=100)
    workspace_summary: WorkspaceSummary = Field(default_factory=WorkspaceSummary)
    command_usage_counts: dict[str, int] = Field(default_factory=dict)
    privacy: Privacy = Field(default_factory=Privacy)

    @field_validator("file_path")
    @classmethod
    def require_safe_relative_path(cls, value: str | None) -> str | None:
        if value is None:
            return value
        normalized = value.replace("\\", "/")
        parts = normalized.split("/")
        if (
            normalized.startswith("/")
            or re.match(r"^[A-Za-z]:", normalized)
            or ".." in parts
            or any(part.lower().startswith(".env") for part in parts)
            or any(part.lower() in {".git", "node_modules", ".venv"} for part in parts)
        ):
            raise ValueError("file path is outside the permitted workspace context")
        return normalized

    @model_validator(mode="after")
    def enforce_content_consent(self) -> "ContextPacket":
        if self.selection and not (
            self.privacy.consent.selected_code or self.privacy.consent.workspace_parsing
        ):
            raise ValueError("selected code requires consent")
        if self.diagnostics and not self.privacy.consent.diagnostics:
            raise ValueError("diagnostics require consent")
        if self.command_usage_counts and not self.privacy.consent.command_usage:
            raise ValueError("command usage requires consent")
        if len(self.command_usage_counts) > 100 or any(
            count < 0 for count in self.command_usage_counts.values()
        ):
            raise ValueError("command usage counts must be bounded and non-negative")
        return self


class ContextValidationResponse(AetherSchema):
    accepted: bool = True
    packet: ContextPacket
    redaction_count: int = Field(ge=0)
    warnings: list[str] = Field(default_factory=list)
