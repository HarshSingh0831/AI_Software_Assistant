import { describe, expect, it } from 'vitest';

import { explainSemanticLine } from './semanticTeaching.js';

describe('semantic teaching', () => {
  it.each([
    ['python', 'print("hello")', 'Python'],
    ['javascript', 'console.log("hello");', 'console.log'],
    ['typescript', 'console.log("hello");', 'console.log'],
    ['java', 'System.out.println("hello");', 'System.out.println'],
    ['c', 'printf("hello");', 'printf'],
    ['cpp', 'std::cout << "hello";', 'cout'],
  ])('recognizes exact %s output syntax without substring collisions', (language, code, name) => {
    expect(explainSemanticLine(code, language).explanation).toContain(name);
  });

  it('explains augmented assignment as read, operation, and write-back', () => {
    const result = explainSemanticLine('x += 1', 'python');
    expect(result.category).toBe('augmented-assignment');
    expect(result.explanation).toContain('x = x + 1');
  });

  it('evaluates only safe literal arithmetic', () => {
    expect(explainSemanticLine('result = 2 + 3', 'python').explanation).toContain('produces 5');
    expect(explainSemanticLine('result = external() + 3', 'python').explanation).not.toContain(
      'produces',
    );
  });

  it('distinguishes comments, comparisons, index access and unknown calls', () => {
    expect(explainSemanticLine('# why this exists', 'python').category).toBe('comment');
    expect(explainSemanticLine('age >= 18', 'python').category).toBe('comparison');
    expect(explainSemanticLine('numbers[0]', 'python').category).toBe('index-access');
    expect(explainSemanticLine('external(value)', 'python').explanation).toContain(
      'will not assume',
    );
  });
});
