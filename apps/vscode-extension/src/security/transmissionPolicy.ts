import type { Consent } from '@aether/shared-types';

import type { AetherSettings } from '../services/settings.js';

export interface TransmissionDecision {
  allowed: boolean;
  reason?: string;
}

export function evaluateTransmission(
  settings: AetherSettings,
  consent: Consent,
): TransmissionDecision {
  if (isLocalBackend(settings.backendUrl)) {
    return { allowed: true };
  }
  if (settings.privacyMode === 'local-only') {
    return {
      allowed: false,
      reason: 'Local-only mode blocks context transmission to a remote backend.',
    };
  }
  if (!consent.cloud_processing) {
    return {
      allowed: false,
      reason: 'Cloud-processing consent is required for a remote backend.',
    };
  }
  return { allowed: true };
}

export function isLocalBackend(value: string): boolean {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}
