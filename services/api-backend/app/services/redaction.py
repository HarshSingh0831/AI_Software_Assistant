import re
from dataclasses import dataclass

from app.schemas.context import ContextPacket

REDACTION_PATTERNS = (
    re.compile(r"(?i)(api[_-]?key|token|password|secret)\s*[:=]\s*['\"]?([^\s'\"]+)"),
    re.compile(r"(?i)bearer\s+[a-z0-9._~+/=-]+"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"\b(?:sk|ghp|github_pat)_[A-Za-z0-9_-]{16,}\b"),
)


@dataclass(frozen=True)
class RedactionResult:
    packet: ContextPacket
    count: int


def redact_text(value: str) -> tuple[str, int]:
    """Apply Aether's secret patterns to a standalone evidence value."""
    result = value
    count = 0
    for pattern in REDACTION_PATTERNS:
        result, matches = pattern.subn("[REDACTED]", result)
        count += matches
    return result, count


def redact_context(packet: ContextPacket) -> RedactionResult:
    payload = packet.model_dump()
    count = 0

    def redact(value: str) -> str:
        nonlocal count
        result, matches = redact_text(value)
        count += matches
        return result

    if payload["selection"]:
        payload["selection"] = redact(payload["selection"])
    for diagnostic in payload["diagnostics"]:
        diagnostic["message"] = redact(diagnostic["message"])
    payload["privacy"]["redaction_applied"] = count > 0
    return RedactionResult(packet=ContextPacket.model_validate(payload), count=count)
