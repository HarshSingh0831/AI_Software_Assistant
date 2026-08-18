import * as vscode from 'vscode';

import { WorkspaceReviewer } from '../analysis/workspaceReviewer.js';
import { AutomaticAnalyzer } from '../monitoring/automaticAnalyzer.js';
import { ActivityMonitor } from '../monitoring/activityMonitor.js';
import { RuntimeInspector } from '../monitoring/runtimeInspector.js';
import { AetherDashboard } from '../providers/aetherDashboard.js';
import { SidebarProvider } from '../providers/sidebarProvider.js';
import { ApprovedTestRunner } from '../testing/testRunner.js';
import { SourceAccessPolicy } from '../security/sourceAccessPolicy.js';
import { readSettings } from '../services/settings.js';
import { readConsent } from '../state/consentStore.js';
import type { LifecycleServices } from './aetherLifecycleManager.js';

export class ExtensionServices implements LifecycleServices, vscode.Disposable {
  private analyzer?: AutomaticAnalyzer;
  private runtimeInspector?: RuntimeInspector;
  private testRunner?: ApprovedTestRunner;
  private workspaceReviewer?: WorkspaceReviewer;

  public constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly monitor: ActivityMonitor,
    private readonly dashboard: AetherDashboard,
    private readonly sidebar: SidebarProvider,
  ) {}

  public async start(signal: AbortSignal): Promise<void> {
    if (this.testRunner) return;
    if (signal.aborted) return;
    this.testRunner = new ApprovedTestRunner(this.context);
    this.reconfigurePermissions();
    await this.sidebar.setActive(true);
  }

  public reconfigurePermissions(): void {
    const consent = readConsent(this.context.globalState);
    const settings = readSettings();
    const sourcePolicy = new SourceAccessPolicy(consent, settings);
    this.analyzer?.dispose();
    this.workspaceReviewer?.dispose();
    this.runtimeInspector?.dispose();
    this.analyzer = undefined;
    this.workspaceReviewer = undefined;
    this.runtimeInspector = undefined;
    this.monitor.stop();
    if (
      settings.monitoringEnabled &&
      (consent.command_usage || consent.diagnostics || consent.selected_code)
    )
      this.monitor.start();
    if (consent.runtime_inspection) this.runtimeInspector = new RuntimeInspector(this.context);
    if (sourcePolicy.canReadWorkspace())
      this.workspaceReviewer = new WorkspaceReviewer(this.context, this.dashboard);
    if (sourcePolicy.canReadActiveDocument() && this.testRunner) {
      this.analyzer = new AutomaticAnalyzer(
        this.context,
        this.monitor,
        this.dashboard,
        this.runtimeInspector ?? { getEvidence: () => [] },
        this.testRunner,
      );
    }
  }

  public async stop(): Promise<void> {
    this.analyzer?.dispose();
    this.workspaceReviewer?.dispose();
    this.runtimeInspector?.dispose();
    this.testRunner?.dispose();
    this.analyzer = undefined;
    this.workspaceReviewer = undefined;
    this.runtimeInspector = undefined;
    this.testRunner = undefined;
    this.monitor.stop();
    this.dashboard.cancelRequests();
    await this.sidebar.setActive(false);
  }

  public openDashboard(): Promise<void> {
    this.dashboard.show('detection');
    return Promise.resolve();
  }

  public async refreshDetection(): Promise<void> {
    if (!vscode.window.activeTextEditor) {
      await this.dashboard.showNoEditor();
      return;
    }
    if (this.analyzer) await this.analyzer.refreshNow();
    else {
      const settings = readSettings();
      const policy = new SourceAccessPolicy(readConsent(this.context.globalState), settings);
      await this.dashboard.updateConsentRequired(
        vscode.window.activeTextEditor.document,
        policy.activeDocumentReason() ?? 'Source access is not permitted.',
      );
    }
  }

  public dispose(): void {
    void this.stop();
  }
}
