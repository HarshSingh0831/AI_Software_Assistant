import * as vscode from 'vscode';

import { searchMarketplace } from '../services/apiClient.js';
import { readSettings } from '../services/settings.js';

export async function showMarketplace(): Promise<void> {
  const query = await vscode.window.showInputBox({
    title: 'Discover VS Code extensions',
    prompt: 'Search the complete live Marketplace, or leave blank to browse popular extensions',
    placeHolder: 'Python, formatter, Docker, Git...',
  });
  if (query === undefined) return;
  const language = vscode.window.activeTextEditor?.document.languageId;
  const projectType = vscode.workspace.workspaceFolders?.map((folder) => folder.name).join(' ');
  let response = await searchMarketplace(
    readSettings().backendUrl,
    query,
    language,
    projectType,
    vscode.version,
  );
  const panel = vscode.window.createWebviewPanel(
    'aether.marketplace',
    `Extension discovery${query ? `: ${query}` : ''}`,
    vscode.ViewColumn.Beside,
    { enableScripts: true },
  );
  panel.webview.html = marketplaceHtml(panel.webview, response);
  panel.webview.onDidReceiveMessage(async (message: unknown) => {
    if (!isMessage(message)) return;
    if (message.type === 'next') {
      response = await searchMarketplace(
        readSettings().backendUrl,
        query,
        language,
        projectType,
        vscode.version,
        response.page + 1,
      );
      panel.webview.html = marketplaceHtml(panel.webview, response);
      return;
    }
    const extension = response.results.find((item) => item.extension_id === message.id);
    if (!extension) return;
    if (message.type === 'details') {
      await vscode.env.openExternal(vscode.Uri.parse(extension.marketplace_url));
      return;
    }
    const approval = await vscode.window.showWarningMessage(
      `Install ${extension.display_name} by ${extension.publisher_display_name}? Review the publisher, warnings, and Marketplace page first.`,
      { modal: true },
      'Install',
    );
    if (approval === 'Install') {
      await vscode.commands.executeCommand(
        'workbench.extensions.installExtension',
        extension.extension_id,
      );
    }
  });
}

function marketplaceHtml(
  webview: vscode.Webview,
  response: Awaited<ReturnType<typeof searchMarketplace>>,
): string {
  const nonce = nonceValue();
  const cards = response.results
    .map((item) => {
      const rating =
        item.average_rating === undefined
          ? 'No rating'
          : `${item.average_rating.toFixed(1)} / 5 (${item.rating_count})`;
      const compatibility =
        item.compatible === true
          ? 'Compatible'
          : item.compatible === false
            ? 'May be incompatible'
            : 'Compatibility unknown';
      return `<article><h2>${escapeHtml(item.display_name)}</h2>
      <p><strong>${escapeHtml(item.publisher_display_name)}</strong> - ${item.trust.publisher_verified ? 'Verified publisher' : 'Unverified publisher'}</p>
      <p>${escapeHtml(item.description)}</p>
      <p>${rating} - ${item.installs.toLocaleString()} installs - ${item.downloads.toLocaleString()} downloads - ${escapeHtml(item.pricing)}</p>
      <p>Version ${escapeHtml(item.version)} - Updated ${escapeHtml(item.last_updated.slice(0, 10))} - ${compatibility}</p>
      ${item.recommendation_reasons.map((reason) => `<p class="reason">${escapeHtml(reason)}</p>`).join('')}
      <details><summary>Security and permission review</summary><ul>${item.trust.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul></details>
      <button data-type="details" data-id="${escapeHtml(item.extension_id)}">Features, docs, and changelog</button>
      <button data-type="install" data-id="${escapeHtml(item.extension_id)}">Review and install</button></article>`;
    })
    .join('');
  const next =
    response.page * response.page_size < response.total_count
      ? '<button data-type="next">Next page</button>'
      : '';
  return `<!doctype html><html><head><meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
  <style nonce="${nonce}">body{padding:24px;font-family:var(--vscode-font-family);color:var(--vscode-foreground)}article{padding:16px;margin:12px 0;border:1px solid var(--vscode-widget-border);border-radius:8px}button{margin:8px 8px 0 0;padding:7px}.notice,.reason{color:var(--vscode-descriptionForeground)}</style></head>
  <body><h1>Live VS Code Marketplace</h1><p>Page ${response.page} - ${response.total_count.toLocaleString()} matching extensions</p><p class="notice">${escapeHtml(response.notice)}</p>${cards || '<p>No matching extensions found.</p>'}${next}
  <script nonce="${nonce}">const vscode=acquireVsCodeApi();document.addEventListener('click',e=>{const b=e.target.closest('button');if(b)vscode.postMessage({type:b.dataset.type,id:b.dataset.id})});</script></body></html>`;
}

function isMessage(value: unknown): value is { type: 'details' | 'install' | 'next'; id?: string } {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    item.type === 'next' ||
    ((item.type === 'details' || item.type === 'install') && typeof item.id === 'string')
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function nonceValue(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from({ length: 32 }, () =>
    alphabet.charAt(Math.floor(Math.random() * alphabet.length)),
  ).join('');
}
