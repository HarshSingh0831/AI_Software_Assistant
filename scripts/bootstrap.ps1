$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$venvPython = Join-Path $root ".venv\Scripts\python.exe"

if (-not (Test-Path -LiteralPath $venvPython)) {
    python -m venv (Join-Path $root ".venv")
}

& $venvPython -m pip install --upgrade pip
& $venvPython -m pip install -e "$root\services\api-backend[dev]"
& $venvPython -m pip install -e "$root\services\knowledge-worker"
Push-Location $root
try {
    pnpm install --no-frozen-lockfile
}
finally {
    Pop-Location
}

Write-Host "Aether development environment is ready."
