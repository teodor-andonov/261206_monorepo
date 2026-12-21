import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { writeNotices } from './scripts/write-notices.ts';

const metadata: unknown = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));
const lock: unknown = JSON.parse(await readFile(new URL('../../package-lock.json', import.meta.url), 'utf8'));
if (typeof metadata !== 'object' || metadata === null || !('version' in metadata) || typeof metadata.version !== 'string') {
  throw new Error('Missing package version');
}
const { version } = metadata;
const demos = [
  { route: 'projects/curved-facade', root: resolve('demos/curved-facade') },
  { route: 'projects/4393', root: resolve('demos/4393_01') },
];
const demoManifest = 'manifest.json';
const demoIgnores = new Set(['.agents', '.archbook', '.gitignore', 'exports', 'inbox', 'output', 'outputs', '.git', 'node_modules', demoManifest]);
const demoFiles = async (root: string) => (await inventory(root, demoIgnores)).filter(path => path !== 'workspace.json');

async function inventory(root: string, ignored = new Set<string>(), prefix = ''): Promise<string[]> {
  const result = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const path = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) result.push(...await inventory(root, ignored, path));
    else if (entry.isFile()) result.push(path);
  }
  return result;
}

function staticRelease(): Plugin {
  return {
    name: 'archbook-static-release',
    configureServer(server) {
      for (const { route, root } of demos) {
        server.middlewares.use('/' + route, async (request, response, next) => {
          try {
            const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname.slice(1));
            const files = await demoFiles(root);
            if (path === demoManifest) {
              response.setHeader('content-type', 'application/json');
              response.end(JSON.stringify(files));
            } else if (files.includes(path)) response.end(await readFile(join(root, path)));
            else next();
          } catch (error) { next(error); }
        });
      }
    },
    async writeBundle({ dir }) {
      if (!dir) throw new Error('The static release requires a build output directory');
      for (const { route, root } of demos) {
        const destination = join(dir, route);
        const files = await demoFiles(root);
        for (const path of files) {
          const target = join(destination, path);
          await mkdir(dirname(target), { recursive: true });
          await cp(join(root, path), target);
        }
        await writeFile(join(destination, demoManifest), JSON.stringify(files));
      }
      await writeNotices(dir, lock);
      const assets = await inventory(dir);
      const script =
        'const cachePrefix = "archbook-" + self.registration.scope + "-";\n' +
        'const cache = cachePrefix + ' + JSON.stringify(version + '-' + commit) + ';\n' +
        'const files = ' + JSON.stringify(['./', ...assets.map((file) => './' + file)]) + ';\n' +
        `self.addEventListener('install', (event) => event.waitUntil(caches.open(cache).then(store => store.addAll(files)).then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cache).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(cache).then(store => store.match(event.request, { ignoreVary: true })).then(cached => cached || fetch(event.request)));
});
`;
      await writeFile(join(dir, 'sw.js'), script);
    },
  };
}

let commit = 'local';
try { commit = execFileSync('git', ['describe', '--always', '--dirty'], { encoding: 'utf8' }).trim(); } catch {}
export default defineConfig({
  base: './',
  resolve: { alias: { '@': resolve('src') }, dedupe: ['react', 'react-dom'] },
  build: { target: 'esnext' },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@classcad/smlibwasm', 'replicad-opencascadejs', 'rhino3dm'] },
  plugins: [react(), tailwindcss(), staticRelease()],
});
