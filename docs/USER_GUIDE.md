# Aether MVP user guide

## Unified dashboard

Aether uses one dashboard with **Detection** and **Chat** tabs. Switching tabs does not clear the current explanation or conversation. The minimize button collapses the dashboard to an **A** launcher; selecting the launcher restores the same state.

Detection follows the active editor and cursor. Its teaching hierarchy is Current Line, Current Block / Function, Code Summary, and Complexity. Temporary incomplete code is described provisionally rather than reported as an immediate syntax failure. Monitoring and the relevant code permissions must still be enabled before source is collected.

## Install

1. Install Python 3.11+, Node.js 20+, pnpm 11.9+, and VS Code 1.95+.
2. Run `Copy-Item .env.example .env`, then `.\scripts\bootstrap.ps1`.
3. Start the local API with `.\scripts\start-aether.ps1` on port `8765`.
4. In VS Code, choose **Extensions: Install from VSIX** and select
   `output/aether-vscode-1.6.0.vsix`.
5. Open the Aether Activity Bar view.

## Privacy

Monitoring and every context permission start disabled. Use **Aether: Privacy and
Consent** to enable only what you want. Before context is sent to the local API,
Aether shows the exact redacted packet. Cloud processing is never silently enabled.

## Main workflows

- **Ask Aether** retrieves grounded VS Code guidance with source names.
- **Aether Chat** opens beside the editor automatically for questions and answers.
- **Aether Detection** updates separately after editor activity and shows exactly
  which permitted context Aether detects.
- With monitoring and selected-code consent enabled, Aether automatically analyzes
  the active file after typing pauses and reports time and space complexity.
- **Explain Current Error** uses consented diagnostics.
- **Recommend Better Approach** analyzes selected algorithms and states tradeoffs.
- **Learn This Feature** opens an adaptive tutorial and quiz.
- **Review Active File** reviews the complete active file for readability and
  structural improvements without editing it.
- **Discover VS Code Extensions** searches the live Marketplace and displays
  publisher, compatibility, rating, install, update, and trust information.
- **Open Learning Dashboard** explains progress metrics and can clear local history.

No suggestion edits a file, runs a command, installs an extension, or changes a
setting without separate user action.
