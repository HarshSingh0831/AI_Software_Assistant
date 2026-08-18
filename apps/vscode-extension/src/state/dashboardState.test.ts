import { describe, expect, it } from 'vitest';

import { DashboardState } from './dashboardState.js';

describe('unified dashboard state', () => {
  it('preserves Detection and Chat state while tabs switch', () => {
    const state = new DashboardState<{ line: string }>();
    state.detection = { line: 'A = 100' };
    state.beginChat('request-1', 'What does this mean?');
    state.completeChat('request-1', { answer: 'It assigns a value.' });
    state.select('chat');
    state.select('detection');
    expect(state.detection).toEqual({ line: 'A = 100' });
    expect(state.chatHistory).toHaveLength(2);
  });

  it('minimizes and restores without clearing state', () => {
    const state = new DashboardState<{ summary: string }>();
    state.detection = { summary: 'Current program' };
    state.beginChat('request-1', 'Explain this');
    state.completeChat('request-1', { answer: 'Explanation' });
    state.minimize();
    expect(state.minimized).toBe(true);
    state.restore();
    expect(state.minimized).toBe(false);
    expect(state.detection?.summary).toBe('Current program');
    expect(state.chatHistory).toHaveLength(2);
  });

  it('correlates rapid requests and never lets an old response replace the new loader', () => {
    const state = new DashboardState();
    state.beginChat('old', 'First question');
    state.beginChat('new', 'Second question');
    state.completeChat('old', { answer: 'late response' });
    state.completeChat('new', { answer: 'current response' });

    expect(
      state.chatHistory.find((item) => item.requestId === 'old' && item.role === 'assistant'),
    ).toMatchObject({ status: 'cancelled' });
    expect(
      state.chatHistory.find((item) => item.requestId === 'new' && item.role === 'assistant'),
    ).toMatchObject({ status: 'complete', response: { answer: 'current response' } });
  });
});
