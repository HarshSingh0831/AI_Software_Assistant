$ErrorActionPreference = "Stop"
$baseUrl = "http://127.0.0.1:8765"
$sessionId = [guid]::NewGuid().ToString()
$headers = @{
    "X-Correlation-ID" = "local-feature-check-$sessionId"
    "Idempotency-Key" = $sessionId
}

function Invoke-AetherPost {
    param([string]$Path, [hashtable]$Body)
    Invoke-RestMethod -Method Post -Uri "$baseUrl$Path" -Headers $headers `
        -ContentType "application/json" -Body ($Body | ConvertTo-Json -Depth 12)
}

function Assert-Aether {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) {
        throw $Message
    }
    Write-Host "PASS: $Message"
}

$health = Invoke-RestMethod -Uri "$baseUrl/health" -Headers $headers
Assert-Aether ($health.status -eq "ok" -and $health.version -eq "1.11.0") `
    "Backend health and version"

$session = Invoke-AetherPost "/api/v1/sessions" @{
    schema_version = "0.1.0"
    session_id = $sessionId
    client = "vscode"
    client_version = "1.11.0"
    ai_provider = "disabled"
    privacy_mode = "local-only"
}
Assert-Aether ($session.session_id -eq $sessionId) "Anonymous local session"

$context = @{
    schema_version = "0.1.0"
    request_type = "analyze_algorithm"
    language = "python"
    file_type = ".py"
    file_path = "algorithm_demo.py"
    editor_id = "live-smoke-editor"
    selection = "for value in values:`n    for other in values:`n        pass"
    diagnostics = @(@{
        schema_version = "0.1.0"
        severity = "error"
        message = "NameError: user_name is not defined"
        source = "python"
    })
    workspace_summary = @{
        schema_version = "0.1.0"
        name = "demo-workspace"
        frameworks = @()
        top_level_entries = @("error_demo.py", "algorithm_demo.py")
    }
    command_usage_counts = @{}
    privacy = @{
        schema_version = "0.1.0"
        consent = @{
            schema_version = "0.1.0"
            diagnostics = $true
            selected_code = $true
            command_usage = $false
            learning_analytics = $true
            cloud_processing = $false
        }
        monitoring_enabled = $true
        redaction_applied = $false
        content_scope = "selection_and_diagnostics"
    }
}

$validated = Invoke-AetherPost "/api/v1/context/validate" $context
Assert-Aether ($validated.accepted) "Consent-gated context validation"

$classification = Invoke-AetherPost "/api/v1/context/classify" @{
    schema_version = "0.1.0"
    context = $validated.packet
    user_question = "Optimize this nested loop"
    skill_level = "beginner"
}
Assert-Aether ($classification.intent -eq "analyze_algorithm") "Context classification"

foreach ($mode in @("error", "feature", "code", "algorithm")) {
    $assistance = Invoke-AetherPost "/api/v1/assist/$mode" @{
        schema_version = "0.1.0"
        context = $validated.packet
        question = "Explain a safe VS Code and Python workflow"
    }
    Assert-Aether ($assistance.mode -eq $mode) "$mode assistance mode"
    Assert-Aether ($assistance.requires_user_approval) "$mode approval boundary"
}

$knowledge = Invoke-AetherPost "/api/v1/knowledge/search" @{
    schema_version = "0.1.0"
    query = "How do I open and split the integrated terminal?"
    topic = "terminal"
    top_k = 5
}
Assert-Aether ($knowledge.reliable -and $knowledge.citations.Count -gt 0) `
    "Grounded RAG retrieval with citations"

foreach ($topic in @("command-palette", "debugging", "git", "terminal", "shortcuts")) {
    $tutorial = Invoke-AetherPost "/api/v1/tutorials/generate" @{
        schema_version = "0.1.0"
        topic = $topic
        skill_level = "beginner"
    }
    Assert-Aether ($tutorial.steps.Count -eq 3 -and $tutorial.quiz.options.Count -ge 2) `
        "$topic adaptive tutorial"
}

$interaction = Invoke-AetherPost "/api/v1/recommendations/interaction" @{
    schema_version = "0.1.0"
    session_id = $sessionId
    recommendation_id = "live-terminal"
    recommendation_type = "feature"
    title = "Use the integrated terminal"
    summary = "Open project tools without leaving VS Code."
    action = "accepted"
    topic = "terminal"
    estimated_actions_saved = 3
}
Assert-Aether ($interaction.status -eq "accepted") "Recommendation feedback history"

$progress = Invoke-AetherPost "/api/v1/tutorials/progress" @{
    schema_version = "0.1.0"
    session_id = $sessionId
    tutorial_id = "vscode-terminal"
    step = 3
    completed = $true
    quiz_option_id = "correct"
}
Assert-Aether ($progress.completed -and $progress.quiz_score -eq 1) `
    "Tutorial completion and quiz scoring"

$dashboard = Invoke-RestMethod -Uri "$baseUrl/api/v1/dashboard/summary?session_id=$sessionId"
Assert-Aether ($dashboard.summary.tutorials_completed -eq 1) "Dashboard tutorial metric"
Assert-Aether ($dashboard.summary.recommendations_accepted -eq 1) `
    "Dashboard recommendation metric"

$history = Invoke-RestMethod `
    -Uri "$baseUrl/api/v1/recommendations?session_id=$sessionId&status=accepted"
Assert-Aether ($history.Count -eq 1) "Recommendation history filtering"

$deleted = Invoke-RestMethod -Method Delete `
    -Uri "$baseUrl/api/v1/user/data?session_id=$sessionId"
Assert-Aether ($deleted.deleted -and $deleted.records_deleted -ge 2) `
    "Confirmed local-history deletion"

Write-Host "ALL LIVE AETHER FEATURES PASSED"
