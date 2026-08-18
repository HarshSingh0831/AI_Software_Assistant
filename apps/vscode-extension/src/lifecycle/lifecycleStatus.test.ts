import { describe, expect, it } from 'vitest';

import { lifecycleStatusPresentation } from './lifecycleStatus.js';

describe('lifecycle status presentation', () => {
  it.each([
    ['OFF', 'Aether: Off'],
    ['STARTING', 'Aether: Starting'],
    ['READY', 'Aether: Ready'],
    ['STOPPING', 'Aether: Stopping'],
    ['ERROR', 'Aether: Error'],
  ] as const)('shows %s state', (state, expected) => {
    expect(lifecycleStatusPresentation(state, true).text).toContain(expected);
  });

  it('keeps READY lifecycle separate from missing source consent', () => {
    expect(lifecycleStatusPresentation('READY', false).text).toContain('Consent Required');
  });
});
