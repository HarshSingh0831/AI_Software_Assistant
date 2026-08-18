# Phase 5 corpus quality review

Review date: 2026-07-30  
Corpus version: 0.1.0  
Source policy: official `code.visualstudio.com` HTTPS pages only

## Result

- Registered sources: 10
- Accepted sources: 10
- Rejected sources: 0
- Stored chunks: 219
- Covered topics: 10
- Required metadata fields present: title, URL, topic, product version, source
  quality, retrieval timestamp, content hash, and license status

## Manual sample

One or more chunks were inspected from every topic. Headings remained attached
to their content, chunks were within the configured size, navigation and page
feedback boilerplate were absent, and URLs resolved to the expected official
pages.

| Topic         | Chunks | Example heading                           |
| ------------- | -----: | ----------------------------------------- |
| Editing       |     40 | Basic editing                             |
| Navigation    |     25 | Code Navigation                           |
| Debugging     |     19 | Debug code with Visual Studio Code        |
| Git           |     13 | Source Control in VS Code                 |
| Terminal      |      9 | Getting started with the terminal         |
| Settings      |     28 | User and workspace settings               |
| Shortcuts     |     28 | Keyboard shortcuts for Visual Studio Code |
| Extensions    |     36 | Extension Marketplace                     |
| Extension API |      5 | Extension API                             |
| Release notes |     16 | Visual Studio Code 1.127                  |

The corpus is ready for Phase 6 embeddings and retrieval evaluation. Community
sources were intentionally excluded.
