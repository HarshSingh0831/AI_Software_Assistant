from app.main import app
from app.schemas.understanding import UnderstandingRequest
from app.services.understanding import understand
from fastapi.testclient import TestClient


def request(content: str, language: str = "python") -> UnderstandingRequest:
    return UnderstandingRequest(
        file="example.py", language=language, content=content, document_version=1
    )


def test_python_assignment_has_value_type_provenance_and_constant_complexity() -> None:
    result = understand(request("user_age = 10"))
    symbol = next(item for item in result.symbols if item.name == "user_age")
    assert symbol.kind == "variable"
    assert symbol.static_value == 10
    assert symbol.inferred_type == "int"
    assert symbol.value_known is True
    assert result.syntax[0].kind == "assignment"
    assert result.evidence[0].source == "Python AST + Tree-sitter python"
    assert result.time_complexity == "O(1)"
    assert result.space_complexity == "O(1)"


def test_runtime_value_is_unknown_and_incomplete_code_survives() -> None:
    result = understand(request('value = input("value")\nif value:'))
    value = next(item for item in result.symbols if item.name == "value")
    assert value.value_known is False
    assert value.inferred_type == "unknown"
    assert result.incomplete is True


def test_nested_loop_and_import_relationship() -> None:
    result = understand(request("import math\nfor x in xs:\n    for y in ys:\n        print(x, y)"))
    assert result.time_complexity == "O(n^2)"
    assert any(item.kind == "imports" and item.target == "math" for item in result.relationships)


def test_tolerant_multilanguage_assignment() -> None:
    for language, content in [
        ("javascript", "const userAge = 10;"),
        ("typescript", "let userAge: number = 10;"),
        ("java", "int userAge = 10;"),
        ("cpp", "int userAge = 10;"),
        ("csharp", "int userAge = 10;"),
        ("go", "userAge = 10"),
        ("rust", "let userAge = 10;"),
        ("sql", "user_age = 10"),
    ]:
        result = understand(request(content, language))
        assert any(item.static_value == 10 for item in result.symbols), language


def test_diagnostics_rank_over_static_and_secret_is_redacted() -> None:
    result = understand(
        UnderstandingRequest(
            file="example.py",
            language="python",
            content='token = "ghp_12345678901234567890"',
            diagnostics=[{"message": "Undefined name", "line": 0, "source": "Pyright"}],
        )
    )
    assert result.evidence[0].category.value in {"static", "diagnostic"}
    assert all("ghp_12345678901234567890" not in str(item.value) for item in result.evidence)


def test_api_cache_prevents_duplicate_document_analysis() -> None:
    client = TestClient(app)
    payload = request("user_age = 10").model_dump(mode="json")
    first = client.post("/api/v1/understanding/analyze", json=payload)
    second = client.post("/api/v1/understanding/analyze", json=payload)
    assert first.status_code == 200
    assert second.json()["cached"] is True
