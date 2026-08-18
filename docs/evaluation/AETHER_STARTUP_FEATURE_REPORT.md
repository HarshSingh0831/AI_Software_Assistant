# Aether Startup Feature Report

## 1. Version

- Old: 1.10.0
- New: 1.11.0

The extension package, session client version, backend package, backend health response, live tests,
and changelogs use 1.11.0 consistently.

## 2. Files changed

| File                                                               | Purpose                                                                                                                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `.vscode/settings.json`                                            | Replaced the obsolete automatic-chat setting with the default startup preference.                                               |
| `CHANGELOG.md`                                                     | Added the 1.11.0 release entry.                                                                                                 |
| `apps/vscode-extension/CHANGELOG.md`                               | Documented extension lifecycle behavior.                                                                                        |
| `apps/vscode-extension/package.json`                               | Added Start/Stop/Restart commands, `aether.startupBehavior`, labels, descriptions, and version 1.11.0.                          |
| `apps/vscode-extension/src/extension.ts`                           | Reduced activation to registration/orchestration; wired prompt, managers, commands, progress, status, logs, and dormant guards. |
| `apps/vscode-extension/src/constants.ts`                           | Added canonical lifecycle command IDs.                                                                                          |
| `apps/vscode-extension/src/services/settings.ts`                   | Added typed startup preference and client version 1.11.0.                                                                       |
| `apps/vscode-extension/src/providers/aetherDashboard.ts`           | Added lifecycle/off/no-editor states, Start action, request cancellation, off-state Chat guard, and safe restoration.           |
| `apps/vscode-extension/src/providers/sidebarProvider.ts`           | Prevented backend sessions while Aether is OFF.                                                                                 |
| `apps/vscode-extension/src/monitoring/activityMonitor.ts`          | Made editor monitoring explicitly startable/stoppable.                                                                          |
| `apps/vscode-extension/src/monitoring/automaticAnalyzer.ts`        | Added immediate lifecycle refresh and a source-safe runtime evidence interface.                                                 |
| `apps/vscode-extension/src/analysis/workspaceReviewer.ts`          | Added disposal, cancellation, and stale-result protection for workspace work.                                                   |
| `apps/vscode-extension/src/security/transmissionPolicy.test.ts`    | Updated the complete typed settings fixture.                                                                                    |
| `apps/vscode-extension/test/e2e/suite/index.js`                    | Added lifecycle commands, real backend/version assertions, restart, and owned shutdown.                                         |
| `scripts/test-vscode-e2e.ps1`                                      | Added an isolated VS Code test profile.                                                                                         |
| `demo-workspace/.vscode/settings.json`                             | Configured isolated always-start Extension Host acceptance.                                                                     |
| `services/api-backend/app/core/config.py`                          | Updated backend health version.                                                                                                 |
| `services/api-backend/pyproject.toml`                              | Updated backend package version.                                                                                                |
| `services/api-backend/tests/test_health.py`                        | Updated health contract expectations.                                                                                           |
| `apps/vscode-extension/src/services/apiClient.integration.test.ts` | Updated live extension contract version.                                                                                        |
| `scripts/test-live-api.ps1`                                        | Updated live API/client expectations.                                                                                           |

## 3. Files created

| File                                  | Purpose                                                                                                          |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `lifecycle/aetherLifecycleManager.ts` | Central OFF/STARTING/READY/STOPPING/ERROR state machine and shared startup promise.                              |
| `lifecycle/backendManager.ts`         | Health, exact compatibility, local launch, polling, ownership, restart, and safe shutdown.                       |
| `lifecycle/extensionServices.ts`      | Consent-aware creation/disposal of analyzer, workspace, runtime, test, monitor, dashboard, and sidebar services. |
| `lifecycle/startupCoordinator.ts`     | Once-per-window Ask/Always/Never evaluation and session decision.                                                |
| `lifecycle/lifecycleStatus.ts`        | Pure status-bar presentation, separate from consent state.                                                       |
| `lifecycle/*.test.ts`                 | Behavioral lifecycle, preference, backend, race, mismatch, ownership, and status tests.                          |

## 4. Startup architecture

`StartupCoordinator` evaluates one persistent preference once per Extension Host window.
`AetherLifecycleManager` owns all valid runtime transitions and one shared startup promise.
`BackendManager` owns backend validation and only processes it spawned. `ExtensionServices` is the
single factory/boundary for background product functionality. Dashboard and Chat application state
remain persistent objects across stop/restart; transient subscriptions are recreated.

## 5. Startup preference

- `ask`: native prompt once per VS Code window. This is the default.
- `alwaysStart`: runs the normal startup pipeline without prompting.
- `neverStart`: remains OFF automatically; manual Start still runs the same pipeline.

The preference is global/persistent. Choosing No is session-only and does not modify it.

## 6. Prompt behavior

The modal native information prompt is issued only by the coordinator's memoized `initialize()`.
Files, cursor movement, tabs, dashboard reopening, focus changes, and repeated initialization calls do
not issue another prompt. It explicitly states that starting does not grant source access.

## 7. Yes behavior

Yes enters STARTING, updates status/progress, checks health and exact version, reuses or launches the
local backend, initializes permitted services, opens/reuses the unified dashboard, refreshes current
Detection safely, and enters READY.

## 8. No behavior

No leaves lifecycle OFF. It starts no backend, analyzer, workspace reviewer, runtime inspector, source
collection, model call, or automatic dashboard. A manually opened dashboard shows an OFF shell with a
Start action.

## 9. Always Start behavior

The prompt first persists `alwaysStart`, then invokes the normal shared `start()` implementation.
Later windows skip the prompt while retaining all consent checks.

## 10. Manual commands

- `Aether: Start` (`aether.start`)
- `Aether: Stop` (`aether.stop`)
- `Aether: Restart` (`aether.restart`)
- `Aether: Open Learning Dashboard` (`aether.openDashboard`) now opens the unified lifecycle-aware dashboard.

Start while READY focuses the existing dashboard. Open Dashboard while OFF does not silently start.

## 11. Backend lifecycle

Health uses a bounded local HTTP request. A compatible backend is reused without ownership. When
offline, the manager resolves the local Aether virtual environment/backend, spawns one hidden uvicorn
process, and polls for at most 45 seconds. The manager tracks that child and kills only that child on
Stop. Simultaneous starts share one promise. Multi-window races converge on the first healthy backend.

## 12. Backend version mismatch

Compatibility is exact for 1.11.0. A 1.9.0/1.10.0 health response throws a clear
`BackendVersionMismatchError`; services and source analysis do not initialize. No existing process is
killed. The error UI offers Retry, logs, settings, or dismissal.

## 13. Consent integration

Start is not consent. Without monitoring plus `workspace_parsing`, Aether still reaches READY and the
dashboard/status show Consent Required without reading the active document. `selected_code` does not
create `WorkspaceReviewer`; only explicit `workspace_parsing` does. Remote/local transmission policy,
redaction, denied paths, and sentinel privacy tests remain unchanged.

## 14. Status bar

States are Aether: Off, Starting, Ready, Stopping, Error, and Consent Required. Consent Required is a
READY lifecycle presentation, not ERROR. Clicking the item uses Start, which starts while OFF/retries
after ERROR and focuses the dashboard while READY.

## 15. Race protection

Lifecycle and backend managers each use a shared in-flight startup promise. Stop aborts STARTING and
waits for cancellation cleanup. Restart is Stop then Start. Analyzer/model controllers, workspace
controllers, scheduled timers, and stale dashboard request state are cancelled during Stop.

## 16. Test results

New extension tests cover prompt once, Yes, No, Always, Never, concurrent Start, Start while STARTING,
Stop during STARTING, Stop while READY, restart transitions, startup ERROR, compatible backend reuse,
automatic launch, mismatch, unknown-port no-kill, backend sharing, and every status presentation.

- Extension: 76 passed, 0 failed, 4 opt-in live cases skipped by the unit command.
- Shared TypeScript: 2 passed, 0 failed.
- Python: 69 passed, 0 failed.

## 17. Regression results

| Suite                 | 1.10.0 baseline | 1.11.0 result |
| --------------------- | --------------: | ------------: |
| TypeScript/JavaScript |       55 passed |     78 passed |
| Python                |       69 passed |     69 passed |
| Failures              |               0 |             0 |

Prettier, ESLint, TypeScript typecheck, Ruff, Black, and strict mypy pass.

## 18. Production build

The complete workspace production build passes, including shared contracts and bundled extension.

## 19. Extension Host test

Passed with an isolated profile. The test asserted a real 1.11.0 backend on port 8769 after initial
startup and after Restart. Logs recorded both complete transition sequences. Final Stop terminated the
owned backend; port 8769 was verified offline afterward.

## 20. Manual acceptance results

| Scenario             | Result                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| A — No               | Behavioral test passed; native click remains a human visual check. Manual Start path uses the tested shared pipeline. |
| B — Yes              | Behavioral transition/consent tests passed; real Extension Host startup passed through the same pipeline.             |
| C — Always Start     | Passed in the isolated Extension Host profile; no prompt blocked startup.                                             |
| D — Never Start      | Automated coordinator test passed; manual Start is independent of preference.                                         |
| E — Version mismatch | Automated exact 1.9.0 mismatch/no-spawn/no-kill test passed; human inspection of notification buttons remains manual. |
| F — Restart          | Real Extension Host restart passed; backend 1.11.0 was healthy afterward and dashboard was reused.                    |
| G — Rapid Start      | Shared-promise tests passed for lifecycle and backend managers.                                                       |

## 21. Limitations

- Visual confirmation of native prompt button layout and status-bar icons remains manual.
- Stable VS Code extension tests do not expose webview DOM, so the existing manual visual checklist
  still covers exact dashboard rendering.
- Automatic local launch currently resolves the repository virtual environment in development or an
  optional bundled `runtime/backend` layout. A distributable that embeds a Python runtime/backend is a
  separate packaging concern; a VSIX without those assets must reuse a configured compatible backend.
- Backend compatibility is intentionally exact, so an old backend must be stopped/upgraded rather than
  silently reused.

## 22. Final recommendation

**Ready for Closed Alpha**

The lifecycle, privacy boundary, real backend launch/restart/shutdown, race handling, quality gates,
and production build are verified. Runtime bundling and final visual acceptance should be completed
before broader distribution.
