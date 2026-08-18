import { describe, expect, it } from 'vitest';

import { BoundedLruCache } from './boundedLruCache.js';

describe('BoundedLruCache', () => {
  it('evicts the least recently used entry at the entry limit', () => {
    const cache = new BoundedLruCache<string, string>(2, 100, (value) => value.length);
    cache.set('a', 'one');
    cache.set('b', 'two');
    expect(cache.get('a')).toBe('one');
    cache.set('c', 'three');
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe('one');
  });

  it('stays inside its byte budget and rejects oversized values', () => {
    const cache = new BoundedLruCache<string, string>(10, 5, (value) => value.length);
    cache.set('a', '123');
    cache.set('b', '456');
    expect(cache.bytes).toBeLessThanOrEqual(5);
    cache.set('huge', '123456');
    expect(cache.get('huge')).toBeUndefined();
  });
});
