# Aether Remediation Report

## Bugs fixed

| Bug            | Status | Root cause and fix                                                                                                                                                                                                                         | Regression verification                                              |
| -------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| AETHER-BUG-001 | Fixed  | Source reads occurred below scattered consent checks. `SourceAccessPolicy` now gates active-document, selection, workspace, local-model, and remote-model access before text extraction. Detection renders a source-free permission state. | P-001 sentinel/policy tests and context path review.                 |
| AETHER-BUG-002 | Fixed  | `selected_code` was treated as workspace authority. Workspace review/indexing and workspace metadata now require `workspace_parsing` specifically.                                                                                         | P-002/P-003 policy tests.                                            |
| AETHER-BUG-003 | Fixed  | Every loop was considered linear. Python AST analysis recognizes interval-halving behavior.                                                                                                                                                | C-005 returns `O(log n)`.                                            |
| AETHER-BUG-004 | Fixed  | Self-recursion was not composed. AST call counts now distinguish one decreasing recursive branch from multiple branches.                                                                                                                   | C-007 `O(n)/O(n)`; C-008 `O(2^n)/O(n)`.                              |
| AETHER-BUG-005 | Fixed  | Absence of visible loops implied constant work. Unresolved calls now make total time and space `UNKNOWN`, including when a known surrounding contribution exists.                                                                          | C-009.                                                               |
| AETHER-BUG-006 | Fixed  | Auxiliary growth covered lists incompletely. Locally created list/set/dictionary mutation inside loops now contributes `O(n)` space; input ownership is kept separate.                                                                     | C-010/C-011.                                                         |
| AETHER-BUG-007 | Fixed  | Generic assignment/call regex explanations lost operator semantics. Semantic categories now explain augmented assignment, comparisons, indexing, members, and safely evaluated numeric expressions.                                        | T-001 through T-008.                                                 |
| AETHER-BUG-008 | Fixed  | Output detection could confuse related function names. Anchored language handlers distinguish Python `print`, C `printf`, Java output, JavaScript/TypeScript `console.log`, and C++ `cout`.                                                | M-001 through M-004 plus C++/TypeScript cases.                       |
| AETHER-BUG-009 | Fixed  | Model results used an unbounded map and parse identity included cursor position. Bounded entry/byte LRU caches now separate document parse identity from cursor teaching identity.                                                         | CACHE-001 through CACHE-003.                                         |
| AETHER-BUG-010 | Fixed  | The webview removed the first matching loading DOM element. Application-owned messages now carry request IDs; completion, failure, and cancellation update only their request.                                                             | Rapid-request and state-preservation tests.                          |
| AETHER-BUG-011 | Fixed  | All parser failures were presented as active typing. Delimiter/statement heuristics retain provisional feedback while stable parser-invalid content receives `invalid` state.                                                              | Progressive typing and invalid-state behavior tests/manual scenario. |
| AETHER-BUG-012 | Fixed  | Brackets conflated collection access with construction. Summary collection claims now require symbol type or an actual construction expression; parser syntax supplies structural features.                                                | `numbers[0]` semantic/summary regression.                            |
| AETHER-BUG-013 | Fixed  | Comments had no semantic category. Language-aware comment detection now explains their non-executing documentation role.                                                                                                                   | T-009.                                                               |
| AETHER-BUG-014 | Fixed  | A fixed 420px shell height plus hidden overflow clipped short groups. The shell permits zero minimum height and page/internal scrolling while retaining the existing design.                                                               | Extension Host smoke plus manual small-pane check.                   |

Primary implementation areas are `sourceAccessPolicy.ts`, `complexity.py`, `semanticTeaching.ts`,
`teachingEngine.ts`, `automaticAnalyzer.ts`, `dashboardState.ts`, and `aetherDashboard.ts`.

## Test results

- Previous score: 53/100.
- Remediated score: 86/100.
- TypeScript/JavaScript: 55 passed, 0 failed, 4 live-integration cases skipped by the normal unit command.
- Python: 69 passed, 0 failed.
- Formatting, ESLint, TypeScript typecheck, Ruff, Black, strict mypy, and production build: passed.
- Native Extension Host smoke suite: passed through installed `code.cmd`.
- Live backend 1.10.0 health and real `qwen2.5-coder:3b` structured response: passed; no fallback used.

The four skipped unit-mode live cases were covered separately against the running local backend/model.
Webview DOM assertions remain blocked by VS Code's stable Extension Test API and stay on the manual
checklist; the harness automates activation, commands, editor/cursor changes, progressive edits, and
unsupported-language survival.

## Architecture changes

- One policy object owns source-read/transmission authorization.
- Python AST and Tree-sitter ranges feed structured syntax and block containment.
- Complexity returns value, confidence, reasoning, and assumptions; `UNKNOWN` is first-class.
- Instant deterministic teaching remains separate from cancellable model review.
- Parse and model caches are independent, content/version keyed, size bounded, and LRU evicted.
- Chat history is application state; the webview renders it rather than owning it.

## Performance comparison

| Input       | Previous measured parse | Remediated complexity path |
| ----------- | ----------------------: | -------------------------: |
| 500 lines   |                 ~108 ms |                   25.05 ms |
| 1,000 lines |                 ~230 ms |                   35.75 ms |
| 5,000 lines |                 ~679 ms |                  175.57 ms |

A 5,000-line regression test enforces a generous three-second CI ceiling. Document parse keys no
longer change on cursor movement, and in-flight analysis is cancelled when typing resumes.

## Privacy verification

- Selected code: requires monitoring, `selected_code`, and a non-empty explicit selection.
- Active document: requires monitoring and `workspace_parsing`.
- Workspace parsing/indexing: requires monitoring and `workspace_parsing`; selected-code consent is
  insufficient.
- Local model: requires permitted active-document access and a loopback/local backend.
- Remote model: additionally requires non-local-only privacy mode and `cloud_processing`.
- Denied paths, secret redaction, size limits, and excluded dependency/generated directories remain in
  force.

## Complexity verification

| Case                           | Time         | Space     | Notes                                   |
| ------------------------------ | ------------ | --------- | --------------------------------------- |
| Linear loop                    | `O(n)`       | `O(1)`    | One pass.                               |
| Nested loop                    | `O(n^2)`     | `O(1)`    | Two dependent levels.                   |
| Binary search behavior         | `O(log n)`   | `O(1)`    | Remaining interval is halved.           |
| Built-in sorting               | `O(n log n)` | `O(1)`    | Comparison-sort assumption is reported. |
| Factorial-like recursion       | `O(n)`       | `O(n)`    | One decreasing branch and call stack.   |
| Naive Fibonacci-like recursion | `O(2^n)`     | `O(n)`    | Multiple branches and linear depth.     |
| Local dictionary growth        | `O(n)`       | `O(n)`    | One insertion per iteration.            |
| Unknown external call          | `UNKNOWN`    | `UNKNOWN` | Implementation is unavailable.          |

## Remaining known issues

- Non-Python tolerant complexity uses conservative structural fallback until equivalent native
  analyzers are implemented for every supported grammar.
- Stable VS Code APIs do not expose webview DOM for pixel/layout assertions; small-pane and direct
  chat-form interaction require the supplied manual check.
- The existing backend on port 8765 may still be version 1.9.0 until the user restarts it; validation
  used the updated 1.10.0 backend on isolated port 8766.

## Release recommendation

**READY FOR CLOSED ALPHA**

The privacy and false-confidence defects are covered and all automated gates pass. Cross-language
complexity depth and webview visual automation should mature before beta.
