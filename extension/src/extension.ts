import * as vscode from 'vscode';
import { SidebarProvider } from './sidebarProvider';

export function activate(context: vscode.ExtensionContext) {
    console.log('[AI Software Assistant] Extension is now active!');

    const sidebarProvider = new SidebarProvider(context.extensionUri);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            SidebarProvider.viewType,
            sidebarProvider
        )
    );

    // Command 1: Analyze Code Complexity
    const analyzeCmd = vscode.commands.registerCommand('aiAssistant.analyzeComplexity', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage('No active editor found to analyze.');
            return;
        }

        const code = editor.document.getText();
        const language = editor.document.languageId;

        try {
            vscode.window.showInformationMessage('Analyzing code time & space complexity...');
            
            // Connect to FastAPI Backend
            const response = await fetch('http://127.0.0.1:8000/analyze-complexity', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, language })
            });
            const data: any = await response.json();

            if (data.optimization_needed) {
                const choice = await vscode.window.showInformationMessage(
                    `⚠️ Complexity Bottleneck Detected: ${data.detected_complexity} -> ${data.suggested_complexity}. ${data.explanation}`,
                    'View Optimized Code',
                    'Dismiss'
                );

                if (choice === 'View Optimized Code') {
                    const doc = await vscode.workspace.openTextDocument({
                        content: data.optimized_code,
                        language: 'python'
                    });
                    await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.Beside });
                }
            } else {
                vscode.window.showInformationMessage(`✅ Code complexity is optimal (${data.detected_complexity}).`);
            }
        } catch (err) {
            vscode.window.showErrorMessage(`Failed to connect to AI Assistant backend API: ${err}`);
        }
    });

    // Command 2: Open Animated Graphic Tutorial
    const tutorialCmd = vscode.commands.registerCommand('aiAssistant.openAnimatedTutorial', async (topic: string = 'Two Sum') => {
        const panel = vscode.window.createWebviewPanel(
            'animatedTutorial',
            `🎨 Animated Tutorial: ${topic}`,
            vscode.ViewColumn.One,
            { enableScripts: true }
        );

        try {
            const res = await fetch('http://127.0.0.1:8000/tutorial-view');
            const html = await res.text();
            panel.webview.html = html;
        } catch (err) {
            panel.webview.html = `<h1>Error connecting to AI Backend server</h1><p>${err}</p>`;
        }
    });

    // Command 3: Ask RAG Question
    const askCmd = vscode.commands.registerCommand('aiAssistant.askQuestion', async (queryInput?: string) => {
        const query = queryInput || await vscode.window.showInputBox({ prompt: 'Ask VS Code AI Assistant...' });
        if (!query) return;

        try {
            const response = await fetch('http://127.0.0.1:8000/ask', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query })
            });
            const data: any = await response.json();
            vscode.window.showInformationMessage(`🤖 AI Answer: ${data.answer.slice(0, 200)}...`);
        } catch (err) {
            vscode.window.showErrorMessage(`Failed to fetch answer: ${err}`);
        }
    });

    context.subscriptions.push(analyzeCmd, tutorialCmd, askCmd);
}

export function deactivate() {}
