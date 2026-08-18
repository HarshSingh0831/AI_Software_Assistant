import type { HealthResponse } from '@aether/shared-types';
import { describe, expect, it, vi } from 'vitest';

import {
  BackendManager,
  BackendStartupError,
  BackendVersionMismatchError,
  REQUIRED_BACKEND_VERSION,
} from './backendManager.js';

const health = (version = REQUIRED_BACKEND_VERSION): HealthResponse => ({
  schema_version: '0.1.0',
  service: 'aether-api',
  status: 'ok',
  version,
});

function process(exitCode: number | null = null) {
  const backendProcess = {
    exitCode,
    kill: vi.fn(() => true),
    once: vi.fn(() => backendProcess),
  };
  return backendProcess;
}

describe('BackendManager', () => {
  it('STARTUP-008 reuses a compatible backend without spawning', async () => {
    const spawnProcess = vi.fn();
    const manager = new BackendManager({
      endpoint: 'http://127.0.0.1:8765',
      extensionPath: 'extension',
      healthCheck: vi.fn(() => Promise.resolve(health())),
      spawnProcess,
    });
    await manager.ensureReady(new AbortController().signal);
    expect(spawnProcess).not.toHaveBeenCalled();
    expect(manager.isOwnedByCurrentExtension()).toBe(false);
  });

  it('STARTUP-009 launches one local backend and owns only that process', async () => {
    const owned = process();
    const healthCheck = vi
      .fn<() => Promise<HealthResponse>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(health());
    const spawnProcess = vi.fn(() => owned);
    const manager = new BackendManager({
      endpoint: 'http://127.0.0.1:8765',
      extensionPath: 'extension',
      healthCheck,
      pathExists: () => true,
      spawnProcess,
      wait: vi.fn(() => Promise.resolve()),
    });
    await manager.ensureReady(new AbortController().signal);
    expect(spawnProcess).toHaveBeenCalledOnce();
    expect(manager.isOwnedByCurrentExtension()).toBe(true);
    await manager.stopOwnedProcess();
    expect(owned.kill).toHaveBeenCalledOnce();
  });

  it('STARTUP-011 rejects an incompatible existing backend', async () => {
    const manager = new BackendManager({
      endpoint: 'http://127.0.0.1:8765',
      extensionPath: 'extension',
      healthCheck: vi.fn(() => Promise.resolve(health('1.9.0'))),
      spawnProcess: vi.fn(),
    });
    await expect(manager.ensureReady(new AbortController().signal)).rejects.toBeInstanceOf(
      BackendVersionMismatchError,
    );
  });

  it('STARTUP-012 never kills an unknown process after a port conflict', async () => {
    const exited = process(1);
    const manager = new BackendManager({
      endpoint: 'http://127.0.0.1:8765',
      extensionPath: 'extension',
      healthCheck: vi.fn(() => Promise.reject(new Error('not Aether'))),
      pathExists: () => true,
      spawnProcess: vi.fn(() => exited),
      wait: vi.fn(() => Promise.resolve()),
    });
    await expect(manager.ensureReady(new AbortController().signal)).rejects.toBeInstanceOf(
      BackendStartupError,
    );
    expect(exited.kill).not.toHaveBeenCalled();
  });

  it('STARTUP-016 shares simultaneous backend startup', async () => {
    let release!: (value: HealthResponse) => void;
    const healthCheck = vi.fn(() => new Promise<HealthResponse>((resolve) => (release = resolve)));
    const manager = new BackendManager({
      endpoint: 'http://127.0.0.1:8765',
      extensionPath: 'extension',
      healthCheck,
    });
    const first = manager.ensureReady(new AbortController().signal);
    const second = manager.ensureReady(new AbortController().signal);
    expect(first).toBe(second);
    release(health());
    await first;
    expect(healthCheck).toHaveBeenCalledOnce();
  });
});
