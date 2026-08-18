$ErrorActionPreference = "Stop"
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$python = Join-Path $repositoryRoot ".venv\Scripts\python.exe"

if (-not (Test-Path -LiteralPath $python)) {
    throw "Aether is not installed. Run .\scripts\bootstrap.ps1 first."
}

$apiDirectory = Join-Path $repositoryRoot "services\api-backend"
$process = Start-Process -FilePath $python `
    -ArgumentList "-m uvicorn app.main:app --host 127.0.0.1 --port 8765" `
    -WorkingDirectory $apiDirectory `
    -WindowStyle Hidden `
    -PassThru

$health = $null
foreach ($attempt in 1..30) {
    if ($process.HasExited) {
        throw "Aether API exited during startup with code $($process.ExitCode)."
    }

    try {
        $health = Invoke-RestMethod -Uri "http://127.0.0.1:8765/health" -TimeoutSec 2
        break
    }
    catch {
        Start-Sleep -Seconds 1
    }
}

if ($null -eq $health) {
    Stop-Process -Id $process.Id -ErrorAction SilentlyContinue
    throw "Aether API did not become healthy within 30 seconds."
}

Write-Host "Aether API $($health.version) is ready at http://127.0.0.1:8765"
