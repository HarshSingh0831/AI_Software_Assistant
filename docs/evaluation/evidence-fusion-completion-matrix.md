# Evidence-Fusion and Program-Understanding completion matrix

Updated: 2026-08-03. A status is **implemented** only when executable code and automated tests exist.

| Requirement                                                            | Status              | Current evidence / gap                                                                                  |
| ---------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------- |
| Python AST parsing and incomplete fallback                             | Implemented, tested | `services/api-backend/app/services/understanding.py`; assignment/incomplete tests                       |
| Native Tree-sitter grammars (10 languages)                             | Implemented, tested | Pinned native grammar wheels; Python AST + Tree-sitter; incomplete trees retained                       |
| File symbols, known values, unknown runtime values, assignment history | Implemented, tested | Program-understanding response and multilingual tests                                                   |
| Workspace symbol table                                                 | Implemented, tested | SQLite file/symbol tables and workspace query                                                           |
| Persistent incremental cross-file SQLite graph                         | Implemented, tested | Hash-skipped transactional index and resolved references                                                |
| Rename/change/delete invalidation                                      | Implemented, tested | All graph tables update/invalidate transactionally                                                      |
| Unified evidence record and authority ranking                          | Implemented, tested | Ranking, dedup, conflicts, expiry and validity filtering                                                |
| Fact/inference/assumption separation                                   | Partial             | Recommendations have an assumption flag; evidence lacks an explicit epistemic class                     |
| Strict model output and evidence citation validation                   | Implemented, tested | Structured claims; invented IDs rejected; unsupported claims demoted                                    |
| Debugger runtime inspection                                            | Implemented         | Passive Debug Adapter tracker, redaction and session invalidation                                       |
| Runtime tracing                                                        | Implemented         | Opt-in stack/variable/exception and elapsed-time evidence                                               |
| Approved test execution adapters                                       | Implemented         | Six families, exact-command modal approval, timeout/cancellation, structured evidence                   |
| Compiler/linter adapters                                               | Implemented         | Installed VS Code language tools feed source/rule/severity/location diagnostics at authority 95         |
| Project documentation indexing                                         | Partial             | Comments and existing FAISS knowledge base are indexed separately                                       |
| Official documentation retrieval                                       | Implemented, tested | Consent-gated fixed allowlist, exact metadata/hash and version mismatch                                 |
| `.aether/project.yml` and schema                                       | Implemented, tested | YAML validation, persistent context and symbol enrichment                                               |
| OpenAPI/GraphQL/JSON Schema/SQL/ORM/database metadata                  | Implemented, tested | Schema graph adapters; metadata approval; record fields discarded                                       |
| Static/model routing, cancellation, cache, duplicate prevention        | Implemented, tested | Delayed automatic analyzer and Ollama service                                                           |
| Model/tool provenance                                                  | Partial             | Response-level provenance exists; every finding lacks producer/citations                                |
| Detection/editor diagnostics                                           | Implemented         | Dedicated graph/runtime/test/docs/schema/evidence/provenance sections                                   |
| Granular permissions and secret exclusions                             | Implemented, tested | Consent store, denied paths and redaction                                                               |
| Bounded incremental performance                                        | Partial             | File/count/size/cache limits exist; backend workspace concurrency/indexing missing                      |
| Repository-wide mypy                                                   | Implemented, tested | `mypy services/api-backend/app`: 55 modules, zero issues                                                |
| Comprehensive subsystem/evaluation coverage                            | Partial             | Core/multilingual tests exist; required subsystem/failure/performance tests missing                     |
| Final 1.7.0 live `user_age = 10` core example                          | Implemented, tested | AST/value/type/business meaning/evidence/O(1) verified; cross-file/runtime/docs/schema portions missing |

## Ordered implementation phases

1. Native parsers and normalized syntax facts.
2. Persistent SQLite workspace index, symbol table and cross-file graph.
3. Evidence lifecycle and strict cited model reasoning.
4. Debugger/tracing, approved tests and installed compiler/linter adapters.
5. Documentation, business configuration and external schema adapters.
6. Complete VS Code presentation and commands.
7. Type-safety, evaluation, performance and failure hardening.
8. Release packaging and complete end-to-end verification.
