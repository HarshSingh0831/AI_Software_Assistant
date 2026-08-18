$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root ".venv\Scripts\python.exe"

if (-not (Test-Path -LiteralPath $python)) {
    throw "Missing .venv. Run ./scripts/bootstrap.ps1 first."
}

Push-Location (Join-Path $root "services\api-backend")
try {
    & $python -m uvicorn app.main:app --host 127.0.0.1 --port 8765 --reload
}
finally {
    Pop-Location
}
