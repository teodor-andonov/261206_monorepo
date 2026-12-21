import { init, parse } from 'es-module-lexer';
import { sourcePath } from './project.js';

export function browserModules(files) {
  const urls = new Map();
  const importsByPath = new Map();
  async function resolve(path, ancestors) {
    if (ancestors.includes(path)) throw new Error('Circular source imports: ' + [...ancestors, path].join(' → '));
    if (urls.has(path)) return urls.get(path);
    let source = files.get(path);
    if (typeof source !== 'string') throw new Error('Missing JS source: ' + path);
    await init;
    const [imports] = parse(source);
    const dependencies = new Set();
    for (const item of [...imports].reverse()) {
      if (item.d === -2) continue;
      if (!item.n?.match(/^\.\.?\//)) throw new Error('Use relative project source imports in ' + path);
      const target = new URL(item.n, 'https://project.local/' + path.split('/').map(encodeURIComponent).join('/'));
      if (target.search || target.hash || target.origin !== 'https://project.local') {
        throw new Error('Invalid source import: ' + item.n);
      }
      const child = sourcePath(decodeURIComponent(target.pathname.slice(1)));
      const url = await resolve(child, [...ancestors, path]);
      dependencies.add(child);
      for (const dependency of importsByPath.get(child)) dependencies.add(dependency);
      source = source.slice(0, item.s) + (item.d < 0 ? url : JSON.stringify(url)) + source.slice(item.e);
    }
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    urls.set(path, url);
    importsByPath.set(path, dependencies);
    return url;
  }
  return {
    async load(path) { return import(/* @vite-ignore */ await resolve(path, [])); },
    dependencies(path) { return importsByPath.get(path) ?? []; },
    dispose() { for (const url of urls.values()) URL.revokeObjectURL(url); },
  };
}
