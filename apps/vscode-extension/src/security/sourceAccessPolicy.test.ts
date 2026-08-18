import type { Consent } from '@aether/shared-types';
import { describe, expect, it } from 'vitest';
import { SourceAccessPolicy } from './sourceAccessPolicy.js';

const consent: Consent = {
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
const settings = {
  backendUrl: 'http://127.0.0.1:8765',
  monitoringEnabled: true,
  privacyMode: 'local-only' as const,
};

describe('central source-access policy', () => {
  it('P-001 never authorizes private active-document content without permission', () => {
    const policy = new SourceAccessPolicy(consent, settings);
    const sentinel = 'AETHER_PRIVATE_SENTINEL_987654';
    expect(policy.canReadActiveDocument() ? sentinel : undefined).toBeUndefined();
    expect(policy.canSendToLocalModel()).toBe(false);
  });
  it('P-002 keeps selected-code and workspace scopes separate', () => {
    const policy = new SourceAccessPolicy({ ...consent, selected_code: true }, settings);
    expect(policy.canReadSelection(true)).toBe(true);
    expect(policy.canReadActiveDocument()).toBe(false);
    expect(policy.canReadWorkspace()).toBe(false);
  });
  it('P-003 authorizes workspace reads only with explicit workspace consent', () => {
    const policy = new SourceAccessPolicy({ ...consent, workspace_parsing: true }, settings);
    expect(policy.canReadActiveDocument()).toBe(true);
    expect(policy.canReadWorkspace()).toBe(true);
    expect(policy.canSendToLocalModel()).toBe(true);
  });
});
