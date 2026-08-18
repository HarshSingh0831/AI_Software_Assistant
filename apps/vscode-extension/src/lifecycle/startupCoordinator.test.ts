import { describe, expect, it, vi } from 'vitest';

import {
  StartupCoordinator,
  type StartupBehavior,
  type StartupChoice,
} from './startupCoordinator.js';

function harness(behavior: StartupBehavior, choice?: StartupChoice) {
  const preference = { get: vi.fn(() => behavior), set: vi.fn(() => Promise.resolve()) };
  const prompt = { ask: vi.fn(() => Promise.resolve(choice)) };
  const lifecycle = { initialize: vi.fn(), start: vi.fn(() => Promise.resolve()) };
  return {
    coordinator: new StartupCoordinator(preference, prompt, lifecycle),
    lifecycle,
    preference,
    prompt,
  };
}

describe('StartupCoordinator', () => {
  it('STARTUP-001 prompts exactly once for ask', async () => {
    const { coordinator, prompt } = harness('ask', 'no');
    await Promise.all([
      coordinator.initialize(),
      coordinator.initialize(),
      coordinator.initialize(),
    ]);
    expect(prompt.ask).toHaveBeenCalledOnce();
  });

  it('STARTUP-002 starts after Yes', async () => {
    const { coordinator, lifecycle } = harness('ask', 'start');
    await coordinator.initialize();
    expect(lifecycle.start).toHaveBeenCalledOnce();
  });

  it('STARTUP-003 remains dormant after No', async () => {
    const { coordinator, lifecycle, preference } = harness('ask', 'no');
    await coordinator.initialize();
    expect(lifecycle.start).not.toHaveBeenCalled();
    expect(preference.set).not.toHaveBeenCalled();
  });

  it('STARTUP-004 persists Always Start before starting', async () => {
    const { coordinator, lifecycle, preference } = harness('ask', 'alwaysStart');
    await coordinator.initialize();
    expect(preference.set).toHaveBeenCalledWith('alwaysStart');
    expect(preference.set.mock.invocationCallOrder[0]).toBeLessThan(
      lifecycle.start.mock.invocationCallOrder[0] ?? Infinity,
    );
  });

  it('STARTUP-005 alwaysStart starts without prompting', async () => {
    const { coordinator, lifecycle, prompt } = harness('alwaysStart');
    await coordinator.initialize();
    expect(prompt.ask).not.toHaveBeenCalled();
    expect(lifecycle.start).toHaveBeenCalledOnce();
  });

  it('STARTUP-006 neverStart stays OFF without prompting', async () => {
    const { coordinator, lifecycle, prompt } = harness('neverStart');
    await coordinator.initialize();
    expect(prompt.ask).not.toHaveBeenCalled();
    expect(lifecycle.start).not.toHaveBeenCalled();
  });
});
