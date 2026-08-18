# Privacy and security baseline

## Defaults

- Monitoring is disabled until informed, granular consent is granted.
- Diagnostics, selected code, command usage, learning analytics, and cloud
  processing are independent permissions and default to false.
- Phase 1 collects no editor content.

## Data boundaries

- Never log code, selections, prompts, tokens, passwords, API keys, complete
  paths, personal information, or raw model responses.
- Secrets use environment variables on the backend and VS Code SecretStorage in
  the extension.
- Non-local traffic must use TLS.
- Context payloads must be bounded and redacted before transmission.

## Action boundary

AI may explain and recommend. Code patches require a visible diff and approval.
Commands, package installation, deployment, publication, and destructive
operations must never run automatically.

## Consent model

The shared `Consent` contract establishes five opt-ins: diagnostics, selected
code, command usage, learning analytics, and cloud processing. Phase 3 enforces
these permissions through the visible consent and preview flow.

## Phase 3 enforcement

- Monitoring requires a separate master switch and at least one granular
  category permission.
- Collection happens only for an explicit context preview.
- `.env`, credentials, key material, `.git`, virtual environments,
  `node_modules`, generated outputs, and configured secret paths are denied.
- Selected content is limited to the configured character budget; an empty
  selection uses a small line window around the cursor.
- Secret patterns are redacted in the extension and again by the backend.
- Local-only mode rejects remote backend URLs. Remote transmission requires
  `ask-before-cloud` mode and cloud-processing consent.
- The preview shows the exact proposed payload before any transmission.
