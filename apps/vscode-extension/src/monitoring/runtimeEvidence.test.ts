import { describe, expect, it } from 'vitest';
import { extractRuntimeEvidence } from './runtimeEvidence.js';

describe('runtime evidence', () => {
  it('extracts stack frames and redacts debugger variables', () => {
    const frames = extractRuntimeEvidence(
      { command: 'stackTrace', body: { stackFrames: [{ name: 'main', line: 7 }] } },
      'python',
      Date.now(),
      false,
    );
    const values = extractRuntimeEvidence(
      {
        command: 'variables',
        body: { variables: [{ name: 'token', value: 'token=super-secret', type: 'str' }] },
      },
      'python',
      Date.now(),
      false,
    );
    expect(frames[0]).toMatchObject({
      claim: 'Observed stack frame',
      line: 7,
      type: 'stack-frame',
    });
    expect(values[0]?.value).toContain('[REDACTED]');
    expect(values[0]?.value).not.toContain('super-secret');
  });
  it('emits timing only when tracing is enabled', () => {
    expect(
      extractRuntimeEvidence({ event: 'terminated' }, 'python', Date.now() - 10, false),
    ).toEqual([]);
    expect(
      extractRuntimeEvidence({ event: 'terminated' }, 'python', Date.now() - 10, true)[0]?.type,
    ).toBe('timing');
  });
});
