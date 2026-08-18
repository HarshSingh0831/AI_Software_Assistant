import { createHash } from 'node:crypto';
import * as vscode from 'vscode';

import { AetherDashboard } from '../providers/aetherDashboard.js';
import { isDeniedPath, redactAndBound } from '../security/privacyFilter.js';
import { SourceAccessPolicy } from '../security/sourceAccessPolicy.js';
import { readSettings } from '../services/settings.js';
import {
  deleteWorkspaceFile,
  getWorkspaceGraph,
  indexWorkspaceFile,
} from '../services/apiClient.js';
import { readConsent } from '../state/consentStore.js';

const SOURCE = 'Aether';
const INCLUDE =
  '**/*.{py,js,jsx,ts,tsx,java,c,cc,cpp,h,hpp,cs,go,rs,php,rb,swift,kt,kts,scala,vue,svelte,html,css,scss,json,yaml,yml,sql,graphql,gql,md,rst,txt,sh,ps1}';
const EXCLUDE =
  '**/{node_modules,.git,.venv,venv,dist,build,out,coverage,.next,.nuxt,target,vendor,__pycache__,generated,.cache}/**';
const MAX_FILE_BYTES = 250_000;
const MAX_FILES = 2_000;

interface Finding {
  line: number;
  start: number;
  length: number;
  message: string;
}

export class WorkspaceReviewer implements vscode.Disposable {
  private readonly diagnostics = vscode.languages.createDiagnosticCollection(SOURCE);
  private readonly disposables: vscode.Disposable[] = [this.diagnostics];
  private readonly fileFindings = new Map<string, number>();
  private scanTimer?: NodeJS.Timeout;
  private activeRequest?: AbortController;
  private disposed = false;

  public constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly panel: AetherDashboard,
  ) {
    const watcher = vscode.workspace.createFileSystemWatcher(INCLUDE);
    this.disposables.push(
      watcher,
      watcher.onDidCreate((uri) => void this.reviewFile(uri)),
      watcher.onDidChange((uri) => void this.reviewFile(uri)),
      watcher.onDidDelete((uri) => {
        this.diagnostics.delete(uri);
        this.fileFindings.delete(uri.toString());
        const folder = vscode.workspace.getWorkspaceFolder(uri);
        if (folder)
          void deleteWorkspaceFile(
            readSettings().backendUrl,
            workspaceId(folder),
            vscode.workspace.asRelativePath(uri, false),
          );
        void this.publishSummary();
      }),
      vscode.workspace.onDidSaveTextDocument((document) => void this.reviewFile(document.uri)),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration('aether')) this.scheduleWorkspaceScan();
      }),
    );
    this.scheduleWorkspaceScan();
  }

  public dispose(): void {
    this.disposed = true;
    this.activeRequest?.abort();
    if (this.scanTimer) clearTimeout(this.scanTimer);
    for (const disposable of this.disposables) disposable.dispose();
  }

  private scheduleWorkspaceScan(): void {
    if (this.scanTimer) clearTimeout(this.scanTimer);
    this.scanTimer = setTimeout(() => void this.scanWorkspace(), 750);
  }

  private permitted(): boolean {
    const settings = readSettings();
    const consent = readConsent(this.context.globalState);
    return new SourceAccessPolicy(consent, settings).canReadWorkspace();
  }

  private async scanWorkspace(): Promise<void> {
    if (this.disposed) return;
    this.activeRequest?.abort();
    const controller = new AbortController();
    this.activeRequest = controller;
    if (!this.permitted()) {
      this.diagnostics.clear();
      this.fileFindings.clear();
      await this.panel.updateWorkspace({
        eligibleFiles: 0,
        filesReviewed: 0,
        findings: 0,
        intents: [],
        skippedFiles: 0,
        status: 'Waiting for Workspace parsing consent and monitoring.',
      });
      return;
    }
    const uris = (await vscode.workspace.findFiles(INCLUDE, EXCLUDE, MAX_FILES + 1)).filter(
      (uri) => !isDeniedPath(vscode.workspace.asRelativePath(uri, false)),
    );
    this.fileFindings.clear();
    this.diagnostics.clear();
    const intents = new Map<string, number>();
    let reviewed = 0;
    let skipped = Math.max(0, uris.length - MAX_FILES);
    for (const uri of uris.slice(0, MAX_FILES)) {
      if (controller.signal.aborted || this.disposed) return;
      const result = await this.reviewFile(uri, false, controller.signal);
      if (!result) {
        skipped += 1;
        continue;
      }
      reviewed += 1;
      intents.set(result.intent, (intents.get(result.intent) ?? 0) + 1);
    }
    if (controller.signal.aborted || this.disposed) return;
    await this.panel.updateWorkspace({
      eligibleFiles: Math.min(uris.length, MAX_FILES),
      filesReviewed: reviewed,
      findings: sum(this.fileFindings.values()),
      intents: [...intents.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([intent, count]) => `${intent} (${count})`),
      skippedFiles: skipped,
      status: 'Continuous workspace review active.',
    });
  }

  private async reviewFile(
    uri: vscode.Uri,
    publish = true,
    signal?: AbortSignal,
  ): Promise<{ intent: string } | undefined> {
    if (this.disposed || signal?.aborted || !this.permitted()) return undefined;
    const relativePath = vscode.workspace.asRelativePath(uri, false);
    if (isDeniedPath(relativePath)) return undefined;
    let bytes: Uint8Array;
    try {
      bytes = await vscode.workspace.fs.readFile(uri);
    } catch {
      return undefined;
    }
    if (bytes.byteLength > MAX_FILE_BYTES || bytes.includes(0)) return undefined;
    const decoded = new TextDecoder().decode(bytes);
    const filtered = redactAndBound(decoded, MAX_FILE_BYTES);
    const findings = analyzeSource(filtered.text);
    const folder = vscode.workspace.getWorkspaceFolder(uri);
    if (folder) {
      try {
        await indexWorkspaceFile(
          readSettings().backendUrl,
          {
            workspace_id: workspaceId(folder),
            file: relativePath,
            language: languageFromPath(relativePath),
            content: filtered.text,
            document_version: 0,
          },
          signal,
        );
      } catch {
        // Static editor diagnostics remain available while the local index is offline.
      }
    }
    if (this.disposed || signal?.aborted) return undefined;
    this.fileFindings.set(uri.toString(), findings.length);
    this.diagnostics.set(
      uri,
      findings.map((finding) => {
        const lineText = filtered.text.split(/\r?\n/)[finding.line] ?? '';
        const start = Math.min(finding.start, lineText.length);
        const end = Math.min(lineText.length, start + Math.max(1, finding.length));
        const diagnostic = new vscode.Diagnostic(
          new vscode.Range(finding.line, start, finding.line, end),
          finding.message,
          vscode.DiagnosticSeverity.Information,
        );
        diagnostic.source = SOURCE;
        diagnostic.code = 'recommendation';
        return diagnostic;
      }),
    );
    if (publish) await this.publishSummary();
    return { intent: inferIntent(relativePath, filtered.text) };
  }

  private async publishSummary(): Promise<void> {
    if (this.disposed) return;
    const folder = vscode.workspace.workspaceFolders?.[0];
    let graphStatus = '';
    if (folder) {
      try {
        const graph = await getWorkspaceGraph(readSettings().backendUrl, workspaceId(folder));
        graphStatus = ` · ${graph.symbols.length} symbols · ${graph.relationships.length} relationships`;
      } catch {
        graphStatus = ' · persistent graph offline';
      }
    }
    await this.panel.updateWorkspace({
      eligibleFiles: this.fileFindings.size,
      filesReviewed: this.fileFindings.size,
      findings: sum(this.fileFindings.values()),
      intents: [],
      skippedFiles: 0,
      status: `Workspace updated after a file change${graphStatus}.`,
    });
  }
}

function workspaceId(folder: vscode.WorkspaceFolder): string {
  return createHash('sha256').update(folder.uri.toString()).digest('hex').slice(0, 32);
}

function languageFromPath(path: string): string {
  const extension = path.split('.').pop()?.toLowerCase();
  return (
    (
      {
        py: 'python',
        js: 'javascript',
        jsx: 'javascriptreact',
        ts: 'typescript',
        tsx: 'typescriptreact',
        java: 'java',
        c: 'c',
        cc: 'cpp',
        cpp: 'cpp',
        h: 'c',
        hpp: 'cpp',
        cs: 'csharp',
        go: 'go',
        rs: 'rust',
        sql: 'sql',
      } as Record<string, string>
    )[extension ?? ''] ??
    extension ??
    'plaintext'
  );
}

function analyzeSource(source: string): Finding[] {
  const findings: Finding[] = [];
  const lines = source.split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    addMatch(
      findings,
      line,
      index,
      /\b(?:eval|exec)\s*\(/,
      'Avoid dynamic eval/exec; prefer explicit parsing or dispatch.',
    );
    addMatch(
      findings,
      line,
      index,
      /==\s*(?:true|false|True|False)\b/,
      'Compare the boolean value directly for clearer code.',
    );
    addMatch(
      findings,
      line,
      index,
      /\b(?:var|let)\s+([a-zA-Z_$])\b/,
      'Use a descriptive variable name instead of a single letter.',
    );
    addMatch(
      findings,
      line,
      index,
      /^\s*([a-zA-Z])\s*=(?!=)/,
      "Use a descriptive variable name that communicates this value's purpose.",
    );
    addMatch(
      findings,
      line,
      index,
      /\bTODO\b|\bFIXME\b/,
      'Track this TODO/FIXME with a concrete issue or complete it.',
    );
    addMatch(
      findings,
      line,
      index,
      /^\s*except\s*:/,
      'Catch a specific exception instead of every exception.',
    );
    addMatch(
      findings,
      line,
      index,
      /catch\s*\([^)]*\)\s*\{\s*\}/,
      'Do not silently discard exceptions; handle or document them.',
    );
    if (line.length > 120) {
      findings.push({
        line: index,
        start: 120,
        length: line.length - 120,
        message: 'This long line is harder to scan; wrap or extract a named expression.',
      });
    }
    const indentation = line.length - line.trimStart().length;
    if (trimmed && indentation >= 20) {
      findings.push({
        line: index,
        start: 0,
        length: indentation,
        message: 'Deep nesting detected; consider guard clauses or a helper function.',
      });
    }
  });
  return findings.slice(0, 100);
}

function addMatch(
  findings: Finding[],
  line: string,
  lineNumber: number,
  pattern: RegExp,
  message: string,
): void {
  const match = pattern.exec(line);
  if (match)
    findings.push({ line: lineNumber, start: match.index, length: match[0].length, message });
}

function inferIntent(path: string, source: string): string {
  const lowerPath = path.toLowerCase();
  if (/test|spec/.test(lowerPath)) return 'tests and verification';
  if (/route|controller|api/.test(lowerPath)) return 'API or request handling';
  if (/model|schema|type/.test(lowerPath)) return 'data models and contracts';
  if (/view|panel|component|page/.test(lowerPath)) return 'user interface';
  if (/config|setting/.test(lowerPath)) return 'configuration';
  if (/service|client|repository/.test(lowerPath)) return 'service integration';
  if (/\b(class|interface|struct)\b/.test(source)) return 'domain structures';
  if (/\b(async|await|Promise|Future)\b/.test(source)) return 'asynchronous workflow';
  return 'general program logic';
}

function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
