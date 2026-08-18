$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$extension = Join-Path $repo 'apps\vscode-extension'
$tests = Join-Path $extension 'test\e2e\suite\index.js'
$workspace = Join-Path $repo 'demo-workspace'
$userData = Join-Path $repo 'tmp\vscode-e2e-user-data'
$extensions = Join-Path $repo 'tmp\vscode-e2e-extensions'

pnpm.cmd --dir $extension run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

code.cmd --new-window --wait --disable-extensions `
  --user-data-dir=$userData `
  --extensions-dir=$extensions `
  --extensionDevelopmentPath=$extension `
  --extensionTestsPath=$tests `
  $workspace
exit $LASTEXITCODE
