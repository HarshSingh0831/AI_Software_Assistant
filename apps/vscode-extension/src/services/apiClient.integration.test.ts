import { describe, expect, it } from 'vitest';

import { classifyContext, createSession, getBackendHealth, validateContext } from './apiClient.js';

const integrationEnabled = process.env.AETHER_INTEGRATION === 'true';

describe('extension-to-backend health flow', () => {
  it.runIf(integrationEnabled)('calls the live FastAPI contract', async () => {
    const health = await getBackendHealth('http://127.0.0.1:8765');

    expect(health).toEqual({
      schema_version: '0.1.0',
      status: 'ok',
      service: 'aether-api',
      version: '1.11.0',
    });
  });

  it.runIf(integrationEnabled)('starts a live anonymous session', async () => {
    const sessionId = '12345678-1234-1234-1234-123456789abc';
    const session = await createSession('http://127.0.0.1:8765', {
      schema_version: '0.1.0',
      session_id: sessionId,
      client: 'vscode',
      client_version: '1.0.0',
      ai_provider: 'disabled',
      privacy_mode: 'local-only',
    });

    expect(session.session_id).toBe(sessionId);
    expect(session.capabilities.monitoring_enabled).toBe(false);
    expect(session.recommendations).toHaveLength(2);
  });

  it.runIf(integrationEnabled)('validates a consented and redacted context packet', async () => {
    const response = await validateContext('http://127.0.0.1:8765', {
      schema_version: '0.1.0',
      request_type: 'explain_error',
      language: 'typescript',
      file_type: '.ts',
      file_path: 'src/example.ts',
      cursor: { schema_version: '0.1.0', line: 0, character: 0 },
      editor_id: 'anonymous-editor',
      selection: 'token=github_pat_example_123456789',
      diagnostics: [],
      workspace_summary: {
        schema_version: '0.1.0',
        frameworks: [],
        top_level_entries: ['src'],
      },
      command_usage_counts: {},
      privacy: {
        schema_version: '0.1.0',
        consent: {
          schema_version: '0.1.0',
          diagnostics: false,
          selected_code: true,
          command_usage: false,
          learning_analytics: false,
          cloud_processing: false,
        },
        monitoring_enabled: true,
        redaction_applied: false,
        content_scope: 'selection_only',
      },
    });

    expect(response.accepted).toBe(true);
    expect(response.redaction_count).toBe(1);
    expect(response.packet.selection).toBe('[REDACTED]');
  });

  it.runIf(integrationEnabled)('classifies and routes a validated context packet', async () => {
    const context = {
      schema_version: '0.1.0' as const,
      request_type: 'explain_error' as const,
      language: 'python',
      file_type: '.py',
      file_path: 'app/main.py',
      editor_id: 'anonymous-editor',
      diagnostics: [
        {
          schema_version: '0.1.0' as const,
          severity: 'error',
          message: 'NameError: value is not defined',
        },
      ],
      workspace_summary: {
        schema_version: '0.1.0' as const,
        frameworks: ['fastapi'],
        top_level_entries: ['app'],
      },
      command_usage_counts: {},
      privacy: {
        schema_version: '0.1.0' as const,
        consent: {
          schema_version: '0.1.0' as const,
          diagnostics: true,
          selected_code: false,
          command_usage: false,
          learning_analytics: false,
          cloud_processing: false,
        },
        monitoring_enabled: true,
        redaction_applied: false,
        content_scope: 'diagnostics_only',
      },
    };
    const response = await classifyContext('http://127.0.0.1:8765', {
      schema_version: '0.1.0',
      context,
      skill_level: 'beginner',
    });

    expect(response.intent).toBe('explain_error');
    expect(response.route).toBe('analysis');
    expect(response.confidence).toBeGreaterThanOrEqual(0.85);
  });
});
