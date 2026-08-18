import { createHash } from 'node:crypto';

import type { OllamaAnalysisResponse } from '@aether/shared-types';
import * as vscode from 'vscode';

import { collectContext } from '../context/contextCollector.js';
import { AetherDashboard } from '../providers/aetherDashboard.js';
import { documentParseCacheKey } from '../analysis/teachingEngine.js';
import { BoundedLruCache } from '../cache/boundedLruCache.js';
import {
  analyzeProgram,
  getWorkspaceGraph,
  ollamaChat,
  requestAssistance,
  validateContext,
} from '../services/apiClient.js';
import { readSettings } from '../services/settings.js';
import { readConsent } from '../state/consentStore.js';
import { SourceAccessPolicy } from '../security/sourceAccessPolicy.js';
import { ActivityMonitor } from './activityMonitor.js';
import type { RuntimeInspector } from './runtimeInspector.js';
import type { ApprovedTestRunner } from '../testing/testRunner.js';

export class AutomaticAnalyzer implements vscode.Disposable {
  private timer?: NodeJS.Timeout;
  private detectionTimer?: NodeJS.Timeout;
  private detectionRequest?: AbortController;
  private activeRequest?: AbortController;
  private running = false;
  private rerunRequested = false;
  private lastFingerprint = '';
  private readonly resultCache = new BoundedLruCache<string, OllamaAnalysisResponse>(64, 2_000_000);
  private latestUnderstanding?: import('@aether/shared-types').UnderstandingResponse;
  private changedLine = 0;
  private readonly detectionCache = new BoundedLruCache<
    string,
    import('@aether/shared-types').UnderstandingResponse
  >(128, 4_000_000);
  private readonly disposables: vscode.Disposable[];

  public constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly monitor: ActivityMonitor,
    private readonly dashboard: AetherDashboard,
    private readonly runtimeInspector: Pick<RuntimeInspector, 'getEvidence'>,
    private readonly testRunner: ApprovedTestRunner,
  ) {
    this.disposables = [
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.document === vscode.window.activeTextEditor?.document) {
          this.changedLine = event.contentChanges.at(-1)?.range.start.line ?? this.changedLine;
          this.schedule();
        }
      }),
      vscode.languages.onDidChangeDiagnostics(() => this.schedule()),
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        this.changedLine = editor?.selection.active.line ?? 0;
        this.schedule();
      }),
      vscode.window.onDidChangeTextEditorSelection((event) => {
        if (event.textEditor === vscode.window.activeTextEditor) this.scheduleDetection();
      }),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration('aether')) this.schedule();
      }),
    ];
    this.schedule();
  }

  public dispose(): void {
    this.activeRequest?.abort();
    this.detectionRequest?.abort();
    if (this.timer) clearTimeout(this.timer);
    if (this.detectionTimer) clearTimeout(this.detectionTimer);
    for (const disposable of this.disposables) disposable.dispose();
  }

  public async refreshNow(): Promise<void> {
    await this.detect();
  }

  private schedule(): void {
    this.activeRequest?.abort();
    if (this.timer) clearTimeout(this.timer);
    this.scheduleDetection();
    const frequency = readSettings().suggestionFrequency;
    const delay = frequency === 'proactive' ? 1_500 : frequency === 'quiet' ? 8_000 : 3_500;
    this.timer = setTimeout(() => void this.analyze(), delay);
  }

  private scheduleDetection(): void {
    this.detectionRequest?.abort();
    if (this.detectionTimer) clearTimeout(this.detectionTimer);
    this.detectionTimer = setTimeout(() => void this.detect(), 250);
  }

  private async detect(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;
    const controller = new AbortController();
    this.detectionRequest?.abort();
    this.detectionRequest = controller;
    await this.dashboard.setAnalysisStatus('analyzing');
    const settings = readSettings();
    const consent = readConsent(this.context.globalState);
    const sourcePolicy = new SourceAccessPolicy(consent, settings);
    if (!sourcePolicy.canReadActiveDocument()) {
      await this.dashboard.updateConsentRequired(
        editor.document,
        sourcePolicy.activeDocumentReason() ?? 'Source access is not permitted.',
      );
      await this.dashboard.setAnalysisStatus('degraded');
      return;
    }
    const result = await collectContext(
      'analyze_algorithm',
      consent,
      settings.monitoringEnabled,
      this.monitor.getCommandCounts(),
      settings.maxContextCharacters,
      true,
    );
    let understanding;
    let graph;
    if ((consent.workspace_parsing || consent.selected_code) && result.packet) {
      try {
        const input = {
          file: vscode.workspace.asRelativePath(editor.document.uri, false),
          language: editor.document.languageId,
          content: editor.document.getText(),
          document_version: editor.document.version,
          diagnostics: result.packet.diagnostics.map((item) => ({ ...item })),
          project_context: await readProjectContext(),
          runtime_evidence: this.runtimeInspector.getEvidence().map((item) => ({ ...item })),
          test_evidence: this.testRunner.getEvidence().map((item) => ({ ...item })),
        };
        const cacheKey = documentParseCacheKey(
          {
            content: input.content,
            cursorLine: editor.selection.active.line,
            changedLine: this.changedLine,
            document: input.file,
            language: input.language,
          },
          editor.document.version,
        );
        understanding = this.detectionCache.get(cacheKey);
        if (!understanding) {
          understanding = await analyzeProgram(readSettings().backendUrl, input, controller.signal);
          this.detectionCache.set(cacheKey, understanding);
        }
        this.latestUnderstanding = understanding;
      } catch {
        // Context collection still updates the panel when the local backend is offline.
      }
    }
    const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
    if (folder && consent.workspace_parsing) {
      try {
        const workspaceId = createHash('sha256')
          .update(folder.uri.toString())
          .digest('hex')
          .slice(0, 32);
        graph = await getWorkspaceGraph(readSettings().backendUrl, workspaceId);
      } catch {
        // Active-file understanding remains available while the graph is offline.
      }
    }
    if (controller.signal.aborted || vscode.window.activeTextEditor?.document !== editor.document)
      return;
    await this.dashboard.update(
      result,
      editor.document,
      understanding,
      graph,
      editor.selection.active.line,
      this.changedLine,
    );
    await this.dashboard.setAnalysisStatus(understanding ? 'ready' : 'degraded');
  }

  private async analyze(): Promise<void> {
    const settings = readSettings();
    const consent = readConsent(this.context.globalState);
    if (!new SourceAccessPolicy(consent, settings).canReadActiveDocument()) return;
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.getText().trim().length < 1) return;
    const documentVersion = editor.document.version;
    const fingerprint = `${editor.document.uri.toString()}:${documentVersion}`;
    if (fingerprint === this.lastFingerprint) return;
    if (this.running) {
      this.rerunRequested = true;
      return;
    }
    this.running = true;
    const controller = new AbortController();
    this.activeRequest = controller;
    try {
      const collected = await collectContext(
        'analyze_algorithm',
        consent,
        true,
        this.monitor.getCommandCounts(),
        settings.maxContextCharacters,
        true,
      );
      if (!collected.packet || controller.signal.aborted) return;
      const validated = await validateContext(
        settings.backendUrl,
        collected.packet,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const contentHash = createHash('sha256')
        .update(editor.document.getText())
        .update(settings.ollamaModel)
        .digest('hex');
      const question =
        'Infer intent and review syntax, naming, correctness, readability, structure, duplication, safety, time complexity, and space complexity. Label assumptions and recommend changes without editing.';
      const cached = this.resultCache.get(contentHash);
      const response = cached
        ? { ...cached, cached: true }
        : settings.aiProvider === 'ollama'
          ? await ollamaChat(
              settings.backendUrl,
              question,
              settings.ollamaModel,
              validated.packet,
              'automatic_review',
              controller.signal,
              this.latestUnderstanding?.document_version === documentVersion
                ? this.latestUnderstanding.evidence
                : [],
            )
          : await requestAssistance(settings.backendUrl, 'algorithm', validated.packet, question);
      if (
        controller.signal.aborted ||
        vscode.window.activeTextEditor?.document !== editor.document ||
        editor.document.version !== documentVersion
      ) {
        return;
      }
      if ('content_hash' in response) this.resultCache.set(contentHash, response);
      this.lastFingerprint = fingerprint;
      await this.dashboard.showAutomaticAnalysis(
        response,
        editor.document.fileName.split(/[\\/]/).pop() ?? 'active file',
      );
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      await this.dashboard.showNotice(
        error instanceof Error ? error.message : 'Automatic analysis failed.',
      );
    } finally {
      if (this.activeRequest === controller) this.activeRequest = undefined;
      this.running = false;
      if (this.rerunRequested) {
        this.rerunRequested = false;
        this.schedule();
      }
    }
  }
}

async function readProjectContext(): Promise<Record<string, unknown> | undefined> {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return undefined;
  try {
    const bytes = await vscode.workspace.fs.readFile(
      vscode.Uri.joinPath(folder.uri, '.aether', 'project.yml'),
    );
    const lines = new TextDecoder().decode(bytes).split(/\r?\n/);
    const domainTerms: Record<string, string> = {};
    let inTerms = false;
    for (const line of lines) {
      if (/^domain_terms:\s*$/.test(line)) {
        inTerms = true;
        continue;
      }
      if (/^[A-Za-z_]/.test(line)) inTerms = false;
      const match = inTerms ? /^\s{2}([A-Za-z_$][\w$]*):\s*["']?(.*?)["']?\s*$/.exec(line) : null;
      if (match?.[1] && match[2]) domainTerms[match[1]] = match[2];
    }
    return { domain_terms: domainTerms };
  } catch {
    return undefined;
  }
}
