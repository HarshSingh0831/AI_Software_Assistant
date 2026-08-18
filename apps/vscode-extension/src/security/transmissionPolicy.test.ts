import type { Consent } from '@aether/shared-types';
import { describe, expect, it } from 'vitest';

import type { AetherSettings } from '../services/settings.js';
import { evaluateTransmission } from './transmissionPolicy.js';

const consent: Consent = {
  schema_version: '0.1.0',
  diagnostics: true,
  selected_code: true,
  command_usage: false,
  learning_analytics: false,
  cloud_processing: false,
};

const settings: AetherSettings = {
  aiProvider: 'disabled',
  backendUrl: 'http://127.0.0.1:8000',
  maxContextCharacters: 4_000,
  monitoringEnabled: true,
  ollamaModel: 'qwen2.5-coder:3b',
  privacyMode: 'local-only',
  suggestionFrequency: 'balanced',
  skillLevel: 'beginner',
  startupBehavior: 'ask',
};

describe('context transmission policy', () => {
  it('allows a local backend in local-only mode', () => {
    expect(evaluateTransmission(settings, consent).allowed).toBe(true);
  });

  it('blocks a remote backend in local-only mode', () => {
    expect(
      evaluateTransmission({ ...settings, backendUrl: 'https://api.example.com' }, consent).allowed,
    ).toBe(false);
  });

  it('requires cloud consent before a remote transmission', () => {
    const remote = {
      ...settings,
      backendUrl: 'https://api.example.com',
      privacyMode: 'ask-before-cloud' as const,
    };
    expect(evaluateTransmission(remote, consent).allowed).toBe(false);
    expect(evaluateTransmission(remote, { ...consent, cloud_processing: true }).allowed).toBe(true);
  });
});
