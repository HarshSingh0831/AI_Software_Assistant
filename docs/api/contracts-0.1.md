# API contracts 0.1

All public endpoints use `/api/v1`. The unversioned `/health` route is retained
for deployment probes.

Every contract includes `schema_version: "0.1.0"` and rejects unknown fields on
the backend. TypeScript mirrors live in `packages/shared-types`; Pydantic models
live in `services/api-backend/app/schemas`.

## Health

`GET /health` and `GET /api/v1/health`

```json
{
  "schema_version": "0.1.0",
  "status": "ok",
  "service": "aether-api",
  "version": "0.1.0"
}
```

## Reserved Phase 1 contracts

- `ContextPacket`: bounded editor context plus granular consent.
- `Recommendation`: typed recommendation, confidence, sources, and approval.
- `Tutorial`: objective and ordered instructional steps.
- `AnalyticsSummary`: non-sensitive aggregate learning metrics.

These types are defined now but their routes are introduced in later phases.

## Anonymous session

`POST /api/v1/sessions`

Requires an `Idempotency-Key` header equal to the stable anonymous session ID.
The request declares client version, configured AI provider, and privacy mode.
The response returns Phase 2 capabilities and safe mock recommendation cards.
It never enables monitoring.

## Context validation

`POST /api/v1/context/validate`

The extension constructs a bounded packet only when monitoring and the relevant
granular permissions are enabled. It blocks secret-file paths, applies local
redaction, displays the exact JSON, and transmits only after explicit approval.
The backend rejects monitoring-disabled packets, validates content-to-consent
alignment, rejects unsafe paths, applies defense-in-depth redaction, and returns
the validated packet plus redaction count and warnings.

## Context classification

`POST /api/v1/context/classify`

Accepts a validated context packet, optional question, and skill level. Returns
the classified intent, assistance route, confidence, project/framework
inference, deduplicated diagnostics, context budget, response mode, reasons, and
an optional focused clarification question.
