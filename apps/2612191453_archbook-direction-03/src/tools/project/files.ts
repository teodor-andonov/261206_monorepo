export interface ProjectEntry {
  name: string;
  kind: 'file' | 'directory';
}

export interface ProjectReader {
  readText(path: string): Promise<string>;
}

export interface ProjectWriter {
  write(path: string, value: string | ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<void>;
}

export interface ProjectDirectory {
  list(path: string): Promise<ProjectEntry[]>;
}

export interface ProjectFiles extends ProjectReader, ProjectWriter, ProjectDirectory {
  readBytes(path: string): Promise<Uint8Array<ArrayBuffer>>;
  stat(path: string): Promise<[number, number]>;
  mkdir(path: string): Promise<void>;
  remove(path: string): Promise<void>;
}

export function isMissingFile(error: unknown) {
  return typeof error === 'object' && error !== null &&
    (('name' in error && error.name === 'NotFoundError') || ('code' in error && error.code === 'ENOENT'));
}

export function projectPath(path: string) {
  if (path === '.') return [];
  const parts = path.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || /[\\:\u0000]/.test(part))) {
    throw new Error('Expected a project-relative path: ' + path);
  }
  return parts;
}

export const joinPath = (...parts: Array<string | null | undefined>) => parts.filter((part) => part && part !== '.').join('/');
export const parentPath = (path: string) => path.split('/').slice(0, -1).join('/') || '.';
export const readJSON = async (files: ProjectReader, path: string): Promise<unknown> => JSON.parse((await files.readText(path)).replace(/^\uFEFF/, ''));
export const writeJSON = (files: ProjectWriter, path: string, data: unknown) => files.write(path, JSON.stringify(data, null, 2) + '\n');

export async function listTree(files: ProjectDirectory, root = '.'): Promise<Array<ProjectEntry & { path: string }>> {
  const result = [];
  const entries = await files.list(root);
  entries.sort((a, b) => Number(b.kind === 'directory') - Number(a.kind === 'directory') || a.name.localeCompare(b.name));
  for (const entry of entries) {
    const path = joinPath(root, entry.name);
    result.push({ ...entry, path });
    if (entry.kind === 'directory' && !['.git', '.archbook', 'node_modules'].includes(entry.name) &&
        !['.agents/requests', '.agents/results', '.agents/work'].includes(path)) {
      result.push(...await listTree(files, path));
    }
  }
  return result;
}

export async function copyTree(source: Pick<ProjectFiles, 'list' | 'readBytes'>, destination: Pick<ProjectFiles, 'mkdir' | 'write'>, sourcePath: string, targetPath: string) {
  await destination.mkdir(targetPath);
  for (const entry of await source.list(sourcePath)) {
    const from = joinPath(sourcePath, entry.name);
    const to = joinPath(targetPath, entry.name);
    if (entry.kind === 'directory') await copyTree(source, destination, from, to);
    else await destination.write(to, await source.readBytes(from));
  }
}
export async function saveDraft(files: ProjectReader & ProjectWriter, path: string, original: string | undefined, updated: string) {
  let current;
  try { current = await files.readText(path); }
  catch (error) {
    if (!isMissingFile(error)) throw error;
  }
  if (current !== original) throw new Error('The file changed on disk. Copy your draft or reload before saving.');
  await files.write(path, updated);
}
