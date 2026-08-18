param(
    [switch]$Workspace,
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$PnpmArguments
)

$ErrorActionPreference = "Stop"

$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCommand) {
    $bundledNodeDirectory = Join-Path $env:USERPROFILE `
        ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin"
    $bundledNode = Join-Path $bundledNodeDirectory "node.exe"
    if (Test-Path -LiteralPath $bundledNode) {
        $env:PATH = "$bundledNodeDirectory;$env:PATH"
    }
    else {
        throw "Node.js 20+ was not found. Install Node.js from https://nodejs.org and restart VS Code."
    }
}

$pnpmCommand = Get-Command pnpm -ErrorAction SilentlyContinue
if (-not $pnpmCommand) {
    $bundledPnpmDirectory = Join-Path $env:USERPROFILE `
        ".cache\codex-runtimes\codex-primary-runtime\dependencies\bin\fallback"
    $bundledPnpm = Join-Path $bundledPnpmDirectory "pnpm.cmd"
    if (Test-Path -LiteralPath $bundledPnpm) {
        $env:PATH = "$bundledPnpmDirectory;$env:PATH"
    }
    else {
        throw "pnpm 11.9+ was not found. Install it with corepack and restart VS Code."
    }
}

if ($Workspace) {
    & pnpm -w @PnpmArguments
}
else {
    & pnpm @PnpmArguments
}
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}
