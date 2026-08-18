import { spawn } from 'node:child_process';
import * as vscode from 'vscode';
import type { CollectedEvidence } from '../monitoring/runtimeInspector.js';
import { redactAndBound } from '../security/privacyFilter.js';
import { readConsent } from '../state/consentStore.js';
import { adaptersForFiles, type TestAdapter } from './testAdapters.js';

export class ApprovedTestRunner implements vscode.Disposable {
  private evidence: CollectedEvidence[] = [];
  private readonly disposable: vscode.Disposable;
  public constructor(private readonly context: vscode.ExtensionContext) {
    this.disposable = vscode.commands.registerCommand('aether.runRelevantTests', () => this.run());
  }
  public getEvidence(): CollectedEvidence[] {
    return [...this.evidence];
  }
  public dispose(): void {
    this.disposable.dispose();
  }
  private async run(): Promise<void> {
    if (!readConsent(this.context.globalState).test_execution) {
      await vscode.window.showWarningMessage('Enable Aether Test execution consent first.');
      return;
    }
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder) return;
    const adapter = await vscode.window.showQuickPick(await detectAdapters(folder), {
      title: 'Select a detected test adapter',
    });
    if (!adapter) return;
    const command = [adapter.executable, ...adapter.args].join(' ');
    const approval = await vscode.window.showWarningMessage(
      `Aether will run exactly:\n${command}\n\nWorking directory: ${folder.uri.fsPath}`,
      { modal: true },
      'Run Tests',
    );
    if (approval !== 'Run Tests') return;
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Aether: ${adapter.label}`,
        cancellable: true,
      },
      (_progress, token) => this.execute(adapter, folder.uri.fsPath, token),
    );
  }
  private execute(
    adapter: TestAdapter,
    cwd: string,
    token: vscode.CancellationToken,
  ): Promise<void> {
    return new Promise((resolve) => {
      const child = spawn(adapter.executable, adapter.args, {
        cwd,
        shell: false,
        windowsHide: true,
      });
      let output = '';
      const timeout = setTimeout(() => child.kill(), 120_000);
      token.onCancellationRequested(() => child.kill());
      child.stdout.on('data', (chunk: Buffer) => {
        output += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        output += chunk.toString();
      });
      child.on('error', (error) => {
        clearTimeout(timeout);
        this.record(adapter, `Test runner failed: ${error.message}`, 'error', 0.95);
        resolve();
      });
      child.on('close', (code, signal) => {
        clearTimeout(timeout);
        this.record(
          adapter,
          redactAndBound(output, 20_000).text || 'No test output',
          code === 0 ? 'passed' : signal ? 'cancelled' : 'failed',
          1,
        );
        void vscode.window.showInformationMessage(
          `Aether test evidence: ${adapter.label} ${code === 0 ? 'passed' : signal ? 'cancelled' : `failed (${code})`}.`,
        );
        resolve();
      });
    });
  }
  private record(adapter: TestAdapter, value: string, type: string, confidence: number): void {
    this.evidence = [
      { source: adapter.label, claim: 'Approved test execution result', value, type, confidence },
    ];
  }
}
async function detectAdapters(folder: vscode.WorkspaceFolder): Promise<TestAdapter[]> {
  const exists = async (name: string) => {
    try {
      await vscode.workspace.fs.stat(vscode.Uri.joinPath(folder.uri, name));
      return true;
    } catch {
      return false;
    }
  };
  const names = new Set<string>();
  for (const name of [
    'pyproject.toml',
    'pytest.ini',
    'package.json',
    'pom.xml',
    'build.gradle',
    'Cargo.toml',
    'go.mod',
  ])
    if (await exists(name)) names.add(name);
  if ((await vscode.workspace.findFiles('*.sln', undefined, 1)).length) names.add('solution.sln');
  return adaptersForFiles(names);
}
