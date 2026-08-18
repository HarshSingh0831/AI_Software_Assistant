import type { ContextPacket, RequestType } from '@aether/shared-types';
import * as vscode from 'vscode';

import { collectContext } from '../context/contextCollector.js';
import { ActivityMonitor } from '../monitoring/activityMonitor.js';
import { evaluateTransmission } from '../security/transmissionPolicy.js';
import {
  classifyContext,
  requestAssistance,
  searchKnowledge,
  validateContext,
} from '../services/apiClient.js';
import { readSettings } from '../services/settings.js';
import { readConsent } from '../state/consentStore.js';

export async function showContextPreview(
  context: vscode.ExtensionContext,
  monitor: ActivityMonitor,
  requestType: RequestType,
  userQuestion?: string,
  fullFile = false,
): Promise<void> {
  const settings = readSettings();
  const consent = readConsent(context.globalState);
  const transmission = evaluateTransmission(settings, consent);
  if (!transmission.allowed) {
    await vscode.window.showWarningMessage(
      transmission.reason ?? 'Aether blocked this context transmission.',
    );
    return;
  }
  const result = await collectContext(
    requestType,
    consent,
    settings.monitoringEnabled,
    monitor.getCommandCounts(),
    settings.maxContextCharacters,
    fullFile,
  );
  if (!result.packet) {
    const action = await vscode.window.showWarningMessage(
      result.blockedReason ?? 'Aether could not collect context.',
      'Open Privacy Settings',
    );
    if (action) {
      await vscode.commands.executeCommand('aether.manageConsent');
    }
    return;
  }
  const packet = result.packet;

  const panel = vscode.window.createWebviewPanel(
    'aether.contextPreview',
    'Aether Context Preview',
    vscode.ViewColumn.Beside,
    { enableScripts: true },
  );
  panel.webview.html = previewHtml(panel.webview, packet, result.redactionCount, result.warnings);
  panel.webview.onDidReceiveMessage(async (message: unknown) => {
    if (!isPreviewMessage(message)) {
      return;
    }
    if (message.type === 'close') {
      panel.dispose();
      return;
    }
    await panel.webview.postMessage({ type: 'status', state: 'loading', message: 'Validating…' });
    try {
      const response = await validateContext(settings.backendUrl, packet);
      const classification = await classifyContext(settings.backendUrl, {
        schema_version: '0.1.0',
        context: response.packet,
        skill_level: settings.skillLevel,
        user_question: userQuestion,
      });
      const assistance =
        requestType === 'general_question' && userQuestion
          ? await searchKnowledge(settings.backendUrl, userQuestion)
          : await requestAssistance(
              settings.backendUrl,
              {
                explain_error: 'error',
                improve_code: 'code',
                analyze_algorithm: 'algorithm',
                recommend_feature: 'feature',
                start_tutorial: 'feature',
                general_question: 'feature',
              }[requestType] as 'error' | 'feature' | 'code' | 'algorithm',
              response.packet,
              userQuestion,
            );
      const citations = assistance.citations.map((citation) => citation.title).join(', ');
      const details =
        'explanation' in assistance ? `\n\n${assistance.explanation.join('\n- ')}` : '';
      await panel.webview.postMessage({
        type: 'status',
        state: 'success',
        message: assistance.reliable
          ? `${'summary' in assistance ? assistance.summary : 'Grounded evidence found'}${details}\n\nRoute: ${classification.route}. Sources: ${citations || 'context only'}. Review and approve any action manually.`
          : (assistance.fallback_message ?? 'No reliable grounded answer was found.'),
      });
    } catch (error: unknown) {
      await panel.webview.postMessage({
        type: 'status',
        state: 'error',
        message: error instanceof Error ? error.message : 'Context validation failed.',
      });
    }
  });
}

type PreviewMessage = { type: 'validate' | 'close' };

function isPreviewMessage(value: unknown): value is PreviewMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    (value.type === 'validate' || value.type === 'close')
  );
}

function previewHtml(
  webview: vscode.Webview,
  packet: ContextPacket,
  redactionCount: number,
  warnings: string[],
): string {
  const nonce = nonceValue();
  const json = escapeHtml(JSON.stringify(packet, null, 2));
  const warningItems = warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">
  body { padding: 24px; color: var(--vscode-foreground); background: var(--vscode-editor-background); font-family: var(--vscode-font-family); }
  h1 { margin-top: 0; font-size: 22px; } .summary { padding: 12px; border-left: 3px solid #8b5cf6; background: var(--vscode-editorWidget-background); }
  pre { padding: 16px; overflow: auto; white-space: pre-wrap; border: 1px solid var(--vscode-widget-border); border-radius: 8px; background: var(--vscode-textCodeBlock-background); }
  .actions { display: flex; gap: 8px; position: sticky; bottom: 0; padding: 12px 0; background: var(--vscode-editor-background); }
  button { padding: 8px 14px; border: 0; border-radius: 5px; cursor: pointer; color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button.secondary { color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  #status.success { color: #22c55e; } #status.error { color: #ef4444; }
  :focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 2px; }
</style></head><body>
<h1>Review context before sending</h1>
<div class="summary"><strong>Nothing has been transmitted.</strong> Aether applied ${redactionCount} local redaction(s). The packet below is the exact payload proposed for backend validation.</div>
${warningItems ? `<ul>${warningItems}</ul>` : ''}
<pre aria-label="Proposed context packet">${json}</pre>
<p id="status" role="status">Waiting for your approval.</p>
<div class="actions"><button id="validate">Validate with local backend</button><button id="close" class="secondary">Cancel</button></div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  document.getElementById('validate').addEventListener('click', () => vscode.postMessage({ type: 'validate' }));
  document.getElementById('close').addEventListener('click', () => vscode.postMessage({ type: 'close' }));
  window.addEventListener('message', ({ data }) => {
    if (data.type !== 'status') return;
    const status = document.getElementById('status'); status.textContent = data.message; status.className = data.state;
    document.getElementById('validate').disabled = data.state === 'loading' || data.state === 'success';
  });
</script></body></html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function nonceValue(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from({ length: 32 }, () =>
    alphabet.charAt(Math.floor(Math.random() * alphabet.length)),
  ).join('');
}
