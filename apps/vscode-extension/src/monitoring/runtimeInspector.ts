import * as vscode from 'vscode';

import { readConsent } from '../state/consentStore.js';
import { extractRuntimeEvidence } from './runtimeEvidence.js';

export interface CollectedEvidence {
  source: string;
  claim: string;
  value: string;
  type: string;
  confidence: number;
  line?: number;
}

export class RuntimeInspector implements vscode.Disposable {
  private evidence: CollectedEvidence[] = [];
  private readonly disposables: vscode.Disposable[];
  public constructor(private readonly context: vscode.ExtensionContext) {
    this.disposables = [
      vscode.debug.registerDebugAdapterTrackerFactory('*', {
        createDebugAdapterTracker: (session) => this.tracker(session),
      }),
      vscode.debug.onDidTerminateDebugSession(() => {
        this.evidence = [];
      }),
    ];
  }
  public getEvidence(): CollectedEvidence[] {
    return [...this.evidence];
  }
  public dispose(): void {
    for (const item of this.disposables) item.dispose();
    this.evidence = [];
  }
  private tracker(session: vscode.DebugSession): vscode.DebugAdapterTracker {
    const started = Date.now();
    return {
      onDidSendMessage: (message) => this.capture(session, message, started),
      onWillStopSession: () => {
        this.evidence = [];
      },
    };
  }
  private capture(session: vscode.DebugSession, message: unknown, started: number): void {
    const consent = readConsent(this.context.globalState);
    if (!consent.runtime_inspection) return;
    this.evidence.push(
      ...extractRuntimeEvidence(message, session.type, started, Boolean(consent.tracing)),
    );
    this.evidence = this.evidence.slice(-500);
  }
}
