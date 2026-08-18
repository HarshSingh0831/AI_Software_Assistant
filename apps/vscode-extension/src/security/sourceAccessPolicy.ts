import type { Consent } from '@aether/shared-types';

import type { AetherSettings } from '../services/settings.js';
import { isLocalBackend } from './transmissionPolicy.js';

export class SourceAccessPolicy {
  public constructor(
    private readonly consent: Consent,
    private readonly settings: Pick<
      AetherSettings,
      'backendUrl' | 'monitoringEnabled' | 'privacyMode'
    >,
  ) {}

  public canReadActiveDocument(): boolean {
    return Boolean(this.settings.monitoringEnabled && this.consent.workspace_parsing);
  }

  public canReadSelection(hasExplicitSelection: boolean): boolean {
    return Boolean(
      this.settings.monitoringEnabled && this.consent.selected_code && hasExplicitSelection,
    );
  }

  public canReadWorkspace(): boolean {
    return Boolean(this.settings.monitoringEnabled && this.consent.workspace_parsing);
  }

  public canSendToLocalModel(): boolean {
    return this.canReadActiveDocument() && isLocalBackend(this.settings.backendUrl);
  }

  public canSendToRemoteModel(): boolean {
    return (
      this.canReadActiveDocument() &&
      !isLocalBackend(this.settings.backendUrl) &&
      this.settings.privacyMode !== 'local-only' &&
      this.consent.cloud_processing
    );
  }

  public activeDocumentReason(): string | undefined {
    if (!this.settings.monitoringEnabled) return 'Monitoring is disabled in Aether settings.';
    if (!this.consent.workspace_parsing)
      return 'Enable Workspace parsing consent to analyze the active document.';
    return undefined;
  }
}
