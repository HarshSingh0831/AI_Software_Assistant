from app.services.schema_adapters import parse_database_metadata, parse_project_yaml, parse_schema


def test_openapi_routes_and_fields_are_connected() -> None:
    relationships, evidence = parse_schema(
        "openapi.yaml",
        """openapi: 3.1.0
paths:
  /users:
    get: {}
components:
  schemas:
    User:
      properties:
        age: {type: integer}
""",
    )
    assert any(item.kind == "api-route" and item.target == "/users" for item in relationships)
    assert any(item.kind == "schema-field" and item.target == "age" for item in relationships)
    assert evidence[0].category.value == "schema"


def test_graphql_and_sql_relationships() -> None:
    graphql, _ = parse_schema("schema.graphql", "type User {\n  age: Int!\n}")
    sql, _ = parse_schema(
        "001.sql", "CREATE TABLE users (\n age INTEGER,\n team_id INTEGER REFERENCES teams(id)\n);"
    )
    assert any(item.kind == "graphql-type" and item.target == "User" for item in graphql)
    assert any(item.kind == "database-table" and item.target == "users" for item in sql)
    assert any(item.kind == "foreign-key" and item.target == "teams" for item in sql)


def test_business_yaml_validation_and_evidence() -> None:
    value, errors, evidence = parse_project_yaml(
        """version: 1
domain_terms:
  user_age:
    meaning: Registered user's age
    type: integer
    allowed_values: [10, 18]
validation_rules:
  - user_age must be non-negative
architectural_constraints:
  - UI calls services only
"""
    )
    assert not errors
    assert value["domain_terms"]["user_age"]["type"] == "integer"
    assert evidence[0].claim == "Business meaning for user_age"


def test_malformed_schema_is_evidence_not_exception() -> None:
    _, evidence = parse_schema("openapi.yaml", "paths: [")
    assert evidence[0].claim == "Malformed schema document"


def test_database_metadata_requires_approval_and_never_keeps_records() -> None:
    try:
        parse_database_metadata("approved-db", [], False)
    except PermissionError:
        pass
    else:
        raise AssertionError("Unapproved metadata must be denied")
    relationships, evidence = parse_database_metadata(
        "approved-db",
        [{"name": "users", "columns": [{"name": "age", "type": "integer", "records": [10]}]}],
        True,
    )
    assert any(item.kind == "database-column" and item.target == "age" for item in relationships)
    assert "records" not in evidence[-1].value
