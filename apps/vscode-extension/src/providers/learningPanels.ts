import * as vscode from 'vscode';

import {
  clearUserData,
  generateTutorial,
  getDashboard,
  saveTutorialProgress,
} from '../services/apiClient.js';
import { readSettings } from '../services/settings.js';
import { getOrCreateSessionId } from '../state/sessionStore.js';

export async function showTutorial(context: vscode.ExtensionContext): Promise<void> {
  const choice = await vscode.window.showQuickPick(
    [
      ['command-palette', 'Command Palette'],
      ['debugging', 'Debugging'],
      ['git', 'Source Control'],
      ['terminal', 'Integrated Terminal'],
      ['shortcuts', 'Keyboard Shortcuts'],
      ['__custom__', 'Any VS Code topic...'],
    ].map(([topic, label]) => ({ label, topic })),
    { title: 'Start an adaptive Aether tutorial' },
  );
  if (!choice) return;
  const topic =
    choice.topic === '__custom__'
      ? await vscode.window.showInputBox({
          title: 'Create a tutorial from official VS Code documentation',
          prompt: 'Enter any VS Code feature, setting, installation, command, or workflow',
          placeHolder: 'Profiles, Settings Sync, Remote SSH, tasks.json...',
        })
      : choice.topic;
  if (!topic) return;
  const settings = readSettings();
  const tutorial = await generateTutorial(settings.backendUrl, topic, settings.skillLevel);
  const panel = vscode.window.createWebviewPanel(
    'aether.tutorial',
    tutorial.title,
    vscode.ViewColumn.Beside,
    { enableScripts: true },
  );
  panel.webview.html = tutorialHtml(panel.webview, tutorial);
  panel.webview.onDidReceiveMessage(async (message: { type: string; option?: string }) => {
    if (message.type !== 'complete') return;
    const progress = await saveTutorialProgress(
      settings.backendUrl,
      getOrCreateSessionId(context.globalState),
      tutorial.id,
      tutorial.steps.length,
      true,
      message.option,
    );
    await panel.webview.postMessage({
      type: 'saved',
      message:
        progress.quiz_score === 1
          ? `Correct. ${tutorial.quiz.explanation}`
          : `Not quite. ${tutorial.quiz.explanation}`,
    });
  });
}

export async function showDashboard(context: vscode.ExtensionContext): Promise<void> {
  const settings = readSettings();
  const dashboard = await getDashboard(
    settings.backendUrl,
    getOrCreateSessionId(context.globalState),
  );
  const panel = vscode.window.createWebviewPanel(
    'aether.dashboard',
    'Aether Learning Dashboard',
    vscode.ViewColumn.Beside,
    { enableScripts: true },
  );
  const summary = dashboard.summary;
  const nonce = nonceValue();
  panel.webview.html = `<!doctype html><html><head>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}';">
  </head><body>
  <h1>Aether learning dashboard</h1><p>${escapeHtml(summary.weekly_summary)}</p>
  <ul><li>Tutorials completed: ${summary.tutorials_completed}</li>
  <li>Average quiz score: ${Math.round(summary.average_quiz_score * 100)}%</li>
  <li>Recommendations accepted: ${summary.recommendations_accepted}</li>
  <li>Estimated actions saved: ${summary.estimated_actions_saved}</li></ul>
  <h2>Strong areas</h2><p>${escapeHtml(summary.strong_areas.join(', ') || 'Not enough evidence yet')}</p>
  <h2>Weak areas</h2><p>${escapeHtml(summary.weak_areas.join(', ') || 'Not enough evidence yet')}</p>
  <details><summary>How metrics are calculated</summary><pre>${escapeHtml(JSON.stringify(summary.metric_explanations, null, 2))}</pre></details>
  <button id="clear">Clear local history</button>
  <script nonce="${nonce}">const vscode=acquireVsCodeApi();document.getElementById('clear').onclick=()=>vscode.postMessage({type:'clear'});</script>
  </body></html>`;
  panel.webview.onDidReceiveMessage(async (message: { type?: string }) => {
    if (message.type !== 'clear') return;
    const confirm = await vscode.window.showWarningMessage(
      'Clear all local Aether learning history for this session?',
      { modal: true },
      'Clear History',
    );
    if (confirm !== 'Clear History') return;
    await clearUserData(settings.backendUrl, getOrCreateSessionId(context.globalState));
    panel.dispose();
    await vscode.window.showInformationMessage('Aether local learning history was cleared.');
  });
}

function tutorialHtml(
  webview: vscode.Webview,
  tutorial: Awaited<ReturnType<typeof generateTutorial>>,
): string {
  const nonce = nonceValue();
  const steps = tutorial.steps
    .map(
      (step) => `<li><h2>${escapeHtml(step.title)}</h2>
    <p>${escapeHtml(step.instruction)}</p><strong>Try it:</strong> ${escapeHtml(step.try_it_action)}
    <p>Expected: ${escapeHtml(step.expected_result)}</p></li>`,
    )
    .join('');
  const options = tutorial.quiz.options
    .map(
      (option) =>
        `<label><input type="radio" name="quiz" value="${escapeHtml(option.id)}"> ${escapeHtml(option.label)}</label><br>`,
    )
    .join('');
  const sources = tutorial.sources
    .map((source) => `<li><a href="${escapeHtml(source.url)}">${escapeHtml(source.title)}</a></li>`)
    .join('');
  return `<!doctype html><html><head>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${webview.cspSource};">
  </head><body><h1>${escapeHtml(tutorial.title)}</h1>
  <p>${escapeHtml(tutorial.learning_objective)}</p><p>${escapeHtml(tutorial.why_it_matters)}</p>
  <ol>${steps}</ol><h2>Mini quiz</h2><p>${escapeHtml(tutorial.quiz.question)}</p>${options}
  ${sources ? `<h2>Official sources</h2><ul>${sources}</ul>` : ''}
  <button id="complete">Complete tutorial</button><p id="status"></p>
  <script nonce="${nonce}">const vscode=acquireVsCodeApi();document.getElementById('complete').onclick=()=>{const answer=document.querySelector('input:checked');if(answer)vscode.postMessage({type:'complete',option:answer.value})};window.onmessage=({data})=>document.getElementById('status').textContent=data.message;</script>
  </body></html>`;
}

function nonceValue(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from({ length: 32 }, () =>
    alphabet.charAt(Math.floor(Math.random() * alphabet.length)),
  ).join('');
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
