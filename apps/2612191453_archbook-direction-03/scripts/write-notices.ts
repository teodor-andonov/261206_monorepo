import { cp, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const monorepo = fileURLToPath(new URL('../../../', import.meta.url));
const workspace = relative(monorepo, process.cwd()).split(sep).join('/');

const browserPackages = [
  '@classcad/smlibwasm', '@codemirror/lang-javascript', '@codemirror/lang-json', 'codemirror',
  'esbuild-wasm', 'pdf-lib', 'replicad', 'replicad-opencascadejs', 'rhino3dm', 'three',
  '@base-ui/react', '@fontsource-variable/geist', 'class-variance-authority', 'cn',
  'lucide-react', 'react', 'react-dom', 'tailwindcss', 'tw-animate-css', 'typescript',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function dependencyPaths(roots: string[], lock: Record<string, unknown>) {
  const paths = new Set<string>();
  function visit(name: string, parent = '') {
    let from = parent;
    while (from && !lock[from + '/node_modules/' + name]) {
      from = from.slice(0, Math.max(0, from.lastIndexOf('/node_modules/')));
    }
    const path = (from ? from + '/' : '') + 'node_modules/' + name;
    if (paths.has(path)) return;
    const item = lock[path];
    if (!isRecord(item)) throw new Error('Missing locked dependency: ' + path);
    paths.add(path);
    for (const dependency of Object.keys(isRecord(item.dependencies) ? item.dependencies : {})) visit(dependency, path);
    for (const peer of Object.keys(isRecord(item.peerDependencies) ? item.peerDependencies : {})) {
      const meta = isRecord(item.peerDependenciesMeta) ? item.peerDependenciesMeta[peer] : undefined;
      if (!isRecord(meta) || meta.optional !== true) visit(peer, from);
    }
  }
  for (const name of roots) visit(name, workspace);
  return paths;
}

export async function writeNotices(dir: string, lock: unknown) {
  if (!isRecord(lock) || !isRecord(lock.packages)) throw new Error('Missing package lock inventory');
  const notices = join(dir, 'notices');
  await mkdir(notices, { recursive: true });
  await cp('docs/archive/261130_dependencies.md', join(notices, 'dependencies.md'));
  await cp('docs/shadcn-LICENSE.md', join(notices, 'shadcn-LICENSE.md'));
  for (const path of dependencyPaths(browserPackages, lock.packages)) {
    for (const entry of await readdir(join(monorepo, path), { withFileTypes: true })) {
      if (!entry.isFile() || !/^(licen[cs]e|notice|thirdpartynotice|copying|ofl)/i.test(entry.name)) continue;
      const target = join(notices, path.replace(/^.*node_modules\//, '').replaceAll('/', '__'), entry.name);
      await mkdir(dirname(target), { recursive: true });
      await cp(join(monorepo, path, entry.name), target);
    }
  }
}
