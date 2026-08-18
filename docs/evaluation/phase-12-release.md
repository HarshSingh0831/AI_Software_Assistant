# Phase 12 release evidence

## Artifacts

- `output/aether-vscode-1.0.0.vsix`
  - Size: 40,795 bytes
  - SHA-256: `26692907969A41FC8D1D85A7EAB2F9E8392D5637EEEE00F8D60116C51949A553`
- `output/aether_api-1.0.0-py3-none-any.whl`
  - Size: 27,678 bytes
  - SHA-256: `94017534FED02F68B5A7FDFFB98A965CDE8744309FA49E4FBBD39062C442CF55`

The official VS Code packager inspected the VSIX and confirmed its manifest,
license, README, changelog, compiled extension bundle, source map, and icon.

## Release materials

- Production-like environment template
- Reproducible bootstrap and local launcher
- User, developer, API, and troubleshooting guides
- Release notes and known limitations
- Deterministic demo workspace
- Ten-step mentor demonstration script
- Performance, security, RAG, and phase acceptance reports

## Source tag

The working tree has no initial Git commit and all project files are currently
untracked. A `v1.0.0-mvp` tag cannot identify a valid release commit until the
repository owner creates or approves the initial source commit. The packaged
artifacts themselves are versioned and checksummed above.
