from collections import OrderedDict

from app.schemas.classification import (
    AssistanceRoute,
    ClassificationRequest,
    ClassificationResponse,
    SkillLevel,
)
from app.schemas.context import Diagnostic, RequestType

KEYWORDS: dict[RequestType, tuple[str, ...]] = {
    RequestType.EXPLAIN_ERROR: ("error", "exception", "failed", "diagnostic", "why"),
    RequestType.IMPROVE_CODE: ("refactor", "improve", "clean", "quality", "maintain"),
    RequestType.ANALYZE_ALGORITHM: ("complexity", "algorithm", "faster", "optimize", "big o"),
    RequestType.RECOMMEND_FEATURE: ("shortcut", "feature", "workflow", "command", "vscode"),
    RequestType.START_TUTORIAL: ("teach", "tutorial", "learn", "step by step"),
    RequestType.GENERAL_QUESTION: ("what", "how", "where", "help"),
}


def classify_context(request: ClassificationRequest) -> ClassificationResponse:
    context = request.context
    grouped = group_diagnostics(context.diagnostics)
    intent, confidence, reasons = classify_intent(request)
    frameworks = list(
        OrderedDict.fromkeys(
            [*context.workspace_summary.frameworks, *detect_frameworks(context.file_path or "")]
        )
    )
    project_type = frameworks[0] if frameworks else language_project(context.language)
    characters = len(context.selection or "") + sum(len(item.message) for item in grouped)
    budget = budget_for(request.skill_level, characters)
    enough_context = bool(
        request.user_question
        or context.selection
        or grouped
        or intent in {RequestType.RECOMMEND_FEATURE, RequestType.START_TUTORIAL}
    )
    if not enough_context or confidence < 0.55:
        route = AssistanceRoute.CLARIFICATION
        clarification = clarification_for(intent)
    else:
        route = route_for(intent)
        clarification = None
    return ClassificationResponse(
        intent=intent,
        route=route,
        confidence=confidence,
        project_type=project_type,
        frameworks=frameworks,
        grouped_diagnostics=grouped,
        context_characters=characters,
        context_budget=budget,
        response_mode=response_mode(request.skill_level),
        clarification_question=clarification,
        reasons=reasons,
    )


def classify_intent(
    request: ClassificationRequest,
) -> tuple[RequestType, float, list[str]]:
    requested = request.context.request_type
    text = " ".join(
        [
            request.user_question or "",
            request.context.selection or "",
            *(item.message for item in request.context.diagnostics),
        ]
    ).lower()
    scores = {
        intent: sum(keyword in text for keyword in words) for intent, words in KEYWORDS.items()
    }
    best = max(scores, key=scores.get)  # type: ignore[arg-type]
    best_score = scores[best]
    requested_score = scores[requested]
    if best_score > requested_score:
        return best, min(0.95, 0.65 + best_score * 0.08), [f"Matched {best_score} intent signals."]
    base = 0.72 if requested != RequestType.GENERAL_QUESTION else 0.58
    if request.context.diagnostics and requested == RequestType.EXPLAIN_ERROR:
        base = 0.94
    if request.context.selection and requested in {
        RequestType.IMPROVE_CODE,
        RequestType.ANALYZE_ALGORITHM,
    }:
        base = 0.88
    return requested, base, ["Used the explicit request type and available context."]


def group_diagnostics(diagnostics: list[Diagnostic]) -> list[Diagnostic]:
    unique: dict[tuple[str, str, str | None], Diagnostic] = {}
    for item in diagnostics:
        key = (item.severity.lower(), " ".join(item.message.lower().split()), item.source)
        unique.setdefault(key, item)
    return list(unique.values())


def detect_frameworks(file_path: str) -> list[str]:
    lowered = file_path.lower()
    mapping = {
        "manage.py": "django",
        "main.py": "fastapi",
        "next.config": "nextjs",
        "angular.json": "angular",
        "vite.config": "vite",
    }
    return [framework for marker, framework in mapping.items() if marker in lowered]


def language_project(language: str) -> str:
    return {
        "python": "python",
        "typescript": "node-typescript",
        "javascript": "node-javascript",
    }.get(language.lower(), "general")


def budget_for(level: SkillLevel, characters: int) -> int:
    base = {
        SkillLevel.BEGINNER: 6_000,
        SkillLevel.INTERMEDIATE: 4_500,
        SkillLevel.ADVANCED: 3_500,
    }[level]
    return max(500, min(12_000, max(base, characters + 1_000)))


def response_mode(level: SkillLevel) -> str:
    return {
        SkillLevel.BEGINNER: "explain_with_steps",
        SkillLevel.INTERMEDIATE: "concise_with_rationale",
        SkillLevel.ADVANCED: "technical_and_tradeoff_focused",
    }[level]


def route_for(intent: RequestType) -> AssistanceRoute:
    if intent == RequestType.START_TUTORIAL:
        return AssistanceRoute.TUTORIAL
    if intent in {RequestType.RECOMMEND_FEATURE, RequestType.GENERAL_QUESTION}:
        return AssistanceRoute.RAG
    return AssistanceRoute.ANALYSIS


def clarification_for(intent: RequestType) -> str:
    return {
        RequestType.EXPLAIN_ERROR: "Which diagnostic or failing behavior should Aether explain?",
        RequestType.IMPROVE_CODE: "Select the code you want Aether to improve.",
        RequestType.ANALYZE_ALGORITHM: "Select the algorithm and describe expected input size.",
        RequestType.RECOMMEND_FEATURE: "What task are you trying to complete in VS Code?",
        RequestType.START_TUTORIAL: "Which VS Code feature would you like to learn?",
        RequestType.GENERAL_QUESTION: "What would you like help with in VS Code?",
    }[intent]
