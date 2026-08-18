# Evidence fusion and program understanding

Aether 1.7 adds a deterministic, local-first program-understanding pipeline. The active document flows through `collect → normalize → redact → rank → merge → retrieve → reason → validate → display`. Static parser evidence is immediate; Ollama analysis remains delayed until typing pauses and is cancelled when editing resumes.

Evidence has a stable ID, source, category, location, claim, value/type, confidence, timestamp, sensitivity and authority. Authority order is parser/compiler and diagnostics, runtime, tests, project schema/docs, official docs, heuristics, then model inference. Recommendations cite evidence IDs. Unsupported or incomplete-code conclusions are marked as assumptions.

Python uses the standard AST and falls back to a tolerant parser for incomplete input. JavaScript, TypeScript, Java, C/C++, C#, Go, Rust and SQL use the tolerant Tree-sitter-compatible syntax layer. The adapter boundary allows native Tree-sitter grammars to replace it without changing contracts. Indexing is content-hash cached and keyed by document version.

Runtime inspection, tracing, tests and external documentation are permission-separated. Aether accepts redacted evidence from explicitly initiated debug/test sessions but never starts them automatically. Workspace collection retains denied-path, file-count and file-size limits.

## Business context

Optional `.aether/project.yml`:

```yaml
version: 1
domain_terms:
  user_age: Age supplied by the registered user
architectural_constraints:
  - UI code must call services, not repositories directly
validation_rules:
  - user_age must be between 0 and 130
```

The complete schema is `shared/schemas/aether-project.schema.json`.
