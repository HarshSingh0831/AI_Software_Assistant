# Troubleshooting

- **Backend offline:** run `.\scripts\start-aether.ps1`, then open
  `http://127.0.0.1:8765/health`.
- **No context available:** enable monitoring plus the specific diagnostics or
  selected-code permission.
- **No reliable answer:** make the VS Code question more specific. Aether intentionally
  refuses to invent evidence.
- **Model unavailable:** run the index builder once with network access so the
  sentence-transformer is cached locally.
- **Dashboard is empty:** accept/dismiss a recommendation or complete a tutorial.
- **Reset learning data:** use **Clear local history** in the dashboard.
- **Extension did not update:** uninstall the previous build, reload VS Code, and
  reinstall the current VSIX.

# Program understanding 1.8

- If native parsing is unavailable, reinstall backend dependencies from `services/api-backend/pyproject.toml`; Aether reports the parser provenance and does not label regex fallback as native.
- If the persistent graph looks stale, save the file once and check backend health. Change/delete events invalidate prior evidence; only valid, unexpired rows are returned.
- Runtime values appear only while an explicitly started debug session is active and runtime-inspection consent is enabled. They are intentionally removed when it ends.
- Aether will not run tests until Test execution consent is enabled and the exact command is approved.
- Official documentation retrieval returns HTTP 403 without external-documentation consent.
