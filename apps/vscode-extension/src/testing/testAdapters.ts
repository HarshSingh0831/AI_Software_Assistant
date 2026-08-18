export interface TestAdapter {
  label: string;
  description?: string;
  executable: string;
  args: string[];
}
export function adaptersForFiles(files: ReadonlySet<string>): TestAdapter[] {
  const result: TestAdapter[] = [];
  if (files.has('pyproject.toml') || files.has('pytest.ini'))
    result.push({ label: 'pytest', executable: 'python', args: ['-m', 'pytest'] });
  if (files.has('package.json'))
    result.push(
      { label: 'Vitest', executable: 'pnpm.cmd', args: ['test'] },
      { label: 'Jest', executable: 'npm.cmd', args: ['test', '--', '--runInBand'] },
    );
  if (files.has('pom.xml'))
    result.push({ label: 'JUnit (Maven)', executable: 'mvn.cmd', args: ['test'] });
  if (files.has('build.gradle'))
    result.push({ label: 'JUnit (Gradle)', executable: 'gradlew.bat', args: ['test'] });
  if (files.has('Cargo.toml'))
    result.push({ label: 'Cargo test', executable: 'cargo', args: ['test'] });
  if (files.has('go.mod'))
    result.push({ label: 'Go test', executable: 'go', args: ['test', './...'] });
  if ([...files].some((file) => file.endsWith('.sln')))
    result.push({ label: 'dotnet test', executable: 'dotnet', args: ['test'] });
  return result;
}
