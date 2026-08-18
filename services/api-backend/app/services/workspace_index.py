import hashlib
import json
import sqlite3
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.schemas.understanding import Evidence, Relationship, Symbol, UnderstandingRequest
from app.schemas.workspace_index import IndexFileRequest, IndexFileResponse, WorkspaceGraphResponse
from app.services.database import DATABASE_PATH, connect
from app.services.documentation import index_project_document
from app.services.schema_adapters import parse_project_yaml, parse_schema
from app.services.understanding import understand


def index_file(request: IndexFileRequest, path: Path = DATABASE_PATH) -> IndexFileResponse:
    project_context = request.project_context or _load_business_context(request.workspace_id, path)
    business_evidence: list[Evidence] = []
    if request.file.replace("\\", "/").lower() == ".aether/project.yml":
        project_context, errors, business_evidence = parse_project_yaml(request.content)
        _store_business_context(
            request.workspace_id, request.file, request.content, project_context, errors, path
        )
    analysis = understand(
        UnderstandingRequest(
            file=request.file,
            language=request.language,
            content=request.content,
            document_version=request.document_version,
            project_context=project_context,
        )
    )
    schema_relationships, schema_evidence = parse_schema(request.file, request.content)
    analysis.relationships.extend(schema_relationships)
    analysis.evidence.extend(schema_evidence)
    analysis.evidence.extend(business_evidence)
    if Path(request.file).suffix.lower() in {".md", ".rst", ".txt"}:
        index_project_document(request.workspace_id, request.file, request.content, path)
    with connect(path) as connection:
        current = connection.execute(
            "SELECT content_hash FROM indexed_files WHERE workspace_id=? AND file_path=?",
            (request.workspace_id, request.file),
        ).fetchone()
        if current is not None and current["content_hash"] == analysis.content_hash:
            return IndexFileResponse(status="unchanged", changed=False, analysis=analysis)
        _invalidate_file(connection, request.workspace_id, request.file)
        connection.execute(
            """INSERT INTO indexed_files
               (workspace_id,file_path,language,content_hash,document_version,indexed_at)
               VALUES (?,?,?,?,?,?)""",
            (
                request.workspace_id,
                request.file,
                request.language,
                analysis.content_hash,
                request.document_version,
                datetime.now(UTC).isoformat(),
            ),
        )
        for symbol in analysis.symbols:
            connection.execute(
                """INSERT INTO program_symbols VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    request.workspace_id,
                    request.file,
                    symbol.name,
                    symbol.kind,
                    symbol.line,
                    symbol.inferred_type,
                    json.dumps(symbol.static_value),
                    int(symbol.value_known),
                    json.dumps(symbol.definitions),
                    json.dumps(symbol.references),
                    json.dumps(symbol.assignment_history),
                    symbol.business_meaning,
                ),
            )
        for relationship in analysis.relationships:
            connection.execute(
                """INSERT INTO program_relationships
                   (workspace_id,file_path,kind,source,target,line) VALUES (?,?,?,?,?,?)""",
                (
                    request.workspace_id,
                    request.file,
                    relationship.kind,
                    relationship.source,
                    relationship.target,
                    relationship.line,
                ),
            )
        for evidence in analysis.evidence:
            connection.execute(
                """INSERT OR REPLACE INTO program_evidence
                   (evidence_id,workspace_id,file_path,category,source,claim,value_json,
                    value_type,line,confidence,authority,sensitivity,created_at,expires_at,valid)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)""",
                (
                    evidence.evidence_id,
                    request.workspace_id,
                    request.file,
                    evidence.category,
                    evidence.source,
                    evidence.claim,
                    json.dumps(evidence.value),
                    evidence.value_type,
                    evidence.line,
                    evidence.confidence,
                    evidence.authority,
                    evidence.sensitivity,
                    evidence.timestamp.isoformat(),
                    None,
                ),
            )
    return IndexFileResponse(status="indexed", changed=True, analysis=analysis)


def delete_file(workspace_id: str, file: str, path: Path = DATABASE_PATH) -> bool:
    with connect(path) as connection:
        existed = connection.execute(
            "SELECT 1 FROM indexed_files WHERE workspace_id=? AND file_path=?",
            (workspace_id, file),
        ).fetchone()
        _invalidate_file(connection, workspace_id, file)
        if file.replace("\\", "/").lower() == ".aether/project.yml":
            connection.execute(
                "DELETE FROM business_configuration WHERE workspace_id=?", (workspace_id,)
            )
    return existed is not None


def rename_file(workspace_id: str, file: str, new_file: str, path: Path = DATABASE_PATH) -> bool:
    with connect(path) as connection:
        existing = connection.execute(
            "SELECT 1 FROM indexed_files WHERE workspace_id=? AND file_path=?",
            (workspace_id, file),
        ).fetchone()
        if existing is None:
            return False
        for table in (
            "indexed_files",
            "program_symbols",
            "program_relationships",
            "program_evidence",
        ):
            connection.execute(
                f"UPDATE {table} SET file_path=? WHERE workspace_id=? AND file_path=?",  # noqa: S608
                (new_file, workspace_id, file),
            )
    return True


def workspace_graph(workspace_id: str, path: Path = DATABASE_PATH) -> WorkspaceGraphResponse:
    with connect(path) as connection:
        files = [
            dict(row)
            for row in connection.execute(
                "SELECT * FROM indexed_files WHERE workspace_id=? ORDER BY file_path",
                (workspace_id,),
            )
        ]
        symbol_rows = connection.execute(
            "SELECT * FROM program_symbols WHERE workspace_id=? ORDER BY file_path,line",
            (workspace_id,),
        ).fetchall()
        relationship_rows = connection.execute(
            "SELECT * FROM program_relationships WHERE workspace_id=? ORDER BY file_path,line",
            (workspace_id,),
        ).fetchall()
        now = datetime.now(UTC).isoformat()
        connection.execute(
            """UPDATE program_evidence SET valid=0
               WHERE workspace_id=? AND valid=1 AND expires_at IS NOT NULL AND expires_at<=?""",
            (workspace_id, now),
        )
        evidence_rows = connection.execute(
            "SELECT * FROM program_evidence WHERE workspace_id=? AND valid=1 "
            "ORDER BY authority DESC",
            (workspace_id,),
        ).fetchall()
    symbols = [
        Symbol(
            name=row["name"],
            kind=row["kind"],
            line=row["line"],
            inferred_type=row["inferred_type"],
            static_value=json.loads(row["static_value"]),
            value_known=bool(row["value_known"]),
            definitions=json.loads(row["definitions_json"]),
            references=json.loads(row["references_json"]),
            assignment_history=json.loads(row["assignment_history_json"]),
            business_meaning=row["business_meaning"],
        )
        for row in symbol_rows
    ]
    relationships = [
        Relationship(kind=row["kind"], source=row["source"], target=row["target"], line=row["line"])
        for row in relationship_rows
    ]
    symbol_locations: dict[str, list[tuple[str, int]]] = {}
    for row in symbol_rows:
        symbol_locations.setdefault(row["name"], []).append((row["file_path"], row["line"]))
    resolved: list[Relationship] = []
    for relationship, row in zip(relationships, relationship_rows, strict=True):
        target_name = relationship.target.rsplit(".", 1)[-1].strip("() ")
        for target_file, target_line in symbol_locations.get(target_name, []):
            if target_file != row["file_path"]:
                resolved.append(
                    Relationship(
                        kind=f"resolved-{relationship.kind}",
                        source=row["file_path"],
                        target=f"{target_file}:{target_line}:{target_name}",
                        line=relationship.line,
                    )
                )
    relationships.extend(resolved)
    evidence = [
        Evidence(
            evidence_id=row["evidence_id"],
            source=row["source"],
            category=row["category"],
            file=row["file_path"],
            line=row["line"],
            claim=row["claim"],
            value=json.loads(row["value_json"]),
            value_type=row["value_type"],
            confidence=row["confidence"],
            timestamp=datetime.fromisoformat(row["created_at"]),
            sensitivity=row["sensitivity"],
            authority=row["authority"],
        )
        for row in evidence_rows
    ]
    return WorkspaceGraphResponse(
        workspace_id=workspace_id,
        files=files,
        symbols=symbols,
        relationships=relationships,
        evidence=evidence,
    )


def _invalidate_file(connection: sqlite3.Connection, workspace_id: str, file: str) -> None:
    connection.execute(
        "UPDATE program_evidence SET valid=0 WHERE workspace_id=? AND file_path=?",
        (workspace_id, file),
    )
    connection.execute(
        "DELETE FROM program_relationships WHERE workspace_id=? AND file_path=?",
        (workspace_id, file),
    )
    connection.execute(
        "DELETE FROM program_symbols WHERE workspace_id=? AND file_path=?", (workspace_id, file)
    )
    connection.execute(
        "DELETE FROM indexed_files WHERE workspace_id=? AND file_path=?", (workspace_id, file)
    )


def _load_business_context(workspace_id: str, path: Path) -> dict[str, Any] | None:
    with connect(path) as connection:
        row = connection.execute(
            "SELECT configuration_json FROM business_configuration WHERE workspace_id=?",
            (workspace_id,),
        ).fetchone()
    return json.loads(row["configuration_json"]) if row else None


def _store_business_context(
    workspace_id: str,
    file: str,
    content: str,
    configuration: dict[str, Any],
    errors: list[str],
    path: Path,
) -> None:
    content_hash = hashlib.sha256(content.encode()).hexdigest()
    with connect(path) as connection:
        connection.execute(
            """INSERT OR REPLACE INTO business_configuration
               (workspace_id,file_path,content_hash,configuration_json,
                validation_errors_json,updated_at) VALUES (?,?,?,?,?,?)""",
            (
                workspace_id,
                file,
                content_hash,
                json.dumps(configuration),
                json.dumps(errors),
                datetime.now(UTC).isoformat(),
            ),
        )
