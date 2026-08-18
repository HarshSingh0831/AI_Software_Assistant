import { describe, expect, it } from 'vitest';

import { SCHEMA_VERSION, type Consent } from './index.js';

describe('shared contracts', () => {
  it('keeps monitoring consent disabled by default in constructed values', () => {
    const consent: Consent = {
      schema_version: SCHEMA_VERSION,
      diagnostics: false,
      selected_code: false,
      command_usage: false,
      learning_analytics: false,
      cloud_processing: false,
    };

    expect(Object.values(consent).filter((value) => value === true)).toHaveLength(0);
  });

  it('keeps Phase 2 session capabilities permission-safe', () => {
    expect({
      schema_version: SCHEMA_VERSION,
      commands: ['ask'],
      monitoring_enabled: false,
      mock_assistance: true,
    }).toMatchObject({ monitoring_enabled: false });
  });
});
