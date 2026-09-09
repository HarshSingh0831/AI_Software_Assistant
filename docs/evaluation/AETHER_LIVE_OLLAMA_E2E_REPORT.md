# Aether Live Ollama End-to-End Validation Report

**Date:** 2026-09-09  
**Target release:** Aether 1.11.0 (Closed Alpha)  
**Assessed model:** `qwen2.5-coder:3b` via Ollama  
**Overall validation status:** **BLOCKED — model service unavailable**

## Environment verification

The documented normal backend startup procedure, `scripts/start-aether.ps1`, was run without changing
production code, configuration, models, or dependencies.

| Component                       | Status       | Exact evidence                                                                                                                                            |
| ------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aether backend                  | PASS         | `http://127.0.0.1:8765/health` returned `{"schema_version":"0.1.0","status":"ok","service":"aether-api","version":"1.11.0"}`.                             |
| Extension/backend compatibility | PASS         | The backend is `1.11.0`, matching the current extension requirement `1.11.0`.                                                                             |
| Ollama service                  | BLOCKED      | `GET /api/v1/ollama/status` returned `available: false`, base URL `http://127.0.0.1:11434`, and `Ollama is not reachable. Start Ollama and pull a model.` |
| `qwen2.5-coder:3b`              | NOT VERIFIED | The service was unreachable, so model installation and availability could not be established.                                                             |

## End-to-end pipeline result

The required pipeline is:

```text
VS Code → Aether Extension → Detection → Backend → Ollama → qwen2.5-coder:3b → Dashboard
```

It was **not executed** in this validation because the configured Ollama service was unavailable before
a model request could be sent. Consequently, there is no truthful current value for model attribution,
fallback use, confidence, request latency, or response latency.

The following model-dependent scenarios remain unverified in the current environment:

- `A = 10` and `print("Harsh")` live model explanations.
- Function/block summary for `calculate_total(items)`.
- Rapid edit and rapid Chat stale-result checks through a live model.
- Unknown-function, binary-search, recursion, and C `printf()` model-path cases.
- Live privacy-sentinel confirmation through the complete pipeline.

## Root-cause hypothesis

The local Ollama service is stopped, not listening on the configured default endpoint, or inaccessible
to the backend process. This is an environment prerequisite failure; it is not evidence that
`qwen2.5-coder:3b` generated an invalid response. No remediation was attempted during validation.

## Release conclusion

The backend and extension compatibility checks pass. The model-dependent live acceptance test remains
blocked. Aether remains **Ready for Closed Alpha**, not production-ready. Do not represent a fresh live
Ollama validation as passed until Ollama is running and `qwen2.5-coder:3b` responds through the complete
VS Code dashboard pipeline.
