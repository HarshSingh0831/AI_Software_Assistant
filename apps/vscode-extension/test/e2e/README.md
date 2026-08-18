# Native VS Code smoke suite

Run `powershell -ExecutionPolicy Bypass -File scripts/test-vscode-e2e.ps1` from the repository root.
The suite launches a clean Extension Development Host and verifies activation, dashboard commands,
tab preservation, active-editor changes, cursor movement, stale edit replacement, progressive Python
typing, and graceful handling of an unsupported language. Webview layout and direct DOM interaction
remain manual because VS Code does not expose webview DOM through its stable extension-test API.
