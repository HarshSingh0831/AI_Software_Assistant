from app.schemas.assistance import AssistanceMode, AssistanceRequest, AssistanceResponse
from app.services.knowledge_retriever import get_retriever


def create_assistance(mode: AssistanceMode, request: AssistanceRequest) -> AssistanceResponse:
    context = request.context
    selection = context.selection or ""
    diagnostic = context.diagnostics[0].message if context.diagnostics else ""
    query = (
        request.question
        or {
            AssistanceMode.ERROR: f"{context.language} {diagnostic} debugging error",
            AssistanceMode.FEATURE: f"VS Code {context.language} feature workflow",
            AssistanceMode.CODE: f"{context.language} code editing refactoring",
            AssistanceMode.ALGORITHM: f"{context.language} algorithm performance optimization",
        }[mode]
    )
    knowledge = get_retriever().search(query, top_k=3)
    common = dict(
        mode=mode,
        confidence=knowledge.confidence,
        reliable=knowledge.reliable,
        citations=knowledge.citations,
        requires_user_approval=True,
        fallback_message=knowledge.fallback_message,
    )
    if not knowledge.reliable and mode not in {AssistanceMode.CODE, AssistanceMode.ALGORITHM}:
        return AssistanceResponse(
            title="No reliable grounded answer",
            summary=knowledge.fallback_message or "No reliable evidence was found.",
            explanation=["Try adding a specific error message, language, or desired outcome."],
            **common,
        )

    evidence_summary = (
        knowledge.evidence[0].excerpt
        if knowledge.evidence
        else (
            "The static analysis is grounded in the consented code content; "
            "no external citation was available."
        )
    )
    if not knowledge.reliable:
        common.update(reliable=True, confidence=0.7, fallback_message=None)
    if mode == AssistanceMode.ERROR:
        return AssistanceResponse(
            title="Error explanation",
            summary=diagnostic or "Review the reported diagnostic at the selected location.",
            explanation=[
                "The diagnostic is the primary evidence from your editor context.",
                evidence_summary,
            ],
            assumptions=["The first diagnostic is the issue you want explained."],
            verification_steps=[
                "Reproduce the error.",
                "Apply a chosen fix manually.",
                "Run the relevant test or debugger again.",
            ],
            **common,
        )
    if mode == AssistanceMode.FEATURE:
        return AssistanceResponse(
            title="Feature recommendation",
            summary=evidence_summary,
            explanation=["This recommendation is grounded in the approved VS Code documentation."],
            assumptions=[
                "You want an editor-native workflow without automatic configuration changes."
            ],
            tradeoffs=["Enabling an extension or setting may change editor behavior."],
            verification_steps=[
                "Review the cited documentation.",
                "Approve and configure the feature manually.",
            ],
            **common,
        )
    if mode == AssistanceMode.CODE:
        findings = _review_code(selection, context.language)
        return AssistanceResponse(
            title="Code improvement",
            summary=f"Found {len(findings)} review observation(s); no file was changed.",
            explanation=findings + [evidence_summary],
            assumptions=["The consented file content is representative and may be truncated."],
            tradeoffs=["Readability refactors can increase line count."],
            verification_steps=[
                "Review the proposed shape.",
                "Approve edits explicitly.",
                "Run formatting, linting, and tests.",
            ],
            **common,
        )

    nested = (
        any(marker in selection for marker in ("for ", "while "))
        and selection.count("for ") + selection.count("while ") > 1
    )
    return AssistanceResponse(
        title="Algorithm optimization",
        summary=(
            "Consider replacing repeated linear lookup with an indexed set or map."
            if nested
            else "Measure the hot path before changing the algorithm."
        ),
        explanation=[
            "Nested traversal can approach quadratic time when both loops scale with input.",
            evidence_summary,
        ],
        current_complexity="O(n^2)" if nested else "Unknown without input constraints",
        recommended_complexity=(
            "O(n) expected with a hash-based index" if nested else "Profile-dependent"
        ),
        current_space_complexity=(
            "O(1) auxiliary" if nested else "Unknown without input constraints"
        ),
        recommended_space_complexity=(
            "O(n) auxiliary for a hash-based index" if nested else "Profile-dependent"
        ),
        assumptions=(
            ["Nested loops scale with the same input size."]
            if nested
            else ["No representative benchmark was supplied."]
        ),
        tradeoffs=(
            ["A hash-based index typically uses O(n) additional memory."]
            if nested
            else ["Premature optimization may reduce clarity."]
        ),
        verification_steps=[
            "Create a representative benchmark.",
            "Approve any rewrite.",
            "Compare correctness and runtime.",
        ],
        **common,
    )


def _review_code(source: str, language: str) -> list[str]:
    if not source.strip():
        return ["No code content was provided for review."]
    lines = source.splitlines()
    findings: list[str] = []
    long_lines = [index for index, line in enumerate(lines, 1) if len(line) > 100]
    if long_lines:
        findings.append(
            f"Readability: {len(long_lines)} line(s) exceed 100 characters; "
            f"wrap lines such as {long_lines[:5]}."
        )
    deep = [
        index for index, line in enumerate(lines, 1) if len(line) - len(line.lstrip(" \t")) >= 16
    ]
    if deep:
        findings.append(
            f"Structure: deep nesting appears near lines {deep[:5]}; "
            "extract guard clauses or helper functions."
        )
    if len(lines) > 300:
        findings.append(
            "Structure: the file is large; separate cohesive responsibilities into smaller modules."
        )
    lowered = source.lower()
    if language == "python" and "except:" in lowered:
        findings.append("Correctness: replace bare except clauses with specific exception types.")
    if any(token in source for token in ("eval(", "exec(")):
        findings.append(
            "Safety: avoid dynamic eval/exec unless input is strictly trusted and validated."
        )
    if "TODO" in source or "FIXME" in source:
        findings.append(
            "Maintainability: resolve or track TODO/FIXME markers with explicit issue context."
        )
    repeated = len(lines) - len({line.strip() for line in lines if line.strip()})
    if repeated >= 5:
        findings.append("Duplication: repeated statements may be candidates for a named helper.")
    if not findings:
        findings.append(
            "No obvious structural smell was detected by the static review; "
            "verify naming, tests, and domain boundaries manually."
        )
    return findings
