import { manifestPath, sourcePath } from './project.js';

export function encodeBytes(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  return btoa(binary);
}

export function equalFiles(a, b) {
  if (a.size !== b.size) return false;
  for (const [path, value] of a) {
    if (!b.has(path)) return false;
    const other = b.get(path);
    if (value === other) continue;
    if (!(value instanceof Uint8Array && other instanceof Uint8Array) ||
        value.length !== other.length || !value.every((byte, i) => byte === other[i])) return false;
  }
  return true;
}

export function withManifest(project, files) {
  return new Map(files).set(manifestPath, JSON.stringify(project, null, 2) + '\n');
}

export function packProject(project, files) {
  return JSON.stringify({ format: 'archbook-project-1', files: [...withManifest(project, files)].map(([path, value]) =>
    [path, typeof value === 'string' ? value : { base64: encodeBytes(value) }]) }, null, 2);
}

export function unpackProject(text) {
  const archive = JSON.parse(text);
  if (archive.format !== 'archbook-project-1' || !Array.isArray(archive.files)) {
    throw new Error('Select an Archbook project file.');
  }
  const files = new Map();
  for (const [path, value] of archive.files) {
    sourcePath(path);
    if (files.has(path)) throw new Error('Duplicate source: ' + path);
    if (typeof value !== 'string' && typeof value?.base64 !== 'string') throw new Error('Invalid file: ' + path);
    files.set(path, typeof value === 'string' ? value : Uint8Array.from(atob(value.base64), c => c.charCodeAt(0)));
  }
  return files;
}

export async function readSource(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.(?:3dm|png|jpe?g|webp)$/i.test(file.name)) return bytes;
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { return bytes; }
}

export async function readFolder(root, allowEmpty = false) {
  const files = new Map();
  async function walk(directory, prefix) {
    for await (const [name, handle] of directory.entries()) {
      if (name === '.git' || name === 'node_modules') continue;
      const path = sourcePath(prefix + name);
      if (handle.kind === 'directory') await walk(handle, path + '/');
      else files.set(path, await readSource(await handle.getFile()));
    }
  }
  let source;
  try { source = await root.getDirectoryHandle('src'); }
  catch (error) { if (!allowEmpty || error.name !== 'NotFoundError') throw error; }
  if (source) await walk(source, 'src/');
  return files;
}

export async function writeFolder(root, project, files) {
  const entries = withManifest(project, files);
  const manifest = entries.get(manifestPath);
  entries.delete(manifestPath);
  entries.set(manifestPath, manifest);
  for (const [path, value] of entries) {
    await writeFile(root, sourcePath(path), value);
  }
}

export async function writeOutput(root, name, value) {
  if (!name || /[/\\:*?"<>|]/.test(name)) throw new Error('Invalid output filename.');
  const output = await root.getDirectoryHandle('output', { create: true });
  const dot = name.lastIndexOf('.');
  let candidate = name;
  for (let index = 2; ; index++) {
    try { await output.getFileHandle(candidate); }
    catch (error) {
      if (error.name !== 'NotFoundError') throw error;
      await writeFile(output, candidate, value);
      return candidate;
    }
    candidate = name.slice(0,dot) + '-' + index + name.slice(dot);
  }
}

async function writeFile(root, path, value) {
  const parts = path.split('/');
  const name = parts.pop();
  let directory = root;
  for (const part of parts) directory = await directory.getDirectoryHandle(part, { create: true });
  const file = await directory.getFileHandle(name, { create: true });
  const writer = await file.createWritable();
  try {
    await writer.write(value);
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
}

export function download(name, value, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function openExample(name) {
  const base = new URL('./examples/' + name + '/', document.baseURI);
  async function fetchFile(path) {
    const response = await fetch(new URL(path, base));
    if (!response.ok) throw new Error('Could not load example file: ' + path);
    return response;
  }
  const paths = await (await fetchFile('files.json')).json();
  const entries = await Promise.all(paths.map(async path => {
    const response = await fetchFile(sourcePath(path));
    return [path, /\.(?:3dm|png|jpg|webp)$/i.test(path) ?
      new Uint8Array(await response.arrayBuffer()) : await response.text()];
  }));
  return new Map(entries);
}
