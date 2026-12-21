import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { createComputeDiagnostics } from '../src/authoring/diagnostics.ts';

const starter = `import type { ComputeContext, ComputeResult } from 'archbook';
import { count } from './config.js';
import { total } from './helper.ts';
export function run({ config }: ComputeContext<{ target: string }>): ComputeResult {
  return { [config.target]: { schema: { count: 'number' },
    elements: [{ id: 'test', values: { count: total(count) } }] } };
}`;

test('authoring diagnostics resolve mixed-language sources and report type errors after edits', async () => {
  const library = new URL('../node_modules/typescript/lib/', import.meta.url);
  const libraries = await Promise.all((await readdir(library)).filter(name => name.startsWith('lib.') && name.endsWith('.d.ts'))
    .map(async name => ['/lib/' + name, await readFile(new URL(name, library), 'utf8')] as const));
  const contract = new URL('../src/authoring/compute.d.ts', import.meta.url);
  const declarations = new Map<string, string>([
    ['/types/archbook.d.ts', await readFile(contract, 'utf8')],
    ...libraries,
    ['/types/rhino3dm.d.ts', 'declare module "rhino3dm" {}'],
  ]);
  const diagnose = createComputeDiagnostics(declarations);
  const path = 'src/run.ts';
  const parts = [
    { path: 'src/config.js', text: 'export const count = 5;' },
    { path: 'src/helper.ts', text: 'export const total = (value: number) => 2 * value;' },
  ];
  const check = (text: string) => diagnose({ path, files: [{ path, text }, ...parts] });
  assert.deepEqual(check(starter), []);
  const diagnostics = check(starter.replace('total(count)', 'total(config.target)'));
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0].message, /string.*number/);
  assert.deepEqual(check(starter), []);
});
