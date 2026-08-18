import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const entryPoint = fileURLToPath(new URL('./src/extension.ts', import.meta.url));
const outputFile = fileURLToPath(new URL('./dist/extension.js', import.meta.url));

await build({
  bundle: true,
  entryPoints: [entryPoint],
  external: ['vscode'],
  format: 'cjs',
  minify: false,
  outfile: outputFile,
  platform: 'node',
  sourcemap: true,
  target: 'node20',
});
