import * as vscode from 'vscode';

import { readSettings } from '../services/settings.js';
import { readConsent } from '../state/consentStore.js';
import { Throttle } from './throttle.js';

const COUNTS_KEY = 'aether.commandUsageCounts.v1';

export class ActivityMonitor implements vscode.Disposable {
  private disposables: vscode.Disposable[] = [];
  private readonly throttle = new Throttle(750);

  public constructor(private readonly context: vscode.ExtensionContext) {}

  public start(): void {
    if (this.disposables.length > 0) return;
    this.disposables.push(
      vscode.window.onDidChangeActiveTextEditor(() => this.recordLocalSignal()),
      vscode.window.onDidChangeTextEditorSelection(() => this.recordLocalSignal()),
      vscode.languages.onDidChangeDiagnostics(() => this.recordLocalSignal()),
    );
  }

  public stop(): void {
    for (const disposable of this.disposables) disposable.dispose();
    this.disposables = [];
  }

  public async recordAetherCommand(command: string): Promise<void> {
    const consent = readConsent(this.context.globalState);
    if (!readSettings().monitoringEnabled || !consent.command_usage) {
      return;
    }
    const counts = this.getCommandCounts();
    counts[command] = (counts[command] ?? 0) + 1;
    await this.context.globalState.update(COUNTS_KEY, counts);
  }

  public getCommandCounts(): Record<string, number> {
    return this.context.globalState.get<Record<string, number>>(COUNTS_KEY, {});
  }

  public dispose(): void {
    this.stop();
    this.throttle.dispose();
  }

  private recordLocalSignal(): void {
    const consent = readConsent(this.context.globalState);
    if (!readSettings().monitoringEnabled || (!consent.diagnostics && !consent.selected_code)) {
      return;
    }
    this.throttle.run(() => {
      // Phase 3 intentionally stores no content. The throttled signal only
      // confirms that approved editor state changed; collection is explicit.
    });
  }
}
