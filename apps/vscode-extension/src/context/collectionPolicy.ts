import type { Consent } from '@aether/shared-types';

export interface CollectionDecision {
  allowed: boolean;
  reason?: string;
}

export function evaluateCollection(
  monitoringEnabled: boolean,
  consent: Consent,
): CollectionDecision {
  if (!monitoringEnabled) {
    return { allowed: false, reason: 'Monitoring is disabled in Aether settings.' };
  }
  if (
    !consent.selected_code &&
    !consent.workspace_parsing &&
    !consent.diagnostics &&
    !consent.command_usage
  ) {
    return { allowed: false, reason: 'No context categories are permitted.' };
  }
  return { allowed: true };
}
