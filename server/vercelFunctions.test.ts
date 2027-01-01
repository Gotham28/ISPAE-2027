import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Vercel compiles each function file on its own and runs it with plain Node, which needs the full
// file name in every relative import ('./file.js'). Vite and TypeScript accept './file', so only
// loading the compiled files with Node shows a missing extension.
const root = process.cwd();
const functions = readdirSync(join(root, 'api'), { recursive: true, encoding: 'utf8' })
  .filter(file => file.endsWith('.ts'))
  .map(file => 'api/' + file.replaceAll('\\', '/'));
let output = '';

function compile(file: string, done: Set<string>) {
  if (done.has(file)) return;
  done.add(file);
  const source = readFileSync(join(root, file), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const target = join(output, file.replace(/\.ts$/, '.js'));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, code);
  for (const { fileName } of ts.preProcessFile(code).importedFiles) {
    if (!fileName.startsWith('.')) continue;
    const path = resolve(root, dirname(file), fileName).slice(root.length + 1).replaceAll('\\', '/');
    compile(path.replace(/\.js$/, '') + '.ts', done);
  }
}

beforeAll(() => {
  // Inside node_modules, so that the compiled files still find the installed packages.
  output = mkdtempSync(join(root, 'node_modules', '.vercel-functions-'));
  writeFileSync(join(output, 'package.json'), '{"type":"module"}');
  const done = new Set<string>();
  functions.forEach(file => compile(file, done));
});

afterAll(() => {
  if (output) rmSync(output, { recursive: true, force: true });
});

describe('Vercel functions', () => {
  it('finds every function', () => {
    expect(functions.sort()).toEqual(['api/abstracts.ts', 'api/cron/emails.ts', 'api/delegates.ts', 'api/health/db.ts', 'api/payments/[action].ts', 'api/register.ts', 'api/voice.ts']);
  });

  it.each(functions)('%s loads in plain Node', file => {
    const url = pathToFileURL(join(output, file.replace(/\.ts$/, '.js'))).href;
    const script = `const m = await import(${JSON.stringify(url)}); console.log(typeof (m.default?.fetch ?? m.default));`;
    const result = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', stdio: 'pipe' });
    expect(result.trim()).toBe('function');
  }, 30_000);
});
