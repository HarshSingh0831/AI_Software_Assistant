import hashlib
import json
from collections import OrderedDict

import httpx
from pydantic import BaseModel, Field, ValidationError

from app.core.config import get_settings
from app.schemas.ollama import (
    AnalysisTask,
    ClaimKind,
    ModelFinding,
    OllamaChatRequest,
    OllamaChatResponse,
    OllamaStatusResponse,
)

TOKEN_LIMITS = {
    AnalysisTask.AUTOMATIC_REVIEW: 256,
    AnalysisTask.MANUAL_FILE_REVIEW: 1024,
    AnalysisTask.WORKSPACE_REVIEW: 2048,
}
PRIMARY_TIMEOUTS = {
    AnalysisTask.AUTOMATIC_REVIEW: 120,
    AnalysisTask.MANUAL_FILE_REVIEW: 240,
    AnalysisTask.WORKSPACE_REVIEW: 480,
}
MAX_CACHE_ENTRIES = 256
_cache: OrderedDict[str, OllamaChatResponse] = OrderedDict()


class ModelAnalysis(BaseModel):
    observed_facts: list[ModelFinding] = Field(default_factory=list)
    inferred_intent: str
    findings: list[ModelFinding] = Field(default_factory=list)
    time_complexity: str = "unknown"
    space_complexity: str = "unknown"
    assumptions: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    confidence: float = Field(default=0.5, ge=0, le=1)


async def ollama_status() -> OllamaStatusResponse:
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            response = await client.get(f"{settings.ollama_base_url}/api/tags")
            response.raise_for_status()
        models = [item.get("name", "") for item in response.json().get("models", [])]
        models = [model for model in models if model]
        return OllamaStatusResponse(
            available=True,
            base_url=settings.ollama_base_url,
            models=models,
            message="Ollama is connected.",
        )
    except (httpx.HTTPError, ValueError):
        return OllamaStatusResponse(
            available=False,
            base_url=settings.ollama_base_url,
            models=[],
            message="Ollama is not reachable. Start Ollama and pull a model.",
        )


async def ollama_chat(request: OllamaChatRequest) -> OllamaChatResponse:
    settings = get_settings()
    requested_model = request.model or settings.ollama_model
    content_hash = _content_hash(request)
    question_hash = hashlib.sha256(request.question.encode()).hexdigest()
    cache_key = f"{requested_model}:{request.task}:{content_hash}:{question_hash}"
    cached = _cache.get(cache_key)
    if cached:
        _cache.move_to_end(cache_key)
        return cached.model_copy(update={"cached": True})

    token_limit = TOKEN_LIMITS[request.task]
    fallback_used = False
    model = requested_model
    try:
        analysis = await _call_model(request, model, token_limit, PRIMARY_TIMEOUTS[request.task])
    except (httpx.HTTPError, ValueError, ValidationError, KeyError):
        fallback_used = True
        model = settings.ollama_fallback_model
        try:
            fallback_timeout = min(60, max(20, PRIMARY_TIMEOUTS[request.task] // 3))
            analysis = await _call_model(request, model, min(token_limit, 1024), fallback_timeout)
        except (httpx.HTTPError, ValueError, ValidationError, KeyError):
            model = "aether-static-analysis"
            analysis = _static_analysis(request)

    analysis = _validate_citations(analysis, request)

    result = OllamaChatResponse(
        **analysis.model_dump(),
        model=model,
        requested_model=requested_model,
        task=request.task,
        output_token_limit=token_limit,
        content_hash=content_hash,
        fallback_used=fallback_used,
    )
    _cache[cache_key] = result
    _cache.move_to_end(cache_key)
    while len(_cache) > MAX_CACHE_ENTRIES:
        _cache.popitem(last=False)
    return result


async def _call_model(
    request: OllamaChatRequest,
    model: str,
    token_limit: int,
    timeout_seconds: int,
) -> ModelAnalysis:
    settings = get_settings()
    context = request.context
    code = context.selection if context and context.selection else ""
    diagnostics = "\n".join(item.message for item in context.diagnostics) if context else ""
    language = context.language if context else "unknown"
    system = (
        "You are Aether, a local VS Code coding reviewer. Analyze only supplied context. "
        "Return JSON matching the supplied schema. Be explicit about uncertainty. Never claim "
        "to execute or edit code. Every observed fact and finding must contain claim, "
        "evidence_ids, kind, confidence and producer. Cite only supplied evidence IDs. "
        "Time and space complexity must include Big-O when inferable. For automatic review, "
        "return at most one observed fact, one finding, one assumption and one recommendation. "
        "Keep every claim and intent under twelve words so the JSON finishes within the limit."
    )
    evidence_text = "\n".join(
        f"[{item.evidence_id}] {item.source}: {item.claim} = {item.value}"
        for item in request.evidence[:20]
    )
    user = (
        f"Task: {request.task}\nQuestion: {request.question}\nLanguage: {language}\n"
        f"Diagnostics:\n{diagnostics or 'None'}\nEvidence:\n{evidence_text or 'None'}\n"
        f"Code:\n{code or 'No code context was permitted.'}"
    )
    timeout = httpx.Timeout(timeout_seconds)
    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.post(
            f"{settings.ollama_base_url}/api/chat",
            json={
                "model": model,
                "stream": False,
                "format": _ollama_output_schema(),
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "options": {"temperature": 0.1, "num_predict": token_limit},
            },
        )
        response.raise_for_status()
    content = response.json()["message"]["content"]
    return _parse_analysis(content)


def _parse_analysis(content: str) -> ModelAnalysis:
    raw = json.loads(content)
    if not isinstance(raw, dict):
        raise ValueError("Ollama structured response was not an object.")

    def string_list(key: str) -> list[str]:
        value = raw.get(key, [])
        if isinstance(value, str):
            return [value]
        if isinstance(value, list):
            return [str(item) for item in value if item is not None]
        return []

    confidence = raw.get("confidence", 0.5)
    try:
        confidence_value = float(confidence)
    except (TypeError, ValueError):
        confidence_value = 0.5
    if confidence_value > 1:
        confidence_value /= 100

    findings = _parse_findings(raw.get("findings", []))
    observed_facts = _parse_findings(raw.get("observed_facts", []), ClaimKind.FACT)
    recommendations = string_list("recommendations")
    if not findings:
        findings = [
            ModelFinding(
                claim="No additional issue was identified from the supplied context.",
                kind=ClaimKind.ASSUMPTION,
            )
        ]
    if not recommendations:
        recommendations = ["Validate behavior with representative tests before changing code."]
    return ModelAnalysis(
        observed_facts=observed_facts,
        inferred_intent=str(
            raw.get("inferred_intent")
            or raw.get("intent")
            or raw.get("summary")
            or "Review the supplied code"
        ),
        findings=findings,
        time_complexity=str(
            raw.get("time_complexity") or raw.get("current_complexity") or "unknown"
        ),
        space_complexity=str(
            raw.get("space_complexity") or raw.get("current_space_complexity") or "unknown"
        ),
        assumptions=string_list("assumptions"),
        recommendations=recommendations,
        confidence=max(0, min(1, confidence_value)),
    )


def _ollama_output_schema() -> dict[str, object]:
    finding = {
        "type": "object",
        "properties": {
            "claim": {"type": "string"},
            "evidence_ids": {"type": "array", "items": {"type": "string"}},
            "kind": {"type": "string", "enum": ["fact", "inference", "assumption"]},
            "confidence": {"type": "number"},
            "producer": {"type": "string"},
        },
        "required": ["claim", "evidence_ids", "kind", "confidence", "producer"],
    }
    return {
        "type": "object",
        "properties": {
            "observed_facts": {"type": "array", "items": finding},
            "inferred_intent": {"type": "string"},
            "findings": {"type": "array", "items": finding},
            "time_complexity": {"type": "string"},
            "space_complexity": {"type": "string"},
            "assumptions": {"type": "array", "items": {"type": "string"}},
            "recommendations": {"type": "array", "items": {"type": "string"}},
            "confidence": {"type": "number"},
        },
        "required": [
            "observed_facts",
            "inferred_intent",
            "findings",
            "time_complexity",
            "space_complexity",
            "assumptions",
            "recommendations",
            "confidence",
        ],
    }


def _content_hash(request: OllamaChatRequest) -> str:
    context = request.context
    payload = {
        "language": context.language if context else None,
        "selection": context.selection if context else None,
        "diagnostics": [item.message for item in context.diagnostics] if context else [],
        "evidence": [item.evidence_id for item in request.evidence],
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()


def _static_analysis(request: OllamaChatRequest) -> ModelAnalysis:
    context = request.context
    code = context.selection if context and context.selection else ""
    loops = code.count("for ") + code.count("while ")
    nested = loops > 1
    evidence_ids = [item.evidence_id for item in request.evidence]
    findings = [
        ModelFinding(
            claim="Model analysis was unavailable; showing deterministic static findings.",
            evidence_ids=evidence_ids[:1],
            kind=ClaimKind.FACT,
            confidence=0.9,
            producer="aether-static-analysis",
        )
    ]
    recommendations = ["Review naming, tests, and error handling before applying changes."]
    if nested:
        findings.append(
            ModelFinding(
                claim="Multiple loops may scale together and approach quadratic time.",
                evidence_ids=evidence_ids[:2],
                kind=ClaimKind.INFERENCE,
                confidence=0.7,
                producer="aether-static-analysis",
            )
        )
        recommendations.append("Consider a set or map to avoid repeated linear lookup.")
    if "eval(" in code or "exec(" in code:
        findings.append(
            ModelFinding(
                claim="Dynamic evaluation can execute untrusted input.",
                evidence_ids=evidence_ids[:1],
                kind=ClaimKind.INFERENCE,
                confidence=0.9,
                producer="aether-static-analysis",
            )
        )
        recommendations.append("Replace dynamic evaluation with explicit parsing or dispatch.")
    return ModelAnalysis(
        observed_facts=[],
        inferred_intent="Static review of the supplied code",
        findings=findings,
        time_complexity="O(n^2)" if nested else "unknown",
        space_complexity="O(1) auxiliary" if nested else "unknown",
        assumptions=["Static analysis has no runtime inputs or execution trace."],
        recommendations=recommendations,
        confidence=0.45,
    )


def _parse_findings(
    value: object, default_kind: ClaimKind = ClaimKind.INFERENCE
) -> list[ModelFinding]:
    items = value if isinstance(value, list) else [value]
    findings: list[ModelFinding] = []
    for item in items:
        if isinstance(item, str) and item.strip():
            findings.append(ModelFinding(claim=item, kind=ClaimKind.ASSUMPTION))
        elif isinstance(item, dict) and item.get("claim"):
            try:
                findings.append(ModelFinding.model_validate({"kind": default_kind, **item}))
            except ValidationError:
                findings.append(ModelFinding(claim=str(item["claim"]), kind=ClaimKind.ASSUMPTION))
    return findings


def _validate_citations(analysis: ModelAnalysis, request: OllamaChatRequest) -> ModelAnalysis:
    evidence = {item.evidence_id: item for item in request.evidence}

    def validate(finding: ModelFinding) -> ModelFinding:
        valid_ids = [item for item in finding.evidence_ids if item in evidence]
        if not valid_ids:
            return finding.model_copy(
                update={
                    "evidence_ids": [],
                    "kind": ClaimKind.ASSUMPTION,
                    "confidence": min(finding.confidence, 0.5),
                }
            )
        claim_terms = {term.lower() for term in finding.claim.split() if len(term) > 3}
        support = " ".join(
            f"{evidence[item].claim} {evidence[item].value}" for item in valid_ids
        ).lower()
        supported = any(term in support for term in claim_terms)
        return finding.model_copy(
            update={
                "evidence_ids": valid_ids,
                "kind": finding.kind if supported else ClaimKind.ASSUMPTION,
                "confidence": finding.confidence if supported else min(finding.confidence, 0.5),
            }
        )

    return analysis.model_copy(
        update={
            "observed_facts": [validate(item) for item in analysis.observed_facts],
            "findings": [validate(item) for item in analysis.findings],
        }
    )
