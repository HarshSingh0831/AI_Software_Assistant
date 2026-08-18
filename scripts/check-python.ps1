$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root ".venv\Scripts\python.exe"

if (-not (Test-Path -LiteralPath $python)) {
    throw "Missing .venv. Run ./scripts/bootstrap.ps1 first."
}

Push-Location $root
try {
    & $python -m black --check services tests
    & $python -m ruff check services tests
    & $python -m mypy services/api-backend/app services/knowledge-worker/aether_knowledge
    & $python -m pytest
}
finally {
    Pop-Location
}
