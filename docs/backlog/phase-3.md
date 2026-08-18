# Phase 3 backlog

## Completed

- [x] Require the monitoring master switch and granular consent.
- [x] Collect active language, file type, workspace-relative path, cursor, and
      anonymous editor identifier.
- [x] Collect selected code or a bounded nearby code window only with consent.
- [x] Collect bounded diagnostics only with consent.
- [x] Summarize workspace name, top-level entries, and framework hints without
      scanning file contents.
- [x] Count only Aether commands and only with command-usage consent.
- [x] Deny secret files, key material, dependency folders, VCS data, and
      generated outputs.
- [x] Redact tokens, passwords, keys, authorization headers, and connection
      strings before preview.
- [x] Throttle approved local editor-change signals.
- [x] Show the exact context packet before transmission.
- [x] Require a second user action before backend validation.
- [x] Block remote transmission in local-only mode and require cloud consent
      otherwise.
- [x] Add defense-in-depth backend consent, path, bounds, and redaction checks.
- [x] Add unit, API, privacy, and live integration tests.

## Deferred to Phase 4

- [ ] Classify request intent and project type.
- [ ] Group and deduplicate diagnostics.
- [ ] Calculate dynamic context budgets.
- [ ] Route requests by confidence and ask focused clarifying questions.
