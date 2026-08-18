import { describe, expect, it } from 'vitest';
import { adaptersForFiles } from './testAdapters.js';

describe('test adapter detection', () => {
  it('detects every supported family without executing or installing tools', () => {
    const adapters = adaptersForFiles(
      new Set([
        'pyproject.toml',
        'package.json',
        'pom.xml',
        'build.gradle',
        'Cargo.toml',
        'go.mod',
        'app.sln',
      ]),
    );
    expect(adapters.map((item) => item.label)).toEqual([
      'pytest',
      'Vitest',
      'Jest',
      'JUnit (Maven)',
      'JUnit (Gradle)',
      'Cargo test',
      'Go test',
      'dotnet test',
    ]);
  });
  it('uses fixed executable and argument arrays', () => {
    expect(adaptersForFiles(new Set(['go.mod']))[0]).toMatchObject({
      executable: 'go',
      args: ['test', './...'],
    });
  });
});
