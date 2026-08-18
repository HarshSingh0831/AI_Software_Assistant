import type { Consent } from '@aether/shared-types';
import { describe, expect, it } from 'vitest';

import { evaluateCollection } from './collectionPolicy.js';

const noConsent: Consent = {
  schema_version: '0.1.0',
  diagnostics: false,
  selected_code: false,
  command_usage: false,
  learning_analytics: false,
  cloud_processing: false,
};

describe('context collection policy', () => {
  it('blocks all collection when monitoring is off', () => {
    expect(evaluateCollection(false, { ...noConsent, selected_code: true }).allowed).toBe(false);
  });

  it('blocks collection when every context category is off', () => {
    expect(evaluateCollection(true, noConsent).allowed).toBe(false);
  });

  it('allows only after monitoring and category consent are both active', () => {
    expect(evaluateCollection(true, { ...noConsent, diagnostics: true }).allowed).toBe(true);
  });
});
