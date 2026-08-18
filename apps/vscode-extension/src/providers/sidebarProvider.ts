import type { Consent, MockRecommendation, SessionResponse } from '@aether/shared-types';
import * as vscode from 'vscode';

import { Commands, type AssistanceMode, SIDEBAR_VIEW_ID } from '../constants.js';
import { createSession, recordRecommendation } from '../services/apiClient.js';
import { readSettings, toSessionRequest } from '../services/settings.js';
import { readConsent } from '../state/consentStore.js';
import { getOrCreateSessionId } from '../state/sessionStore.js';

type UiState = 'empty' | 'loading' | 'ready' | 'offline' | 'error';

interface WebviewState {
  consent: Consent;
  message?: string;
  monitoringEnabled: boolean;
  recommendations: MockRecommendation[];
  sessionId: string;
  state: UiState;
}

export class SidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = SIDEBAR_VIEW_ID;
  private view?: vscode.WebviewView;
  private recommendations: MockRecommendation[] = [];
  private active = false;

  public constructor(private readonly context: vscode.ExtensionContext) {}

  public resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri],
    };
    view.webview.html = getWebviewHtml(view.webview);
    view.webview.onDidReceiveMessage(
      async (message: unknown) => this.handleMessage(message),
      undefined,
      this.context.subscriptions,
    );
    void this.refresh();
  }

  public async revealMode(mode: AssistanceMode): Promise<void> {
    await vscode.commands.executeCommand('workbench.view.extension.aether');
    this.view?.show?.(true);
    await this.postMessage({ type: 'mode', mode });
  }

  public async refresh(): Promise<void> {
    const sessionId = getOrCreateSessionId(this.context.globalState);
    if (!this.active) {
      await this.renderState({
        consent: readConsent(this.context.globalState),
        message: 'Aether is currently off. Run Aether: Start to begin this session.',
        monitoringEnabled: false,
        recommendations: [],
        sessionId,
        state: 'empty',
      });
      return;
    }
    const settings = readSettings();
    await this.renderState({
      consent: readConsent(this.context.globalState),
      monitoringEnabled: false,
      recommendations: [],
      sessionId,
      state: 'loading',
    });

    try {
      const session = await createSession(
        settings.backendUrl,
        toSessionRequest(settings, sessionId),
      );
      await this.renderReadyState(session);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Aether could not start a session.';
      await this.renderState({
        consent: readConsent(this.context.globalState),
        message,
        monitoringEnabled: false,
        recommendations: [],
        sessionId,
        state: message.includes('reach') ? 'offline' : 'error',
      });
    }
  }

  public async setActive(active: boolean): Promise<void> {
    this.active = active;
    await this.refresh();
  }

  public async notifyConsentChanged(): Promise<void> {
    await this.postMessage({
      type: 'consent',
      consent: readConsent(this.context.globalState),
    });
  }

  private async renderReadyState(session: SessionResponse): Promise<void> {
    this.recommendations = session.recommendations;
    await this.renderState({
      consent: readConsent(this.context.globalState),
      monitoringEnabled: readSettings().monitoringEnabled,
      recommendations: session.recommendations,
      sessionId: session.session_id,
      state: session.recommendations.length > 0 ? 'ready' : 'empty',
    });
  }

  private async renderState(state: WebviewState): Promise<void> {
    await this.postMessage({ type: 'state', value: state });
  }

  private async postMessage(message: object): Promise<void> {
    await this.view?.webview.postMessage(message);
  }

  private async handleMessage(message: unknown): Promise<void> {
    if (!isWebviewMessage(message)) {
      return;
    }
    switch (message.type) {
      case 'command':
        await vscode.commands.executeCommand(message.command);
        return;
      case 'refresh':
        await this.refresh();
        return;
      case 'feedback':
        {
          const recommendation = this.recommendations.find(
            (item) => item.id === message.recommendationId,
          );
          if (recommendation) {
            await recordRecommendation(
              readSettings().backendUrl,
              getOrCreateSessionId(this.context.globalState),
              recommendation,
              message.action,
            );
          }
        }
        await vscode.window.showInformationMessage(
          `Thanks. "${message.recommendationId}" was ${message.action}.`,
        );
        return;
    }
  }
}

type WebviewMessage =
  | { type: 'command'; command: string }
  | { type: 'refresh' }
  | { type: 'feedback'; recommendationId: string; action: 'accepted' | 'dismissed' };

function isWebviewMessage(value: unknown): value is WebviewMessage {
  if (typeof value !== 'object' || value === null || !('type' in value)) {
    return false;
  }
  const message = value as Record<string, unknown>;
  if (message.type === 'refresh') {
    return true;
  }
  if (message.type === 'command') {
    return (
      typeof message.command === 'string' &&
      (Object.values(Commands) as string[]).includes(message.command)
    );
  }
  return (
    message.type === 'feedback' &&
    typeof message.recommendationId === 'string' &&
    (message.action === 'accepted' || message.action === 'dismissed')
  );
}

function getWebviewHtml(webview: vscode.Webview): string {
  const nonce = getNonce();
  const commandButtons = [
    [Commands.ask, 'Ask Aether', 'Describe what you want to learn or solve.'],
    [Commands.explainError, 'Explain error', 'Understand the current diagnostic.'],
    [Commands.recommendApproach, 'Better approach', 'Preview a safer workflow or code idea.'],
    [Commands.learnFeature, 'Learn feature', 'Start a guided VS Code lesson.'],
    [Commands.dashboard, 'Learning dashboard', 'Review progress and productivity insights.'],
    [Commands.marketplace, 'Discover extensions', 'Search the live VS Code Marketplace safely.'],
    [Commands.reviewFile, 'Review active file', 'Find readability and structural improvements.'],
  ];
  const buttons = commandButtons
    .map(
      ([command, label, description]) =>
        `<button class="action" data-command="${command}">
          <strong>${label}</strong><span>${description}</span>
        </button>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; style-src ${webview.cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
  <style nonce="${nonce}">
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 16px; color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background); font: var(--vscode-font-size)/1.5 var(--vscode-font-family);
    }
    button { font: inherit; }
    .hero { display: flex; gap: 10px; align-items: center; margin-bottom: 16px; }
    .mark {
      display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px;
      color: white; background: linear-gradient(135deg, #3b82f6, #8b5cf6); font-weight: 800;
    }
    h1 { margin: 0; font-size: 18px; }
    .subtitle, .muted { color: var(--vscode-descriptionForeground); }
    .subtitle { margin: 0; font-size: 12px; }
    .status {
      display: flex; align-items: center; gap: 8px; padding: 9px 10px; margin: 0 0 16px;
      border: 1px solid var(--vscode-widget-border); border-radius: 8px;
      background: var(--vscode-editorWidget-background);
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #f59e0b; }
    .dot.ready { background: #22c55e; } .dot.offline, .dot.error { background: #ef4444; }
    .actions { display: grid; gap: 8px; }
    .action, .secondary, .feedback {
      width: 100%; border: 1px solid var(--vscode-button-border, transparent); border-radius: 7px;
      text-align: left; cursor: pointer;
    }
    .action {
      padding: 10px 12px; color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
    }
    .action:hover { background: var(--vscode-button-hoverBackground); }
    .action span { display: block; margin-top: 2px; opacity: .82; font-size: 11px; }
    h2 { margin: 20px 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .06em; }
    .card {
      margin: 8px 0; padding: 12px; border: 1px solid var(--vscode-widget-border);
      border-radius: 8px; background: var(--vscode-editorWidget-background);
    }
    .card h3 { margin: 0 0 5px; font-size: 13px; }
    .card p { margin: 5px 0; }
    .why { padding-left: 8px; border-left: 2px solid #8b5cf6; font-size: 11px; }
    .row { display: flex; gap: 6px; margin-top: 10px; }
    .feedback, .secondary {
      padding: 6px 8px; color: var(--vscode-button-secondaryForeground);
      background: var(--vscode-button-secondaryBackground);
    }
    .feedback:hover, .secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }
    .empty { padding: 18px 8px; text-align: center; }
    .privacy { margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--vscode-widget-border); }
    .privacy strong { color: #22c55e; }
    .footer { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 10px; }
    .skeleton { height: 74px; margin: 8px 0; border-radius: 8px;
      background: linear-gradient(90deg, var(--vscode-editorWidget-background), var(--vscode-list-hoverBackground), var(--vscode-editorWidget-background));
      background-size: 200% 100%; animation: shimmer 1.4s infinite; }
    @keyframes shimmer { to { background-position: -200% 0; } }
    @media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } }
    :focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 2px; }
  </style>
</head>
<body>
  <header class="hero"><div class="mark" aria-hidden="true">A</div><div>
    <h1>Aether</h1><p class="subtitle">Learn every workflow.</p>
  </div></header>
  <div class="status" role="status"><span id="statusDot" class="dot"></span><span id="statusText">Connecting...</span></div>
  <main>
    <section aria-labelledby="actionsTitle"><h2 id="actionsTitle">Start with Aether</h2><div class="actions">${buttons}</div></section>
    <section aria-labelledby="recommendationsTitle">
      <h2 id="recommendationsTitle">Recommendations</h2><div id="content"><div class="skeleton"></div><div class="skeleton"></div></div>
    </section>
    <section class="privacy" aria-labelledby="privacyTitle">
      <h2 id="privacyTitle">Privacy</h2>
      <p id="privacyText"><strong>Monitoring off.</strong> No editor activity is being collected.</p>
      <button class="secondary" data-command="${Commands.previewContext}">Preview collected context</button>
      <div class="footer">
        <button class="secondary" data-command="${Commands.manageConsent}">Consent</button>
        <button class="secondary" data-command="${Commands.openSettings}">Settings</button>
      </div>
    </section>
  </main>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const content = document.getElementById('content');
    const statusText = document.getElementById('statusText');
    const statusDot = document.getElementById('statusDot');
    const privacyText = document.getElementById('privacyText');
    let monitoringEnabled = false;
    document.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.command) vscode.postMessage({ type: 'command', command: button.dataset.command });
      if (button.dataset.refresh) vscode.postMessage({ type: 'refresh' });
      if (button.dataset.recommendation) vscode.postMessage({
        type: 'feedback', recommendationId: button.dataset.recommendation, action: button.dataset.action
      });
    });
    window.addEventListener('message', ({ data }) => {
      if (data.type === 'state') render(data.value);
      if (data.type === 'mode') showMode(data.mode);
      if (data.type === 'consent') renderConsent(data.consent);
    });
    function render(value) {
      monitoringEnabled = value.monitoringEnabled;
      statusDot.className = 'dot ' + value.state;
      const labels = { loading: 'Connecting...', ready: 'Backend connected', empty: 'Ready', offline: 'Backend offline', error: 'Something went wrong' };
      statusText.textContent = labels[value.state];
      renderConsent(value.consent);
      if (value.state === 'loading') {
        content.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>'; return;
      }
      if (value.state === 'offline' || value.state === 'error') {
        content.innerHTML = '<div class="empty"><p>' + escapeHtml(value.message || 'Unavailable') + '</p><button class="secondary" data-refresh="true">Try again</button></div>'; return;
      }
      if (!value.recommendations.length) {
        content.innerHTML = '<div class="empty muted">No recommendations yet. Choose an action above.</div>'; return;
      }
      content.innerHTML = value.recommendations.map(card => '<article class="card"><h3>' + escapeHtml(card.title) +
        '</h3><p>' + escapeHtml(card.summary) + '</p><p class="why muted"><strong>Why:</strong> ' +
        escapeHtml(card.why) + '</p><div class="row"><button class="feedback" data-recommendation="' +
        escapeHtml(card.id) + '" data-action="accepted">Try it</button><button class="feedback" data-recommendation="' +
        escapeHtml(card.id) + '" data-action="dismissed">Dismiss</button></div></article>').join('');
    }
    function renderConsent(consent) {
      const enabled = Object.entries(consent).filter(([key, value]) => key !== 'schema_version' && value).length;
      privacyText.innerHTML = !monitoringEnabled ? '<strong>Monitoring off.</strong> No editor activity is being collected.'
        : enabled === 0 ? '<strong>Monitoring enabled, no permissions.</strong> Aether cannot collect context.'
        : '<strong>Monitoring active.</strong> ' + enabled + ' permission(s) enabled; context is collected only for explicit previews.';
    }
    function showMode(mode) {
      const labels = { ask: 'Ask Aether is ready.', explain_error: 'Error explanation preview selected.',
        recommend_approach: 'Better approach preview selected.', learn_feature: 'Tutorial preview selected.' };
      statusText.textContent = labels[mode] || 'Aether is ready.';
    }
    function escapeHtml(value) {
      const node = document.createElement('div'); node.textContent = value; return node.innerHTML;
    }
  </script>
</body>
</html>`;
}

function getNonce(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let value = '';
  for (let index = 0; index < 32; index += 1) {
    value += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return value;
}
