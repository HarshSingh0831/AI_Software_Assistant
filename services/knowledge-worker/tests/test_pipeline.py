import json
from pathlib import Path

import pytest
from aether_knowledge.chunking import chunk_sections
from aether_knowledge.cleaning import clean_sections
from aether_knowledge.loaders import load_content
from aether_knowledge.models import Section
from aether_knowledge.registry import load_registry


def test_html_loader_removes_navigation_and_preserves_sections() -> None:
    sections = load_content(
        (
            b"<html><nav>Menu</nav><main><h1>Debugging</h1>"
            b"<p>Use breakpoints to inspect program state while execution is paused.</p>"
            b"<h2>Console</h2><p>Evaluate expressions in the Debug Console "
            b"during a debugging session.</p></main></html>"
        ),
        "text/html",
        "debugging.html",
    )

    assert sections[0].heading == "Debugging"
    assert "Menu" not in sections[0].content
    assert sections[1].heading == "Console"


def test_cleaning_and_chunking_are_section_aware() -> None:
    cleaned = clean_sections(
        [
            Section(
                "Editing",
                "\n".join(
                    f"Use editing workflow {index} for a distinct repeated change."
                    for index in range(80)
                ),
            )
        ]
    )
    chunks = chunk_sections(cleaned, maximum_characters=200)

    assert len(chunks) > 1
    assert all(chunk.heading.startswith("Editing") for chunk in chunks)
    assert all(len(chunk.content) <= 250 for chunk in chunks)


def test_json_and_markdown_loaders() -> None:
    assert load_content(
        b'{"command": "workbench.action.files.openFile"}', "application/json", "x.json"
    )
    markdown = load_content(b"# Settings\nUse user or workspace settings.", "text/markdown", "x.md")
    assert markdown[0].heading == "Settings"


def test_registry_rejects_non_allowlisted_host(tmp_path: Path) -> None:
    registry = tmp_path / "sources.json"
    registry.write_text(
        json.dumps(
            {
                "sources": [
                    {
                        "id": "bad",
                        "title": "Bad",
                        "url": "https://example.com/docs",
                        "topic": "bad",
                        "product_version": "1",
                    }
                ]
            }
        ),
        encoding="utf-8",
    )

    with pytest.raises(ValueError, match="allowlisted"):
        load_registry(registry)


def test_generated_corpus_has_required_topics_and_metadata() -> None:
    corpus = (
        Path(__file__).resolve().parents[3]
        / "knowledge_base"
        / "vscode"
        / "processed"
        / "chunks.jsonl"
    )
    rows = [json.loads(line) for line in corpus.read_text(encoding="utf-8").splitlines()]

    assert len(rows) >= 200
    assert {row["topic"] for row in rows} >= {
        "debugging",
        "editing",
        "extensions",
        "git",
        "navigation",
        "release-notes",
        "settings",
        "shortcuts",
        "terminal",
    }
    required = {
        "title",
        "url",
        "topic",
        "product_version",
        "source_quality",
        "retrieved_at",
        "content_hash",
        "license_status",
    }
    assert all(required <= row.keys() for row in rows)
