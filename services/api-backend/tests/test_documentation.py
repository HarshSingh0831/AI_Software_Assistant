import asyncio

import httpx
from app.schemas.documentation import OfficialDocumentationRequest
from app.services.documentation import (
    index_project_document,
    list_project_documentation,
    retrieve_official,
)


def test_project_documentation_persists_exact_passages(tmp_path) -> None:
    database = tmp_path / "docs.db"
    records = index_project_document(
        "workspace-docs",
        "README.md",
        "# Aether\n\nUse `user_age` for the registered user's age.",
        database,
    )
    loaded = list_project_documentation("workspace-docs", database)
    assert len(records) == 2
    assert any(item.passage == "Use `user_age` for the registered user's age." for item in loaded)
    assert {item.content_hash for item in loaded} == {records[0].content_hash}


def test_official_retrieval_requires_consent() -> None:
    try:
        asyncio.run(
            retrieve_official(OfficialDocumentationRequest(language="python", topic="assignment"))
        )
    except PermissionError:
        return
    raise AssertionError("Retrieval without consent must be denied")


def test_official_retrieval_preserves_metadata() -> None:
    transport = httpx.MockTransport(
        lambda request: httpx.Response(
            200,
            request=request,
            text=(
                "<title>Python 3.12 documentation</title>"
                "<main>Assignment statements bind names.</main>"
            ),
        )
    )

    async def execute():
        async with httpx.AsyncClient(transport=transport) as client:
            return await retrieve_official(
                OfficialDocumentationRequest(
                    language="python",
                    topic="Assignment",
                    requested_version="3.11",
                    external_retrieval_permitted=True,
                ),
                client,
            )

    result = asyncio.run(execute())
    assert result.title == "Python 3.12 documentation"
    assert result.version == "3.12"
    assert result.version_mismatch
    assert len(result.content_hash) == 64
