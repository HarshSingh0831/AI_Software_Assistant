import { describe, expect, it } from 'vitest';

import { isDeniedPath, redactAndBound } from './privacyFilter.js';

describe('privacy filter', () => {
  it.each([
    '.env',
    '.env.local',
    'config/secrets.json',
    'keys/private.pem',
    '.git/config',
    'node_modules/pkg/index.js',
  ])('denies secret or generated path %s', (path) => {
    expect(isDeniedPath(path)).toBe(true);
  });

  it('allows ordinary workspace source paths', () => {
    expect(isDeniedPath('src/search.py')).toBe(false);
  });

  it('redacts common secret forms and bounds output', () => {
    const result = redactAndBound(
      `password=hunter2 token=github_pat_example_123456789 ${'x'.repeat(100)}`,
      40,
    );

    expect(result.text).not.toContain('hunter2');
    expect(result.text).not.toContain('github_pat');
    expect(result.redactionCount).toBe(2);
    expect(result.truncated).toBe(true);
  });
});
