import * as vscode from 'vscode';

export class SidebarProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'aiLearningAssistantView';
    private _view?: vscode.WebviewView;

    constructor(private readonly _extensionUri: vscode.Uri) {}

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(async (data) => {
            switch (data.type) {
                case 'askQuestion': {
                    vscode.commands.executeCommand('aiAssistant.askQuestion', data.value);
                    break;
                }
                case 'analyzeCode': {
                    vscode.commands.executeCommand('aiAssistant.analyzeComplexity');
                    break;
                }
                case 'openTutorial': {
                    vscode.commands.executeCommand('aiAssistant.openAnimatedTutorial', data.value);
                    break;
                }
            }
        });
    }

    private _getHtmlForWebview(webview: vscode.Webview): string {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AI Software Assistant</title>
    <style>
        body { font-family: system-ui, sans-serif; padding: 12px; color: var(--vscode-foreground); background: var(--vscode-sideBar-background); }
        .card { background: var(--vscode-editor-background); border: 1px solid var(--vscode-widget-border); padding: 12px; border-radius: 8px; margin-bottom: 12px; }
        .btn { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 8px 14px; border-radius: 6px; cursor: pointer; width: 100%; font-weight: 600; }
        .btn:hover { background: var(--vscode-button-hoverBackground); }
        .badge { background: rgba(56, 189, 248, 0.2); color: #38bdf8; padding: 4px 8px; border-radius: 12px; font-size: 0.8rem; display: inline-block; margin-top: 6px; }
        input { width: 100%; padding: 8px; margin: 8px 0; border-radius: 4px; border: 1px solid var(--vscode-input-border); background: var(--vscode-input-background); color: var(--vscode-input-foreground); }
    </style>
</head>
<body>
    <h3>🤖 AI Learning Co-Pilot</h3>
    <div class="card">
        <h4>⚡ Real-Time Complexity Analysis</h4>
        <p>Checks active editor code for O(N²) bottlenecks and suggests O(N) optimizations.</p>
        <button class="btn" style="margin-top: 8px;" onclick="analyzeCode()">Analyze Active Code</button>
    </div>

    <div class="card">
        <h4>🎨 Graphic Animated Tutorials</h4>
        <button class="btn" onclick="openTutorial()">Launch Two Sum Animated Tutorial</button>
    </div>

    <div class="card">
        <h4>🔍 Ask RAG Knowledge Base</h4>
        <input type="text" id="queryInput" placeholder="Ask VS Code or Algorithm question..." />
        <button class="btn" onclick="askQuestion()">Search Docs</button>
        <div id="responseArea" style="margin-top: 10px; font-size: 0.9rem;"></div>
    </div>

    <script>
        const vscode = acquireVsCodeApi();

        function analyzeCode() {
            vscode.postMessage({ type: 'analyzeCode' });
        }

        function openTutorial() {
            vscode.postMessage({ type: 'openTutorial', value: 'Two Sum Algorithm' });
        }

        function askQuestion() {
            const query = document.getElementById('queryInput').value;
            if (query) {
                vscode.postMessage({ type: 'askQuestion', value: query });
            }
        }
    </script>
</body>
</html>`;
    }
}
