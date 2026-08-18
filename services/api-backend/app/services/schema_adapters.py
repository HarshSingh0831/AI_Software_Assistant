import hashlib
import json
import re
from datetime import UTC, datetime
from pathlib import PurePosixPath
from typing import Any

import yaml

from app.schemas.understanding import Evidence, EvidenceCategory, Relationship


def parse_schema(file: str, content: str) -> tuple[list[Relationship], list[Evidence]]:
    suffix = PurePosixPath(file).suffix.lower()
    relationships: list[Relationship] = []
    claims: list[tuple[str, object, str, int | None]] = []
    parsed: Any = None
    if suffix in {".json", ".yaml", ".yml"}:
        try:
            parsed = json.loads(content) if suffix == ".json" else yaml.safe_load(content)
        except (json.JSONDecodeError, yaml.YAMLError):
            return [], [_evidence(file, "Malformed schema document", None, "error", 1, 1)]
    if isinstance(parsed, dict) and ("openapi" in parsed or "swagger" in parsed):
        for route, methods in parsed.get("paths", {}).items():
            relationships.append(Relationship(kind="api-route", source=file, target=str(route)))
            claims.append(
                (
                    f"OpenAPI route {route}",
                    list(methods) if isinstance(methods, dict) else [],
                    "route",
                    None,
                )
            )
        for schema_name, schema in parsed.get("components", {}).get("schemas", {}).items():
            relationships.append(
                Relationship(kind="schema-entity", source=file, target=str(schema_name))
            )
            for field in schema.get("properties", {}) if isinstance(schema, dict) else {}:
                relationships.append(
                    Relationship(kind="schema-field", source=str(schema_name), target=str(field))
                )
    elif isinstance(parsed, dict) and ("$schema" in parsed or "properties" in parsed):
        title = str(parsed.get("title", PurePosixPath(file).stem))
        for field, definition in parsed.get("properties", {}).items():
            relationships.append(Relationship(kind="schema-field", source=title, target=str(field)))
            claims.append((f"JSON Schema field {field}", definition, "field", None))
    if suffix in {".graphql", ".gql"}:
        for match in re.finditer(r"(?m)^\s*(type|input|interface|enum)\s+(\w+)", content):
            relationships.append(
                Relationship(
                    kind="graphql-type",
                    source=file,
                    target=match.group(2),
                    line=_line(content, match.start()),
                )
            )
        for match in re.finditer(r"(?m)^\s+(\w+)\s*(?:\([^)]*\))?\s*:\s*([\[\]!\w]+)", content):
            relationships.append(
                Relationship(
                    kind="graphql-field",
                    source=file,
                    target=f"{match.group(1)}:{match.group(2)}",
                    line=_line(content, match.start()),
                )
            )
    if suffix == ".sql":
        for match in re.finditer(
            r"(?is)CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w.\"`]+)\s*\((.*?)\)\s*;", content
        ):
            table = match.group(1).strip('"`')
            relationships.append(
                Relationship(
                    kind="database-table",
                    source=file,
                    target=table,
                    line=_line(content, match.start()),
                )
            )
            for column in re.finditer(
                r"(?m)^\s*([\w\"`]+)\s+([A-Z][A-Z0-9_]*(?:\([^)]*\))?)", match.group(2), re.I
            ):
                relationships.append(
                    Relationship(
                        kind="database-column",
                        source=table,
                        target=column.group(1).strip('"`'),
                        line=_line(content, match.start(2) + column.start()),
                    )
                )
        for match in re.finditer(r"(?i)REFERENCES\s+([\w.\"`]+)", content):
            relationships.append(
                Relationship(
                    kind="foreign-key",
                    source=file,
                    target=match.group(1).strip('"`'),
                    line=_line(content, match.start()),
                )
            )
    if re.search(r"\b(BaseModel|models\.Model|@Entity|@Table|DbSet<)", content):
        for match in re.finditer(r"(?m)\bclass\s+(\w+)|@Entity\s*(?:\([^)]*\))?", content):
            target = match.group(1) or "ORM entity"
            relationships.append(
                Relationship(
                    kind="orm-entity",
                    source=file,
                    target=target,
                    line=_line(content, match.start()),
                )
            )
    evidence = [
        _evidence(file, claim, value, value_type, line, index + 1)
        for index, (claim, value, value_type, line) in enumerate(claims)
    ]
    return relationships, evidence


def parse_project_yaml(
    content: str, file: str = ".aether/project.yml"
) -> tuple[dict[str, Any], list[str], list[Evidence]]:
    errors: list[str] = []
    try:
        value = yaml.safe_load(content)
    except yaml.YAMLError as error:
        return (
            {},
            [f"Invalid YAML: {error}"],
            [_evidence(file, "Malformed business configuration", None, "error", 1, 1)],
        )
    if not isinstance(value, dict):
        return {}, ["Project configuration must be an object."], []
    if value.get("version") != 1:
        errors.append("version must equal 1")
    terms = value.get("domain_terms", {})
    if not isinstance(terms, dict):
        errors.append("domain_terms must be an object")
    evidence: list[Evidence] = []
    if isinstance(terms, dict):
        for index, (term, definition) in enumerate(terms.items(), 1):
            if not isinstance(definition, str | dict):
                errors.append(f"domain_terms.{term} must be text or an object")
                continue
            evidence.append(
                _evidence(
                    file, f"Business meaning for {term}", definition, "business-rule", None, index
                )
            )
    return value, errors, evidence


def parse_database_metadata(
    source: str, tables: list[dict[str, Any]], approved: bool
) -> tuple[list[Relationship], list[Evidence]]:
    if not approved:
        raise PermissionError("Database metadata inspection requires explicit approval.")
    relationships: list[Relationship] = []
    evidence: list[Evidence] = []
    for table_index, table in enumerate(tables, 1):
        name = str(table.get("name", "")).strip()
        if not name:
            continue
        relationships.append(Relationship(kind="database-table", source=source, target=name))
        evidence.append(
            _evidence(source, f"Database metadata table {name}", None, "table", None, table_index)
        )
        columns = table.get("columns", [])
        if not isinstance(columns, list):
            continue
        for column_index, column in enumerate(columns, 1):
            if not isinstance(column, dict) or not column.get("name"):
                continue
            column_name = str(column["name"])
            relationships.append(
                Relationship(kind="database-column", source=name, target=column_name)
            )
            reference = column.get("references")
            if isinstance(reference, str) and reference:
                relationships.append(
                    Relationship(
                        kind="foreign-key", source=f"{name}.{column_name}", target=reference
                    )
                )
            evidence.append(
                _evidence(
                    source,
                    f"Database column {name}.{column_name}",
                    {key: value for key, value in column.items() if key != "records"},
                    "column",
                    None,
                    table_index * 1_000 + column_index,
                )
            )
    return relationships, evidence


def _evidence(
    file: str, claim: str, value: object, value_type: str, line: int | None, index: int
) -> Evidence:
    digest = hashlib.sha256(f"{file}:{claim}:{value}".encode()).hexdigest()[:12]
    return Evidence(
        evidence_id=f"schema-{digest}-{index}",
        source=file,
        category=EvidenceCategory.SCHEMA,
        file=file,
        line=line,
        claim=claim,
        value=value,
        value_type=value_type,
        confidence=1,
        timestamp=datetime.now(UTC),
        sensitivity="public",
        authority=75,
    )


def _line(content: str, offset: int) -> int:
    return content.count("\n", 0, offset) + 1
