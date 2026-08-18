# Aether 1.6.0 Ollama model benchmark

Date: 2026-08-03

Hardware path: local Ollama 0.32.5 using the GPU reported by `ollama ps`.
Both models were called locally with the same short prompt for latency measurements.

## Runtime baseline

| Model              | Cold response | Warm response | Ollama loaded size | Process working set |
| ------------------ | ------------: | ------------: | -----------------: | ------------------: |
| `qwen2.5:1.5b`     |       12.12 s |        2.07 s |             1.2 GB |        53.5-58.6 MB |
| `qwen2.5-coder:3b` |       17.77 s |        6.38 s |             2.2 GB |        55.6-60.0 MB |

The process working-set measurement excludes most GPU allocation, so Ollama's loaded-size
figure is the useful model-memory comparison.

## Review matrix

Twenty-two structured Aether requests compared both models across `a = 10`, nested loops,
syntax errors, debugging, readability, Python, JavaScript, TypeScript, Java, C++, and SQL.

The coder model directly produced correct structured results for constant assignment,
nested-loop complexity, debugging, Python, and JavaScript. Examples included `O(1)` for
assignment, `O(n)` for linear search/sum, and `O(n^2)` for the nested traversal. The 1.5B
general model directly completed fewer cases and was less consistent across programming
languages. Both models sometimes omitted strict JSON fields; Aether 1.6.0 therefore
normalizes minor schema omissions and retains the explicit 1.5B/static fallback chain.

## Decision

Use `qwen2.5-coder:3b` as the primary model because its coding intent and multi-language
complexity responses were stronger. Keep `qwen2.5:1.5b` as the lower-memory timeout or
schema-failure fallback. Keep instant deterministic detection separate from model latency.
