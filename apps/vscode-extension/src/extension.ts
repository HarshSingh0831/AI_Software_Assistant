import type { Consent } from '@aether/shared-types';
import * as vscode from 'vscode';

import { Commands, type AssistanceMode } from './constants.js';
import { SidebarProvider } from './providers/sidebarProvider.js';
import { showContextPreview } from './providers/contextPreview.js';
import { showTutorial } from './providers/learningPanels.js';
import { showMarketplace } from './providers/marketplacePanel.js';
import { ActivityMonitor } from './monitoring/activityMonitor.js';
import { AetherDashboard } from './providers/aetherDashboard.js';
import {
  AetherApiError,
  getBackendHealth,
  retrieveOfficialDocumentation,
} from './services/apiClient.js';
import { readSettings } from './services/settings.js';
import { DEFAULT_CONSENT, readConsent, updateConsent } from './state/consentStore.js';
import { BackendManager } from './lifecycle/backendManager.js';
import {
  AetherLifecycleManager,
  type AetherLifecycleState,
} from './lifecycle/aetherLifecycleManager.js';
import { ExtensionServices } from './lifecycle/extensionServices.js';
import { StartupCoordinator, type StartupChoice } from './lifecycle/startupCoordinator.js';
import { SourceAccessPolicy } from './security/sourceAccessPolicy.js';
import { lifecycleStatusPresentation } from './lifecycle/lifecycleStatus.js';

let activeLifecycle: AetherLifecycleManager | undefined;

interface ConsentChoice extends vscode.QuickPickItem {
  key: keyof Omit<Consent, 'schema_version'>;
}

const CONSENT_CHOICES: ConsentChoice[] = [
  {
    key: 'workspace_parsing',
    label: 'Workspace parsing',
    description: 'Allow local parsing and symbol indexing of eligible workspace code.',
  },
  {
    key: 'runtime_inspection',
    label: 'Runtime inspection',
    description: 'Allow redacted values only during an explicitly started debug session.',
  },
  {
    key: 'tracing',
    label: 'Runtime tracing',
    description: 'Allow opt-in redacted call and timing evidence; never starts automatically.',
  },
  {
    key: 'test_execution',
    label: 'Test execution',
    description: 'Allow Aether to ask before running relevant tests.',
  },
  {
    key: 'external_documentation',
    label: 'External documentation',
    description: 'Allow retrieval from official documentation sources.',
  },
  {
    key: 'diagnostics',
    label: 'Diagnostics',
    description: 'Allow diagnostic messages for requested error help.',
  },
  {
    key: 'selected_code',
    label: 'Selected code',
    description: 'Allow code from eligible workspace files for continuous local review.',
  },
  {
    key: 'command_usage',
    label: 'Command usage',
    description: 'Allow aggregated Aether command counts.',
  },
  {
    key: 'learning_analytics',
    label: 'Learning analytics',
    description: 'Allow local tutorial and recommendation progress.',
  },
  {
    key: 'cloud_processing',
    label: 'Cloud processing',
    description: 'Allow Aether to ask before sending permitted context to a cloud provider.',
  },
];

export function activate(context: vscode.ExtensionContext): void {
  const monitor = new ActivityMonitor(context);
  const sidebar = new SidebarProvider(context);
  const dashboard = new AetherDashboard(context, monitor);
  const status = createStatusBarItem();
  const output = vscode.window.createOutputChannel('Aether');
  const backend = new BackendManager({
    endpoint: () => readSettings().backendUrl,
    extensionPath: context.extensionPath,
    log: (message) => output.appendLine(message),
  });
  const services = new ExtensionServices(context, monitor, dashboard, sidebar);
  const lifecycle = new AetherLifecycleManager(backend, services, {
    reportError: async (error) => {
      output.appendLine(`[Aether] ERROR ${error.message}`);
      const action = await vscode.window.showErrorMessage(
        error.message,
        'Retry',
        'Open Logs',
        'Open Settings',
      );
      if (action === 'Retry') void startAether();
      else if (action === 'Open Logs') output.show(true);
      else if (action === 'Open Settings')
        void vscode.commands.executeCommand('workbench.action.openSettings', 'aether.backendUrl');
    },
    setState: (state, message) => {
      updateLifecycleStatus(status, context, state, message);
      void dashboard.updateLifecycle(state, message);
      output.appendLine(`[Aether] ${state}${message ? `: ${message}` : ''}`);
    },
  });
  activeLifecycle = lifecycle;
  const startAether = async (): Promise<void> => {
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Starting Aether…',
          cancellable: false,
        },
        async (progress) => {
          progress.report({ message: 'Checking and connecting to the backend…' });
          await lifecycle.start();
        },
      );
    } catch {
      // Lifecycle UI reports the actionable startup failure once.
    }
  };
  const restartAether = async (): Promise<void> => {
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Restarting Aether…',
          cancellable: false,
        },
        () => lifecycle.restart(),
      );
    } catch {
      // Lifecycle UI reports the actionable restart failure once.
    }
  };
  const startup = new StartupCoordinator(
    {
      get: () => readSettings().startupBehavior,
      set: async (value) => {
        await vscode.workspace
          .getConfiguration('aether')
          .update('startupBehavior', value, vscode.ConfigurationTarget.Global);
      },
    },
    { ask: showStartupPrompt },
    { initialize: () => lifecycle.initialize(), start: startAether },
  );
  const registrations: vscode.Disposable[] = [
    vscode.window.registerWebviewViewProvider(SidebarProvider.viewType, sidebar, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand(Commands.ask, async () => {
      if (lifecycle.getState() !== 'READY') return dashboard.showOff();
      await monitor.recordAetherCommand(Commands.ask);
      dashboard.show('chat');
    }),
    vscode.commands.registerCommand(Commands.start, startAether),
    vscode.commands.registerCommand(Commands.stop, () => lifecycle.stop()),
    vscode.commands.registerCommand(Commands.restart, restartAether),
    vscode.commands.registerCommand(Commands.openChat, () =>
      lifecycle.getState() === 'READY' ? dashboard.show('chat') : dashboard.showOff(),
    ),
    vscode.commands.registerCommand(Commands.openDetection, () =>
      lifecycle.getState() === 'READY' ? dashboard.show('detection') : dashboard.showOff(),
    ),
    registerModeCommand(
      Commands.explainError,
      'explain_error',
      sidebar,
      context,
      monitor,
      lifecycle,
      dashboard,
      'explain_error',
    ),
    vscode.commands.registerCommand(Commands.reviewFile, async () => {
      if (lifecycle.getState() !== 'READY') return dashboard.showOff();
      await monitor.recordAetherCommand(Commands.reviewFile);
      await showContextPreview(
        context,
        monitor,
        'improve_code',
        'Review the complete active file for readability and structural improvements.',
        true,
      );
    }),
    registerModeCommand(
      Commands.recommendApproach,
      'recommend_approach',
      sidebar,
      context,
      monitor,
      lifecycle,
      dashboard,
      'analyze_algorithm',
    ),
    vscode.commands.registerCommand(Commands.learnFeature, async () => {
      if (lifecycle.getState() !== 'READY') return dashboard.showOff();
      await monitor.recordAetherCommand(Commands.learnFeature);
      await showTutorial(context);
    }),
    vscode.commands.registerCommand(Commands.dashboard, async () => {
      if (lifecycle.getState() === 'READY') dashboard.show();
      else await dashboard.showOff();
    }),
    vscode.commands.registerCommand(Commands.marketplace, async () => {
      if (lifecycle.getState() !== 'READY') return dashboard.showOff();
      await showMarketplace();
    }),
    vscode.commands.registerCommand(Commands.previewContext, async () => {
      if (lifecycle.getState() !== 'READY') return dashboard.showOff();
      await monitor.recordAetherCommand(Commands.previewContext);
      await showContextPreview(context, monitor, 'general_question');
    }),
    vscode.commands.registerCommand(Commands.openSettings, async () => {
      await vscode.commands.executeCommand(
        'workbench.action.openSettings',
        '@ext:harsh-singh.aether-vscode',
      );
    }),
    vscode.commands.registerCommand(Commands.manageConsent, async () => {
      await manageConsent(context, sidebar);
      if (lifecycle.getState() === 'READY') {
        services.reconfigurePermissions();
        await services.refreshDetection();
      }
      updateLifecycleStatus(status, context, lifecycle.getState());
    }),
    vscode.commands.registerCommand(Commands.checkHealth, async () => {
      await checkHealth(status, sidebar, context, lifecycle);
    }),
    vscode.commands.registerCommand('aether.retrieveOfficialDocumentation', async () => {
      if (lifecycle.getState() !== 'READY') return dashboard.showOff();
      const consent = readConsent(context.globalState);
      if (!consent.external_documentation) {
        await vscode.window.showWarningMessage('Enable External documentation consent first.');
        return;
      }
      const editor = vscode.window.activeTextEditor;
      const topic = await vscode.window.showInputBox({
        title: 'Official documentation topic',
        prompt: 'Aether uses a fixed official-source allowlist.',
      });
      if (!topic) return;
      try {
        const record = await retrieveOfficialDocumentation(
          readSettings().backendUrl,
          editor?.document.languageId ?? 'python',
          topic,
        );
        await dashboard.updateOfficialDocumentation(record);
      } catch (error: unknown) {
        await vscode.window.showErrorMessage(
          error instanceof Error ? error.message : 'Official documentation retrieval failed.',
        );
      }
    }),
  ];
  context.subscriptions.push(
    status,
    output,
    services,
    dashboard,
    monitor,
    { dispose: () => void lifecycle.dispose() },
    ...registrations,
  );
  void startup.initialize().catch(() => undefined);
}

export async function deactivate(): Promise<void> {
  await activeLifecycle?.dispose();
  activeLifecycle = undefined;
}

function registerModeCommand(
  command: string,
  mode: AssistanceMode,
  sidebar: SidebarProvider,
  context: vscode.ExtensionContext,
  monitor: ActivityMonitor,
  lifecycle: AetherLifecycleManager,
  dashboard: AetherDashboard,
  contextRequest?: 'explain_error' | 'improve_code' | 'analyze_algorithm',
): vscode.Disposable {
  return vscode.commands.registerCommand(command, async () => {
    if (lifecycle.getState() !== 'READY') {
      await dashboard.showOff();
      return;
    }
    await monitor.recordAetherCommand(command);
    await sidebar.revealMode(mode);
    if (contextRequest) {
      await showContextPreview(context, monitor, contextRequest);
    }
  });
}

function createStatusBarItem(): vscode.StatusBarItem {
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  status.name = 'Aether lifecycle status';
  status.command = Commands.start;
  status.text = '$(circle-slash) Aether: Off';
  status.tooltip = 'Start Aether';
  status.show();
  return status;
}

function updateLifecycleStatus(
  status: vscode.StatusBarItem,
  context: vscode.ExtensionContext,
  state: AetherLifecycleState,
  message?: string,
): void {
  const sourcePermitted = new SourceAccessPolicy(
    readConsent(context.globalState),
    readSettings(),
  ).canReadActiveDocument();
  const values = lifecycleStatusPresentation(state, sourcePermitted, message);
  status.text = values.text;
  status.tooltip = values.tooltip;
}

async function showStartupPrompt(): Promise<StartupChoice> {
  const choice = await vscode.window.showInformationMessage(
    'Start Aether?',
    {
      modal: true,
      detail:
        'Aether can provide real-time programming explanations and AI assistance during this coding session. Starting Aether does not grant source-code access.',
    },
    'Yes, Start Aether',
    'No',
    'Always Start Automatically',
  );
  if (choice === 'Yes, Start Aether') return 'start';
  if (choice === 'Always Start Automatically') return 'alwaysStart';
  return 'no';
}

async function checkHealth(
  status: vscode.StatusBarItem,
  sidebar: SidebarProvider,
  context: vscode.ExtensionContext,
  lifecycle: AetherLifecycleManager,
): Promise<void> {
  status.text = '$(sync~spin) Aether';
  try {
    const health = await getBackendHealth(readSettings().backendUrl);
    await sidebar.refresh();
    await vscode.window.showInformationMessage(`Aether backend ${health.version} is healthy.`);
  } catch (error: unknown) {
    const message =
      error instanceof AetherApiError
        ? error.message
        : 'Aether could not complete the backend health check.';
    status.text = '$(warning) Aether';
    status.tooltip = message;
    await vscode.window.showErrorMessage(message);
  } finally {
    updateLifecycleStatus(status, context, lifecycle.getState());
  }
}

async function manageConsent(
  context: vscode.ExtensionContext,
  sidebar: SidebarProvider,
): Promise<void> {
  const current = readConsent(context.globalState);
  const selected = await vscode.window.showQuickPick(
    CONSENT_CHOICES.map((choice) => ({
      ...choice,
      picked: current[choice.key],
    })),
    {
      canPickMany: true,
      placeHolder: 'Select only the context categories you permit Aether to use',
      title: 'Aether Privacy and Consent',
    },
  );
  if (!selected) {
    return;
  }

  const next: Consent = { ...DEFAULT_CONSENT };
  for (const choice of selected) {
    next[choice.key] = true;
  }
  await updateConsent(context.globalState, next);
  await sidebar.notifyConsentChanged();
  const count = selected.length;
  if (count === 0) {
    await vscode.workspace
      .getConfiguration('aether')
      .update('monitoring.enabled', false, vscode.ConfigurationTarget.Global);
    await sidebar.refresh();
    await vscode.window.showInformationMessage('All Aether context permissions are off.');
    return;
  }

  if (readSettings().monitoringEnabled) {
    await vscode.window.showInformationMessage(
      `${count} Aether permission${count === 1 ? '' : 's'} enabled.`,
    );
    return;
  }

  const enable = await vscode.window.showInformationMessage(
    `${count} Aether permission${count === 1 ? '' : 's'} enabled. Monitoring is still off.`,
    'Enable Monitoring',
  );
  if (enable === 'Enable Monitoring') {
    await vscode.workspace
      .getConfiguration('aether')
      .update('monitoring.enabled', true, vscode.ConfigurationTarget.Global);
    await sidebar.refresh();
    await vscode.window.showInformationMessage(
      'Aether monitoring is enabled. Automatic analysis starts after you pause typing.',
    );
  }
}
