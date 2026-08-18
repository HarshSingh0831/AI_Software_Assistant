import ast
import hashlib
import json
import re
from collections import OrderedDict
from datetime import UTC, datetime
from typing import Any

from app.schemas.understanding import (
    Conflict,
    DocumentationEvidence,
    Evidence,
    EvidenceCategory,
    Recommendation,
    Relationship,
    Symbol,
    SyntaxNode,
    UnderstandingRequest,
    UnderstandingResponse,
)
from app.services import native_parser
from app.services.complexity import analyze_complexity
from app.services.redaction import redact_text

_cache: OrderedDict[str, UnderstandingResponse] = OrderedDict()
ParseResult = tuple[list[SyntaxNode], list[Symbol], list[Relationship], bool, str]
_MAX_CACHE = 256
_AUTHORITY = {
    "parser": 100,
    "runtime": 90,
    "test": 80,
    "schema": 75,
    "documentation": 70,
    "diagnostic": 95,
    "model": 20,
}


def understand(request: UnderstandingRequest) -> UnderstandingResponse:
    safe_content, _ = redact_text(request.content)
    digest = hashlib.sha256(f"{request.language}\0{safe_content}".encode()).hexdigest()
    context_hash = hashlib.sha256(
        json.dumps(request.project_context or {}, sort_keys=True, default=str).encode()
    ).hexdigest()
    key = f"{request.file}:{request.document_version}:{digest}:{context_hash}"
    if cached := _cache.get(key):
        _cache.move_to_end(key)
        return cached.model_copy(update={"cached": True})
    syntax, symbols, relationships, incomplete, parser = _parse(request.language, safe_content)
    _apply_business_context(symbols, request.project_context or {})
    evidence: list[Evidence] = []
    now = datetime.now(UTC)
    for index, node in enumerate(syntax):
        evidence.append(
            Evidence(
                evidence_id=f"static-{digest[:8]}-{index+1}",
                source=parser,
                category=EvidenceCategory.STATIC,
                file=request.file,
                line=node.line,
                claim=f"Parsed {node.kind}",
                value=node.name or node.text,
                value_type="syntax",
                confidence=1 if node.complete else 0.75,
                timestamp=now,
                authority=_AUTHORITY["parser"],
            )
        )
    for index, diagnostic in enumerate(request.diagnostics):
        message, _ = redact_text(str(diagnostic.get("message", "Diagnostic")))
        rule = str(diagnostic.get("code") or "").strip()
        claim = f"{message} [{rule}]" if rule else message
        evidence.append(
            Evidence(
                evidence_id=f"diagnostic-{digest[:8]}-{index+1}",
                source=str(diagnostic.get("source") or "VS Code diagnostics"),
                category=EvidenceCategory.DIAGNOSTIC,
                file=request.file,
                line=int(diagnostic.get("line", 0)) + 1,
                claim=claim,
                confidence=0.98,
                timestamp=now,
                authority=_AUTHORITY["diagnostic"],
            )
        )
    _append_external_evidence(
        evidence, request.runtime_evidence, "runtime", request.file, digest, now
    )
    _append_external_evidence(evidence, request.test_evidence, "test", request.file, digest, now)
    docs = _documentation(safe_content, request.file, digest)
    evidence.extend(
        Evidence(
            evidence_id=d.evidence_id,
            source=d.source,
            category=EvidenceCategory.DOCUMENTATION,
            file=request.file,
            claim=d.title,
            value=d.excerpt,
            value_type="text",
            confidence=0.9,
            timestamp=now,
            authority=_AUTHORITY["documentation"],
        )
        for d in docs
    )
    conflicts = _conflicts(evidence)
    recommendations = _recommendations(evidence, symbols, incomplete)
    complexity = analyze_complexity(request.language, safe_content)
    result = UnderstandingResponse(
        file=request.file,
        language=request.language,
        content_hash=digest,
        document_version=request.document_version,
        parser=parser,
        incomplete=incomplete,
        syntax=syntax[:500],
        symbols=symbols[:500],
        relationships=relationships[:500],
        documentation=docs[:50],
        evidence=_deduplicate_evidence(evidence)[:1000],
        recommendations=recommendations[:100],
        conflicts=conflicts,
        time_complexity=complexity.time,
        space_complexity=complexity.space,
        complexity=complexity,
        model_provenance=[parser, "Aether deterministic evidence fusion"],
        permissions_required=[
            "runtime inspection requires explicit debugging consent",
            "test execution requires explicit approval",
            "tracing requires explicit consent",
            "external documentation retrieval requires explicit consent",
        ],
    )
    _cache[key] = result
    while len(_cache) > _MAX_CACHE:
        _cache.popitem(last=False)
    return result


def _parse(language: str, content: str) -> ParseResult:
    if native_parser.supports(language):
        native = native_parser.parse(language, content)
        if language.lower() in {"python", "py"}:
            ast_syntax, ast_symbols, ast_relationships, ast_incomplete, _ = _parse_python(content)
            syntax = _merge_syntax(ast_syntax, native.syntax)
            symbols = ast_symbols if not ast_incomplete else native.symbols
            relationships = ast_relationships + native.relationships
            return (
                syntax,
                symbols,
                relationships,
                native.incomplete or ast_incomplete,
                "Python AST + Tree-sitter python",
            )
        fallback_syntax, fallback_symbols, fallback_relationships, fallback_incomplete, _ = (
            _parse_tolerant(language, content)
        )
        return (
            _merge_syntax(native.syntax, fallback_syntax),
            _merge_symbols(native.symbols, fallback_symbols),
            native.relationships + fallback_relationships,
            native.incomplete or fallback_incomplete,
            native.parser,
        )
    return _parse_tolerant(language, content)


def _merge_syntax(primary: list[SyntaxNode], secondary: list[SyntaxNode]) -> list[SyntaxNode]:
    result = list(primary)
    keys = {(item.kind, item.line, item.name, item.text) for item in result}
    for item in secondary:
        key = (item.kind, item.line, item.name, item.text)
        if key not in keys:
            keys.add(key)
            result.append(item)
    return result


def _merge_symbols(primary: list[Symbol], secondary: list[Symbol]) -> list[Symbol]:
    result = list(primary)
    by_name = {item.name: item for item in result}
    for item in secondary:
        existing = by_name.get(item.name)
        if existing is None:
            result.append(item)
            by_name[item.name] = item
        elif not existing.value_known and item.value_known:
            existing.static_value = item.static_value
            existing.value_known = True
            existing.inferred_type = item.inferred_type
            existing.assignment_history = item.assignment_history
    return result


def _parse_python(content: str) -> ParseResult:
    try:
        tree = ast.parse(content)
        incomplete = False
    except SyntaxError:
        return (*_parse_tolerant("python", content)[:3], True, "Python AST tolerant fallback")
    syntax = []
    table: dict[str, Symbol] = {}
    rel: list[Relationship] = []
    for node in ast.walk(tree):
        line = getattr(node, "lineno", 1)
        if isinstance(node, ast.Assign | ast.AnnAssign):
            value = node.value
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            for target in targets:
                if isinstance(target, ast.Name):
                    known, val, typ = _literal(value)
                    syntax.append(
                        SyntaxNode(
                            kind="assignment",
                            line=line,
                            end_line=getattr(node, "end_lineno", line),
                            name=target.id,
                            text=ast.unparse(node),
                        )
                    )
                    sym = table.setdefault(
                        target.id, Symbol(name=target.id, kind="variable", line=line)
                    )
                    sym.definitions.append(line)
                    sym.assignment_history.append(val if known else "unknown")
                    sym.static_value = val
                    sym.value_known = known
                    sym.inferred_type = typ
        elif isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef):
            kind = "class" if isinstance(node, ast.ClassDef) else "function"
            syntax.append(
                SyntaxNode(
                    kind=kind,
                    line=line,
                    end_line=getattr(node, "end_lineno", line),
                    name=node.name,
                    text=node.name,
                )
            )
            table.setdefault(
                node.name, Symbol(name=node.name, kind=kind, line=line, definitions=[line])
            )
            if isinstance(node, ast.ClassDef):
                rel.extend(
                    Relationship(
                        kind="inherits", source=node.name, target=ast.unparse(base), line=line
                    )
                    for base in node.bases
                )
            if hasattr(node, "args"):
                for arg in node.args.args:
                    table.setdefault(
                        arg.arg,
                        Symbol(
                            name=arg.arg,
                            kind="parameter",
                            line=arg.lineno,
                            definitions=[arg.lineno],
                            inferred_type=(
                                ast.unparse(arg.annotation) if arg.annotation else "unknown"
                            ),
                        ),
                    )
        elif isinstance(node, ast.Import | ast.ImportFrom):
            names = [a.name for a in node.names]
            syntax.append(
                SyntaxNode(
                    kind="import",
                    line=line,
                    end_line=getattr(node, "end_lineno", line),
                    text=ast.unparse(node),
                )
            )
            rel.extend(
                Relationship(kind="imports", source="file", target=n, line=line) for n in names
            )
        elif isinstance(node, ast.Call):
            syntax.append(
                SyntaxNode(
                    kind="call",
                    line=line,
                    end_line=getattr(node, "end_lineno", line),
                    name=ast.unparse(node.func),
                    text=ast.unparse(node),
                )
            )
            rel.append(
                Relationship(kind="calls", source="file", target=ast.unparse(node.func), line=line)
            )
        elif isinstance(node, ast.For | ast.While | ast.If):
            syntax.append(
                SyntaxNode(
                    kind=(
                        "for"
                        if isinstance(node, ast.For)
                        else "while" if isinstance(node, ast.While) else "condition"
                    ),
                    line=line,
                    end_line=getattr(node, "end_lineno", line),
                    text=ast.unparse(node).splitlines()[0],
                )
            )
        elif isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load):
            rel.append(Relationship(kind="references", source="file", target=node.id, line=line))
            if node.id in table:
                table[node.id].references.append(line)
    return syntax, list(table.values()), rel, incomplete, "Python AST"


def _parse_tolerant(language: str, content: str) -> ParseResult:
    syntax = []
    table: dict[str, Symbol] = {}
    rel = []
    incomplete = content.count("{") != content.count("}") or content.count("(") != content.count(
        ")"
    )
    assign = re.compile(
        r"^\s*(?:[\w<>\[\],?]+\s+)?(?:let\s+|const\s+|var\s+)?"
        r"([A-Za-z_$][\w$]*)(?:\s*:\s*[\w<>\[\],?| ]+)?\s*=\s*([^=].*?);?\s*$"
    )
    for number, line in enumerate(content.splitlines(), 1):
        stripped = line.strip()
        if not stripped:
            continue
        match = assign.match(line)
        if match:
            name, raw = match.groups()
            known, val, typ = _text_literal(raw.rstrip(";"))
            syntax.append(
                SyntaxNode(
                    kind="assignment",
                    line=number,
                    name=name,
                    text=stripped,
                    complete=not incomplete,
                )
            )
            sym = table.setdefault(name, Symbol(name=name, kind="variable", line=number))
            sym.definitions.append(number)
            sym.assignment_history.append(val if known else "unknown")
            sym.static_value = val
            sym.value_known = known
            sym.inferred_type = typ
        if re.search(r"\b(class|interface|struct)\s+\w+", stripped):
            syntax.append(
                SyntaxNode(kind="class", line=number, text=stripped, complete=not incomplete)
            )
        if re.search(r"\b(function|def|fn|func)\b|\w+\s*\([^;]*\)\s*\{", stripped):
            syntax.append(
                SyntaxNode(kind="function", line=number, text=stripped, complete=not incomplete)
            )
        if re.search(r"\b(for|while|foreach)\b", stripped):
            syntax.append(
                SyntaxNode(kind="loop", line=number, text=stripped, complete=not incomplete)
            )
        if re.search(r"\b(if|else if|switch|case)\b", stripped):
            syntax.append(
                SyntaxNode(kind="condition", line=number, text=stripped, complete=not incomplete)
            )
        imp = re.search(
            r"(?:import|require|include|using)\s*(?:\(|[\w{}*, ]+from\s+)?[\"'<]?([^\"'>;\s)]+)",
            stripped,
        )
        if imp:
            syntax.append(SyntaxNode(kind="import", line=number, text=stripped))
            rel.append(
                Relationship(kind="imports", source="file", target=imp.group(1), line=number)
            )
    return (
        syntax,
        list(table.values()),
        rel,
        incomplete,
        f"Tree-sitter-compatible tolerant {language} parser",
    )


def _literal(node: ast.AST | None) -> tuple[bool, object, str]:
    if node is None:
        return False, None, "unknown"
    try:
        value = ast.literal_eval(node)
        return True, value, type(value).__name__
    except (ValueError, TypeError):
        return False, None, "unknown"


def _text_literal(raw: str) -> tuple[bool, object, str]:
    text = raw.strip()
    if re.fullmatch(r"[-+]?\d+", text):
        return True, int(text), "int"
    if re.fullmatch(r"[-+]?(?:\d+\.\d*|\d*\.\d+)", text):
        return True, float(text), "float"
    if text in {"true", "false", "True", "False"}:
        return True, text.lower() == "true", "bool"
    if text in {"null", "None", "undefined"}:
        return True, None, "null"
    if len(text) >= 2 and text[0] in "\"'`" and text[-1] == text[0]:
        return True, text[1:-1], "str"
    return False, None, "unknown"


def _append_external_evidence(
    output: list[Evidence],
    items: list[dict[str, Any]],
    category: str,
    file: str,
    digest: str,
    now: datetime,
) -> None:
    authority = _AUTHORITY[category]
    for i, item in enumerate(items):
        value, _ = redact_text(str(item.get("value", "")))
        output.append(
            Evidence(
                evidence_id=f"{category}-{digest[:8]}-{i+1}",
                source=str(item.get("source", category)),
                category=EvidenceCategory(category),
                file=file,
                line=item.get("line"),
                claim=str(item.get("claim", "Observed evidence")),
                value=value,
                value_type=str(item.get("type", "unknown")),
                confidence=float(item.get("confidence", 0.9)),
                timestamp=now,
                sensitivity="redacted" if "[REDACTED]" in value else "public",
                authority=authority,
            )
        )


def _documentation(content: str, file: str, digest: str) -> list[DocumentationEvidence]:
    docs = []
    for i, match in enumerate(re.finditer(r"(?m)^\s*(?:#|//|/\*|\*)\s*(.+)$", content)):
        docs.append(
            DocumentationEvidence(
                title="Project comment",
                source=file,
                excerpt=match.group(1)[:500],
                evidence_id=f"doc-{digest[:8]}-{i+1}",
            )
        )
    return docs


def _recommendations(
    evidence: list[Evidence], symbols: list[Symbol], incomplete: bool
) -> list[Recommendation]:
    rec = []
    for e in evidence:
        if e.category == EvidenceCategory.DIAGNOSTIC:
            rec.append(
                Recommendation(
                    message=e.claim,
                    evidence_ids=[e.evidence_id],
                    confidence=e.confidence,
                    producer=e.source,
                )
            )
    if incomplete and evidence:
        rec.append(
            Recommendation(
                message=(
                    "The document is incomplete; findings may change after syntax is completed."
                ),
                evidence_ids=[evidence[0].evidence_id],
                confidence=0.75,
                producer="Aether parser",
                assumption=True,
            )
        )
    return rec


def _conflicts(evidence: list[Evidence]) -> list[Conflict]:
    grouped: dict[str, list[Evidence]] = {}
    for e in evidence:
        if e.value is not None:
            grouped.setdefault(e.claim, []).append(e)
    return [
        Conflict(
            claim=k,
            evidence_ids=[e.evidence_id for e in v],
            resolution="Higher-authority evidence is displayed first.",
        )
        for k, v in grouped.items()
        if len({str(e.value) for e in v}) > 1
    ]


def _deduplicate_evidence(items: list[Evidence]) -> list[Evidence]:
    seen = set()
    result = []
    for item in sorted(items, key=lambda e: e.authority, reverse=True):
        key = (item.category, item.file, item.line, item.claim, str(item.value))
        if key not in seen:
            seen.add(key)
            result.append(item)
    return result


def _has_nested_loops(content: str, language: str) -> bool:
    if language.lower() in {"python", "py"}:
        try:
            tree = ast.parse(content)
            return any(
                isinstance(node, ast.For | ast.While)
                and any(
                    isinstance(child, ast.For | ast.While)
                    for child in ast.walk(node)
                    if child is not node
                )
                for node in ast.walk(tree)
            )
        except SyntaxError:
            pass
    return bool(re.search(r"\b(for|while)\b[\s\S]{0,500}\b(for|while)\b", content))


def _apply_business_context(symbols: list[Symbol], context: dict[str, Any]) -> None:
    terms = context.get("domain_terms", {})
    if not isinstance(terms, dict):
        return
    for symbol in symbols:
        value = terms.get(symbol.name)
        if isinstance(value, str):
            symbol.business_meaning = value
        elif isinstance(value, dict) and isinstance(value.get("meaning"), str):
            symbol.business_meaning = value["meaning"]
