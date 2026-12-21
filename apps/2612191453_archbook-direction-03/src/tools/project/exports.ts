import { joinPath, writeJSON, type ProjectFiles } from './files.ts';

const directory = 'output';

interface ProjectExport {
  kind: string;
  id: string;
  format: string;
  data: string | Uint8Array<ArrayBuffer>;
  sidecar?: Record<string, unknown>;
}

export async function writeProjectExport(
  files: Pick<ProjectFiles, 'mkdir' | 'list' | 'write'>,
  { kind, id, format, data, sidecar }: ProjectExport,
) {
  const label = id.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 100).replace(/^[-_]+|[-_]+$/g, '');
  const preferred = kind + '-' + (label || 'object');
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
