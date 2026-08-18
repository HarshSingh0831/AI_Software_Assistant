from pathlib import Path

from app.schemas.workspace_index import IndexFileRequest
from app.services.workspace_index import delete_file, index_file, rename_file, workspace_graph

WORKSPACE_ID = "workspace-test-123"


def source(file: str, content: str, version: int = 1) -> IndexFileRequest:
    return IndexFileRequest(
        workspace_id=WORKSPACE_ID,
        file=file,
        language="python",
        content=content,
        document_version=version,
    )


def test_index_persists_and_skips_unchanged_content(tmp_path: Path) -> None:
    database = tmp_path / "graph.db"
    first = index_file(source("age.py", "user_age = 10"), database)
    second = index_file(source("age.py", "user_age = 10", 2), database)
    graph = workspace_graph(WORKSPACE_ID, database)
    assert first.changed is True
    assert second.changed is False
    assert first.analysis is not None
    assert graph.files[0]["content_hash"] == first.analysis.content_hash
    assert graph.symbols[0].name == "user_age"
    assert graph.symbols[0].static_value == 10
    assert graph.evidence[0].evidence_id.startswith("static-")


def test_changed_file_replaces_symbols_and_invalidates_old_graph(tmp_path: Path) -> None:
    database = tmp_path / "graph.db"
    index_file(source("age.py", "user_age = 10"), database)
    index_file(source("age.py", "minimum_age = 18", 2), database)
    graph = workspace_graph(WORKSPACE_ID, database)
    assert [symbol.name for symbol in graph.symbols] == ["minimum_age"]
    assert len(graph.files) == 1


def test_rename_and_delete_update_every_graph_table(tmp_path: Path) -> None:
    database = tmp_path / "graph.db"
    index_file(source("old.py", "user_age = 10"), database)
    assert rename_file(WORKSPACE_ID, "old.py", "new.py", database) is True
    renamed = workspace_graph(WORKSPACE_ID, database)
    assert renamed.files[0]["file_path"] == "new.py"
    assert delete_file(WORKSPACE_ID, "new.py", database) is True
    deleted = workspace_graph(WORKSPACE_ID, database)
    assert deleted.files == []
    assert deleted.symbols == []
    assert deleted.relationships == []
    assert deleted.evidence == []


def test_cross_file_reference_resolves_to_definition(tmp_path: Path) -> None:
    database = tmp_path / "graph.db"
    index_file(source("age.py", "user_age = 10"), database)
    index_file(source("consumer.py", "from age import user_age\nprint(user_age)"), database)
    graph = workspace_graph(WORKSPACE_ID, database)
    assert any(
        item.kind == "resolved-references" and item.target == "age.py:1:user_age"
        for item in graph.relationships
    )


def test_business_configuration_persists_and_enriches_later_symbols(tmp_path: Path) -> None:
    database = tmp_path / "graph.db"
    index_file(
        IndexFileRequest(
            workspace_id=WORKSPACE_ID,
            file=".aether/project.yml",
            language="yaml",
            content=(
                "version: 1\ndomain_terms:\n  user_age:\n"
                "    meaning: Registered user's age\n    type: integer\n"
            ),
        ),
        database,
    )
    index_file(source("age.py", "user_age = 10"), database)
    graph = workspace_graph(WORKSPACE_ID, database)
    symbol = next(item for item in graph.symbols if item.name == "user_age")
    assert symbol.business_meaning == "Registered user's age"
    assert any(item.category.value == "schema" for item in graph.evidence)
