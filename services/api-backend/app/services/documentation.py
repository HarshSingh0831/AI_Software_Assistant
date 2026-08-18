import hashlib
import html
import re
from datetime import UTC, datetime
from pathlib import Path

import httpx

from app.schemas.documentation import DocumentationRecord, OfficialDocumentationRequest
from app.services.database import DATABASE_PATH, connect

OFFICIAL_SOURCES = {
    "python": "https://docs.python.org/3/",
    "javascript": "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
    "typescript": "https://www.typescriptlang.org/docs/",
    "java": "https://docs.oracle.com/en/java/",
    "c": "https://en.cppreference.com/w/c",
    "cpp": "https://en.cppreference.com/w/cpp",
    "csharp": "https://learn.microsoft.com/en-us/dotnet/csharp/",
    "go": "https://go.dev/doc/",
    "rust": "https://doc.rust-lang.org/",
    "sql": "https://www.postgresql.org/docs/current/sql.html",
}


def index_project_document(
    workspace_id: str, file: str, content: str, path: Path = DATABASE_PATH
) -> list[DocumentationRecord]:
    digest = hashlib.sha256(content.encode()).hexdigest()
    now = datetime.now(UTC).isoformat()
    records = []
    with connect(path) as connection:
        connection.execute(
            "UPDATE project_documentation SET valid=0 WHERE workspace_id=? AND file_path=?",
            (workspace_id, file),
        )
        for index, passage in enumerate(_passages(content)[:100], 1):
            identity = hashlib.sha256(
                f"{workspace_id}:{file}:{index}:{digest}".encode()
            ).hexdigest()[:16]
            document_id = f"project-doc-{identity}"
            record = DocumentationRecord(
                document_id=document_id,
                title=Path(file).name,
                url=f"workspace://{file}",
                passage=passage,
                retrieved_at=now,
                content_hash=digest,
            )
            records.append(record)
            connection.execute(
                """INSERT OR REPLACE INTO project_documentation
            (document_id,workspace_id,file_path,title,passage,source_url,source_version,content_hash,retrieved_at,valid)
            VALUES (?,?,?,?,?,?,?,?,?,1)""",
                (
                    document_id,
                    workspace_id,
                    file,
                    record.title,
                    passage,
                    record.url,
                    None,
                    digest,
                    now,
                ),
            )
    return records


async def retrieve_official(
    request: OfficialDocumentationRequest, client: httpx.AsyncClient | None = None
) -> DocumentationRecord:
    if not request.external_retrieval_permitted:
        raise PermissionError("External documentation retrieval requires explicit consent.")
    url = OFFICIAL_SOURCES.get(request.language.lower())
    if not url:
        raise ValueError("No allowlisted official documentation source is configured.")
    owns = client is None
    active = client or httpx.AsyncClient(timeout=10, follow_redirects=True)
    try:
        response = await active.get(url)
        response.raise_for_status()
    finally:
        if owns:
            await active.aclose()
    body = response.text
    match = re.search(r"(?is)<title[^>]*>(.*?)</title>", body)
    title = _plain(match.group(1)) if match else f"{request.language} documentation"
    text = _plain(body)
    index = text.lower().find(request.topic.lower())
    passage = text[:2000] if index < 0 else text[max(0, index - 400) : index + 1600]
    digest = hashlib.sha256(body.encode()).hexdigest()
    version_match = re.search(r"\b(\d+(?:\.\d+){0,2})\b", title)
    version = version_match.group(1) if version_match else None
    return DocumentationRecord(
        document_id=f"official-doc-{digest[:16]}",
        title=title,
        url=str(response.url),
        version=version,
        passage=passage,
        retrieved_at=datetime.now(UTC).isoformat(),
        content_hash=digest,
        version_mismatch=bool(
            request.requested_version and version and request.requested_version not in version
        ),
    )


def list_project_documentation(
    workspace_id: str, path: Path = DATABASE_PATH
) -> list[DocumentationRecord]:
    with connect(path) as connection:
        rows = connection.execute(
            "SELECT * FROM project_documentation WHERE workspace_id=? AND valid=1 "
            "ORDER BY file_path,document_id",
            (workspace_id,),
        ).fetchall()
    return [
        DocumentationRecord(
            document_id=r["document_id"],
            title=r["title"],
            url=r["source_url"],
            version=r["source_version"],
            passage=r["passage"],
            retrieved_at=r["retrieved_at"],
            content_hash=r["content_hash"],
        )
        for r in rows
    ]


def _passages(content: str) -> list[str]:
    return [
        re.sub(r"\s+", " ", x).strip()[:2000] for x in re.split(r"\n\s*\n", content) if x.strip()
    ]


def _plain(value: str) -> str:
    clean = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", value)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", clean))).strip()
