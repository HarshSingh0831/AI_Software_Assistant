import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ContextPacket, SessionRequest } from '@aether/shared-types';

import { createSession, getBackendHealth, ollamaChat, validateContext } from './apiClient.js';

const sessionRequest: SessionRequest = {
  schema_version: '0.1.0',
  session_id: '12345678-1234-1234-1234-123456789abc',
  client: 'vscode',
  client_version: '0.5.0',
  ai_provider: 'disabled',
  privacy_mode: 'local-only',
};

const contextPacket: ContextPacket = {
  schema_version: '0.1.0',
  request_type: 'explain_error',
  language: 'typescript',
  file_type: '.ts',
  file_path: 'src/example.ts',
  cursor: { schema_version: '0.1.0', line: 0, character: 0 },
  editor_id: 'anonymous-editor',
  selection: 'const answer = 42;',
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
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getBackendHealth', () => {
  it('validates a healthy backend response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: 'ok',
            service: 'aether-api',
            version: '0.1.0',
            schema_version: '0.1.0',
          }),
          { status: 200 },
        ),
      ),
    );

    await expect(getBackendHealth('http://127.0.0.1:8000/')).resolves.toMatchObject({
      status: 'ok',
    });
  });

  it('rejects malformed contracts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'ok' }), { status: 200 })),
    );

    await expect(getBackendHealth('http://127.0.0.1:8000')).rejects.toHaveProperty(
      'code',
      'INVALID_HEALTH_RESPONSE',
    );
  });

  it('creates an anonymous session with an idempotency key', async () => {
    const fetchMock = vi
      .fn<(input: string, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            schema_version: '0.1.0',
            session_id: sessionRequest.session_id,
            capabilities: {
              schema_version: '0.1.0',
              commands: ['ask'],
              monitoring_enabled: false,
              mock_assistance: true,
            },
            recommendations: [],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(createSession('http://127.0.0.1:8000', sessionRequest)).resolves.toMatchObject({
      session_id: sessionRequest.session_id,
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:8000/api/v1/sessions');
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Idempotency-Key')).toBe(sessionRequest.session_id);
  });

  it('retries one transient backend failure', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            schema_version: '0.1.0',
            status: 'ok',
            service: 'aether-api',
            version: '0.2.0',
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getBackendHealth('http://127.0.0.1:8000')).resolves.toMatchObject({
      status: 'ok',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('validates an explicitly approved context packet without retrying', async () => {
    const fetchMock = vi
      .fn<(input: string, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            schema_version: '0.1.0',
            accepted: true,
            packet: contextPacket,
            redaction_count: 0,
            warnings: [],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(validateContext('http://127.0.0.1:8000', contextPacket)).resolves.toMatchObject({
      accepted: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends the automatic-review task and supports cancellation', async () => {
    const fetchMock = vi.fn((_input: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    const request = ollamaChat(
      'http://127.0.0.1:8000',
      'Review this file',
      'qwen2.5-coder:3b',
      contextPacket,
      'automatic_review',
      controller.signal,
    );
    controller.abort();

    await expect(request).rejects.toHaveProperty('code', 'REQUEST_CANCELLED');
    const rawBody = fetchMock.mock.calls[0]?.[1]?.body;
    expect(typeof rawBody).toBe('string');
    const body = JSON.parse(rawBody as string) as Record<string, unknown>;
    expect(body.task).toBe('automatic_review');
    expect(body.model).toBe('qwen2.5-coder:3b');
  });
});
