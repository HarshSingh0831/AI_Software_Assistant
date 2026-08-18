import { describe, expect, it, vi } from 'vitest';

import {
  AetherLifecycleManager,
  type AetherLifecycleState,
  type LifecycleBackend,
  type LifecycleServices,
} from './aetherLifecycleManager.js';

function harness(overrides: Partial<LifecycleBackend> = {}) {
  const states: AetherLifecycleState[] = [];
  const ensureReady = vi.fn(() => Promise.resolve());
  const stopOwnedProcess = vi.fn(() => Promise.resolve());
  const serviceStart = vi.fn(() => Promise.resolve());
  const serviceStop = vi.fn(() => Promise.resolve());
  const openDashboard = vi.fn(() => Promise.resolve());
  const refreshDetection = vi.fn(() => Promise.resolve());
  const reportError = vi.fn(() => Promise.resolve());
  const backend: LifecycleBackend = { ensureReady, stopOwnedProcess, ...overrides };
  const services: LifecycleServices = {
    openDashboard,
    refreshDetection,
    start: serviceStart,
    stop: serviceStop,
  };
  const manager = new AetherLifecycleManager(backend, services, {
    reportError,
    setState: (state) => states.push(state),
  });
  manager.initialize();
  return {
    manager,
    openDashboard,
    refreshDetection,
    reportError,
    serviceStart,
    serviceStop,
    states,
    stopOwnedProcess,
  };
}

describe('AetherLifecycleManager', () => {
  it('moves OFF -> STARTING -> READY and initializes services once', async () => {
    const { manager, openDashboard, refreshDetection, serviceStart, states } = harness();
    await manager.start();
    expect(states).toEqual(['OFF', 'STARTING', 'READY']);
    expect(serviceStart).toHaveBeenCalledOnce();
    expect(openDashboard).toHaveBeenCalledOnce();
    expect(refreshDetection).toHaveBeenCalledOnce();
  });

  it('shares concurrent startup and never starts two backends', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => (release = resolve));
    const ensureReady = vi.fn(() => pending);
    const { manager } = harness({ ensureReady });
    const first = manager.start();
    const second = manager.start();
    expect(first).toBe(second);
    expect(ensureReady).toHaveBeenCalledOnce();
    release();
    await first;
  });

  it('cancels startup safely when Stop arrives during STARTING', async () => {
    const ensureReady = vi.fn(
      (signal: AbortSignal) =>
        new Promise<void>((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('cancelled')), { once: true }),
        ),
    );
    const { manager, serviceStart, stopOwnedProcess } = harness({ ensureReady });
    const starting = manager.start();
    await manager.stop();
    await starting;
    expect(manager.getState()).toBe('OFF');
    expect(serviceStart).not.toHaveBeenCalled();
    expect(stopOwnedProcess).toHaveBeenCalledOnce();
  });

  it('stops READY services and an owned backend', async () => {
    const { manager, serviceStop, states, stopOwnedProcess } = harness();
    await manager.start();
    await manager.stop();
    expect(states.slice(-2)).toEqual(['STOPPING', 'OFF']);
    expect(serviceStop).toHaveBeenCalled();
    expect(stopOwnedProcess).toHaveBeenCalledOnce();
  });

  it('restarts through READY -> STOPPING -> OFF -> STARTING -> READY', async () => {
    const { manager, states } = harness();
    await manager.start();
    await manager.restart();
    expect(states).toEqual(['OFF', 'STARTING', 'READY', 'STOPPING', 'OFF', 'STARTING', 'READY']);
  });

  it('enters ERROR without crashing when startup fails', async () => {
    const { manager, reportError, states } = harness({
      ensureReady: vi.fn(() => Promise.reject(new Error('backend failed'))),
    });
    await expect(manager.start()).rejects.toThrow('backend failed');
    expect(states.at(-1)).toBe('ERROR');
    expect(reportError).toHaveBeenCalledOnce();
  });
});
