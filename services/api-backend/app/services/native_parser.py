from collections.abc import Callable, Iterator
from dataclasses import dataclass

import tree_sitter_c
import tree_sitter_c_sharp
import tree_sitter_cpp
import tree_sitter_go
import tree_sitter_java
import tree_sitter_javascript
import tree_sitter_python
import tree_sitter_rust
import tree_sitter_sql
import tree_sitter_typescript
from tree_sitter import Language, Node, Parser

from app.schemas.understanding import Relationship, Symbol, SyntaxNode

LanguageFactory = Callable[[], object]

_LANGUAGES: dict[str, LanguageFactory] = {
    "python": tree_sitter_python.language,
    "py": tree_sitter_python.language,
    "javascript": tree_sitter_javascript.language,
    "javascriptreact": tree_sitter_javascript.language,
    "typescript": tree_sitter_typescript.language_typescript,
    "typescriptreact": tree_sitter_typescript.language_tsx,
    "tsx": tree_sitter_typescript.language_tsx,
    "java": tree_sitter_java.language,
    "c": tree_sitter_c.language,
    "cpp": tree_sitter_cpp.language,
    "c++": tree_sitter_cpp.language,
    "csharp": tree_sitter_c_sharp.language,
    "cs": tree_sitter_c_sharp.language,
    "go": tree_sitter_go.language,
    "rust": tree_sitter_rust.language,
    "sql": tree_sitter_sql.language,
}

_KINDS = {
    "assignment": "assignment",
    "assignment_expression": "assignment",
    "augmented_assignment": "assignment",
    "variable_declarator": "assignment",
    "init_declarator": "assignment",
    "var_spec": "assignment",
    "let_declaration": "assignment",
    "function_definition": "function",
    "function_declaration": "function",
    "method_declaration": "function",
    "method_definition": "function",
    "function_item": "function",
    "class_definition": "class",
    "class_declaration": "class",
    "struct_specifier": "class",
    "struct_item": "class",
    "interface_declaration": "class",
    "import_statement": "import",
    "import_declaration": "import",
    "import_spec": "import",
    "using_directive": "import",
    "preproc_include": "import",
    "call": "call",
    "call_expression": "call",
    "invocation_expression": "call",
    "for_statement": "loop",
    "for_in_statement": "loop",
    "enhanced_for_statement": "loop",
    "while_statement": "loop",
    "do_statement": "loop",
    "loop_expression": "loop",
    "if_statement": "condition",
    "if_expression": "condition",
    "switch_statement": "condition",
    "match_expression": "condition",
}

_LITERALS = {
    "number",
    "number_literal",
    "integer",
    "integer_literal",
    "decimal_integer_literal",
    "int_literal",
    "float_literal",
    "string",
    "string_literal",
    "true",
    "false",
    "null",
    "none",
}


@dataclass(frozen=True)
class NativeParseResult:
    syntax: list[SyntaxNode]
    symbols: list[Symbol]
    relationships: list[Relationship]
    incomplete: bool
    parser: str


def supports(language: str) -> bool:
    return language.lower() in _LANGUAGES


def parse(language: str, content: str) -> NativeParseResult:
    key = language.lower()
    factory = _LANGUAGES.get(key)
    if factory is None:
        raise ValueError(f"No native grammar is registered for {language}.")
    grammar = Language(factory())
    tree = Parser(grammar).parse(content.encode("utf-8"))
    syntax: list[SyntaxNode] = []
    symbols: dict[str, Symbol] = {}
    relationships: list[Relationship] = []
    for node in _walk(tree.root_node):
        _collect_syntax(node, content, syntax)
        _collect_symbol(node, content, symbols)
        _collect_relationship(node, content, relationships)
        if len(syntax) >= 2_000:
            break
    return NativeParseResult(
        syntax=_deduplicate_syntax(syntax),
        symbols=list(symbols.values()),
        relationships=relationships,
        incomplete=tree.root_node.has_error,
        parser=f"Tree-sitter {grammar.name or key}",
    )


def _walk(root: Node) -> Iterator[Node]:
    stack = [root]
    while stack:
        node = stack.pop()
        yield node
        stack.extend(reversed(node.children))


def _collect_syntax(node: Node, content: str, output: list[SyntaxNode]) -> None:
    kind = _KINDS.get(node.type)
    if kind:
        output.append(
            SyntaxNode(
                kind=kind,
                line=node.start_point.row + 1,
                end_line=node.end_point.row + 1,
                name=_node_name(node, content),
                text=_text(node, content)[:500],
                complete=not node.has_error and not node.is_missing,
            )
        )
    elif node.type == "identifier":
        output.append(
            SyntaxNode(
                kind="identifier",
                line=node.start_point.row + 1,
                end_line=node.end_point.row + 1,
                name=_text(node, content),
                text=_text(node, content),
            )
        )
    elif node.type in _LITERALS or node.type.endswith("_literal"):
        output.append(
            SyntaxNode(
                kind="literal",
                line=node.start_point.row + 1,
                end_line=node.end_point.row + 1,
                text=_text(node, content)[:500],
            )
        )
    elif "type" in node.type and node.is_named and len(node.children) <= 2:
        output.append(
            SyntaxNode(
                kind="type",
                line=node.start_point.row + 1,
                end_line=node.end_point.row + 1,
                text=_text(node, content)[:200],
            )
        )
    elif node.type in {"binary_expression", "unary_expression", "boolean_operator"}:
        output.append(
            SyntaxNode(
                kind="operator",
                line=node.start_point.row + 1,
                end_line=node.end_point.row + 1,
                text=_text(node, content)[:500],
            )
        )


def _collect_symbol(node: Node, content: str, symbols: dict[str, Symbol]) -> None:
    if _KINDS.get(node.type) != "assignment":
        return
    name_node = (
        node.child_by_field_name("name")
        or node.child_by_field_name("left")
        or node.child_by_field_name("declarator")
        or node.child_by_field_name("pattern")
    )
    if name_node is None:
        return
    identifier = _first_identifier(name_node) or name_node
    name = _text(identifier, content).strip()
    if not name or len(name) > 200:
        return
    value_node = node.child_by_field_name("value") or node.child_by_field_name("right")
    type_node = node.child_by_field_name("type")
    known, value, inferred_type = _static_value(value_node, content)
    if type_node is not None:
        inferred_type = _text(type_node, content).lstrip(":").strip() or inferred_type
    line = identifier.start_point.row + 1
    symbol = symbols.setdefault(name, Symbol(name=name, kind="variable", line=line))
    symbol.definitions.append(line)
    symbol.assignment_history.append(value if known else "unknown")
    symbol.static_value = value
    symbol.value_known = known
    symbol.inferred_type = inferred_type


def _collect_relationship(node: Node, content: str, output: list[Relationship]) -> None:
    kind = _KINDS.get(node.type)
    line = node.start_point.row + 1
    if kind == "import":
        output.append(
            Relationship(
                kind="imports", source="file", target=_text(node, content)[:500], line=line
            )
        )
    elif kind == "call":
        target = node.child_by_field_name("function") or node.child_by_field_name("name")
        if target is not None:
            output.append(
                Relationship(
                    kind="calls", source="file", target=_text(target, content)[:300], line=line
                )
            )
    elif kind == "class":
        name = _node_name(node, content) or "class"
        base = node.child_by_field_name("superclass") or node.child_by_field_name("bases")
        if base is not None:
            output.append(
                Relationship(
                    kind="inherits", source=name, target=_text(base, content)[:300], line=line
                )
            )


def _node_name(node: Node, content: str) -> str | None:
    child = node.child_by_field_name("name") or node.child_by_field_name("declarator")
    if child is None:
        return None
    identifier = _first_identifier(child) or child
    return _text(identifier, content)[:200]


def _first_identifier(node: Node) -> Node | None:
    if node.type in {"identifier", "field_identifier", "type_identifier"}:
        return node
    for child in node.children:
        if result := _first_identifier(child):
            return result
    return None


def _static_value(node: Node | None, content: str) -> tuple[bool, object, str]:
    if node is None:
        return False, None, "unknown"
    text = _text(node, content).strip()
    kind = node.type
    if kind in {"true", "false"}:
        return True, kind == "true", "bool"
    if kind in {"null", "none", "null_literal"}:
        return True, None, "null"
    if kind in _LITERALS or kind.endswith("_literal"):
        if text.lstrip("+-").isdigit():
            return True, int(text), "int"
        try:
            return True, float(text), "float"
        except ValueError:
            if len(text) >= 2 and text[0] in "\"'`" and text[-1] == text[0]:
                return True, text[1:-1], "str"
    return False, None, "unknown"


def _text(node: Node, content: str) -> str:
    return content.encode("utf-8")[node.start_byte : node.end_byte].decode(
        "utf-8", errors="replace"
    )


def _deduplicate_syntax(items: list[SyntaxNode]) -> list[SyntaxNode]:
    result: list[SyntaxNode] = []
    seen: set[tuple[str, int, str | None, str]] = set()
    for item in items:
        key = (item.kind, item.line, item.name, item.text)
        if key not in seen:
            seen.add(key)
            result.append(item)
    return result
