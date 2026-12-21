import { joinPath, writeJSON } from './files.js';

const directory = 'exports';

export const isExportPath = (path) => path.split('/')[0].toLowerCase() === directory;

export async function writeProjectExport(files, { kind, id, format, evaluation, data, sidecar }) {
  const label = id.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 100).replace(/^[-_]+|[-_]+$/g, '');
  const preferred = kind + '-' + (label || 'resource') + (evaluation ? '.evaluation' : '');
  await files.mkdir(directory);
  const occupied = new Set((await files.list(directory)).map(({ name }) => name.toLowerCase()));
  let stem = preferred;
  for (let suffix = 2; occupied.has(stem + '.' + format) ||
      (sidecar && occupied.has(stem + '.objects.json')); suffix++) {
    stem = preferred + '-' + suffix;
  }
  const name = stem + '.' + format;
  const path = joinPath(directory, name);
  await files.write(path, data);
  const artifacts = [path];
  if (sidecar) {
    const sidecarPath = joinPath(directory, stem + '.objects.json');
    await writeJSON(files, sidecarPath, { ...sidecar, geometry: name });
    artifacts.push(sidecarPath);
  }
  return { path, artifacts };
}
