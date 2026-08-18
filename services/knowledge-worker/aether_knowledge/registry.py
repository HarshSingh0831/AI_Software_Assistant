import json
from pathlib import Path
from urllib.parse import urlparse

from aether_knowledge.models import SourceRecord

ALLOWED_HOSTS = {"code.visualstudio.com"}


def load_registry(path: Path) -> list[SourceRecord]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    sources = [SourceRecord(**item) for item in payload["sources"]]
    identifiers: set[str] = set()
    for source in sources:
        parsed = urlparse(source.url)
        if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
            raise ValueError(f"Source is not allowlisted: {source.url}")
        if source.id in identifiers:
            raise ValueError(f"Duplicate source id: {source.id}")
        identifiers.add(source.id)
    return sources
