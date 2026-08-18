import { describe, expect, it } from 'vitest';
import type { UnderstandingResponse } from '@aether/shared-types';

import { documentParseCacheKey, explainCode, teachingCacheKey } from './teachingEngine.js';

function explain(content: string, cursorLine = 0) {
  return explainCode({
    content,
    cursorLine,
    changedLine: cursorLine,
    document: 'example.py',
    language: 'python',
  });
}

describe('real-time teaching engine', () => {
  it('teaches assignment values and replaces stale state when the line changes', () => {
    const first = explain('A = 10');
    const updated = explain('A = 100');
    expect(first.currentLine.explanation).toContain('variable named A');
    expect(first.currentLine.explanation).toContain('integer value 10');
    expect(updated.currentLine.explanation).toContain('integer value 100');
    expect(updated.currentLine.explanation).not.toContain('integer value 10.');
  });

  it.each(['p', 'pr', 'prin', 'print(', 'print("Har'])(
    'handles incomplete typing: %s',
    (content) => {
      const result = explain(content);
      expect(result.currentLine.explanation.toLowerCase()).not.toContain('syntax error');
      expect(result.currentLine.explanation).toMatch(/starting|currently writing|still incomplete/);
    },
  );

  it('explains a completed print call with its output', () => {
    const result = explain('print("Harsh")');
    expect(result.currentLine.explanation).toContain('built-in print()');
    expect(result.currentLine.explanation).toContain('string');
    expect(result.currentLine.explanation).toContain('Harsh');
  });

  it('explains current line, loop block, summary and linear complexity', () => {
    const result = explain(
      'numbers = [5, 2, 8, 1]\n\nfor i in range(len(numbers)):\nprint(numbers[i])',
      3,
    );
    expect(result.currentLine.explanation).toContain('print()');
    expect(result.block.title).toBe('For loop');
    expect(result.block.explanation).toContain('positions in numbers');
    expect(result.summary).toContain('collection');
    expect(result.complexity.time).toBe('O(n)');
    expect(result.complexity.timeReason).toContain('once for each item');
    expect(result.complexity.space).toBe('O(1)');
    expect(result.complexity.spaceReason).toContain('additional variables');
  });

  it('includes cursor, changed line, version, language and content in cache identity', () => {
    const input = {
      content: 'A = 10',
      cursorLine: 0,
      changedLine: 0,
      document: 'example.py',
      language: 'python',
    };
    expect(teachingCacheKey(input, 1)).not.toBe(
      teachingCacheKey({ ...input, content: 'A = 100' }, 2),
    );
    expect(teachingCacheKey(input, 1)).not.toBe(teachingCacheKey({ ...input, cursorLine: 1 }, 1));
  });

  it('reuses document parses across cursor moves and invalidates them after edits', () => {
    const input = {
      content: 'A = 10',
      cursorLine: 0,
      changedLine: 0,
      document: 'example.py',
      language: 'python',
    };
    expect(documentParseCacheKey(input, 1)).toBe(
      documentParseCacheKey({ ...input, cursorLine: 9, changedLine: 8 }, 1),
    );
    expect(documentParseCacheKey(input, 1)).not.toBe(
      documentParseCacheKey({ ...input, content: 'A = 100' }, 2),
    );
  });

  it('distinguishes active incomplete typing from stable invalid parser output', () => {
    const invalidUnderstanding = {
      incomplete: true,
      syntax: [],
      symbols: [],
      complexity: {
        time: 'UNKNOWN',
        space: 'UNKNOWN',
        confidence: 'unknown',
        reasoning: 'Invalid syntax.',
        assumptions: [],
      },
    } as unknown as UnderstandingResponse;
    const result = explainCode({
      content: 'random invalid ??? source',
      cursorLine: 0,
      changedLine: 0,
      document: 'example.py',
      language: 'python',
      understanding: invalidUnderstanding,
    });
    expect(result.analysisStatus).toBe('invalid');
    expect(explain('print(').analysisStatus).toBe('provisional');
  });

  it('does not describe index access as collection creation', () => {
    expect(explain('numbers[0]').summary).not.toContain('creates a collection');
  });
});
