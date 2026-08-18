# Program understanding manual checklist

1. Start Aether and Ollama, install Aether 1.7.0, and reload VS Code.
2. Run **Aether: Privacy and Consent**, enable **Workspace parsing**, then enable monitoring.
3. Open a Python file and enter `user_age = 10`.
4. In **Aether Detection**, verify assignment syntax, variable classification, value `10`, type `int`, a `static-*` evidence ID, Python AST provenance, confidence, and O(1) time/space.
5. Add `value = input()` and verify its value/type are unknown rather than guessed.
6. Type incomplete code and verify the panel remains responsive and marks it incomplete.
7. Add nested loops and verify O(n²) time is displayed.
8. Open a file with VS Code diagnostics and verify Aether cites their producer and evidence ID in both the panel and editor information diagnostics.
9. Add `.aether/project.yml` using the documented schema; verify a matching symbol shows its business meaning.
10. Confirm `.env`, credentials, dependencies, generated output, caches, virtual environments and VCS data are excluded.
11. Confirm runtime inspection, tracing, tests and external docs remain off until separately permitted; Aether must request approval before execution.
12. Pause typing for model review, then resume and confirm the outstanding request is cancelled; verify the displayed model producer.

## Aether 1.8 feature checklist

1. Run **Aether: Privacy and Consent** and enable only the capability being tested.
2. Open Python, JavaScript, TypeScript, Java, C, C++, C#, Go, Rust and SQL examples; confirm Aether Detection names a Tree-sitter parser. Python must name both AST and Tree-sitter.
3. Create `age.py` with `user_age = 10` and `consumer.py` importing and reading it. Save both and verify the persistent graph resolves the reference to `age.py:1:user_age`.
4. Close and reopen VS Code; verify the graph remains. Rename, edit and delete a test file and verify its old graph/evidence disappears.
5. Add `.aether/project.yml` with a `user_age` meaning/type/allowed values/rule; verify the symbol shows the meaning and schema evidence.
6. Start a debugger yourself. With Runtime inspection consent enabled, pause and expand variables; verify redacted stack/value evidence appears. End debugging and verify it is removed. Repeat with Tracing consent to see timing.
7. Run **Aether: Run Relevant Tests**. Confirm the detected adapter and exact command are shown. Cancel once, deny once, then approve; verify test evidence appears.
8. Produce a Pyright/Ruff/mypy/TypeScript/ESLint/Java/Clang/Roslyn/rustc/Clippy/Go diagnostic using an installed language tool. Verify tool, rule, severity, location and authority appear.
9. Run **Aether: Retrieve Official Documentation** with External documentation consent off (must deny), then on. Verify title, official URL, version, passage, retrieval date, hash and mismatch warning in Detection.
10. Add OpenAPI, GraphQL, JSON Schema, SQL migration and ORM examples; verify routes, fields, entities, constraints and foreign keys enter the graph.
11. Search the model result for each finding's evidence IDs and producer. Unsupported claims must say assumption; invented IDs must never display.
12. Confirm Aether never edits source automatically and every debugging, command or test action remains user initiated/approved.
