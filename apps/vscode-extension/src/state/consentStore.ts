import type { Consent } from '@aether/shared-types';
import * as vscode from 'vscode';

const CONSENT_KEY = 'aether.consent.v1';

export const DEFAULT_CONSENT: Consent = {
  schema_version: '0.1.0',
  diagnostics: false,
  selected_code: false,
  command_usage: false,
  learning_analytics: false,
  cloud_processing: false,
  workspace_parsing: false,
  runtime_inspection: false,
  tracing: false,
  test_execution: false,
  external_documentation: false,
};

export function readConsent(globalState: vscode.Memento): Consent {
  return { ...DEFAULT_CONSENT, ...globalState.get<Consent>(CONSENT_KEY, DEFAULT_CONSENT) };
}

export async function updateConsent(globalState: vscode.Memento, consent: Consent): Promise<void> {
  await globalState.update(CONSENT_KEY, consent);
}
