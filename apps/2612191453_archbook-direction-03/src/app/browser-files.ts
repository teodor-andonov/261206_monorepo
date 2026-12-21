import { projectPath, type ProjectFiles } from '../tools/project/files.ts';

export function browserProjectFiles(root: FileSystemDirectoryHandle): ProjectFiles {
  async function directory(parts: string[], create = false) {
    let handle = root;
    for (const part of parts) handle = await handle.getDirectoryHandle(part, { create });
    return handle;
  }

  async function file(path: string, create = false) {
    const parts = projectPath(path);
    const name = parts.pop();
    if (name === undefined) throw new Error('Expected a file or directory path');
    return (await directory(parts, create)).getFileHandle(name, { create });
  }

  return {
    async list(path) {
      const entries = [];
      for await (const [name, handle] of await directory(projectPath(path))) {
        entries.push({ name, kind: handle.kind });
      }
      return entries;
    },
    async readText(path) {
      return (await (await file(path)).getFile()).text();
    },
    async readBytes(path) {
      return new Uint8Array(await (await (await file(path)).getFile()).arrayBuffer());
    },
    async stat(path) {
      const snapshot = await (await file(path)).getFile();
      return [snapshot.lastModified, snapshot.size];
    },
    async write(path, value) {
      const stream = await (await file(path, true)).createWritable();
      try {
        await stream.write(value);
        await stream.close();
      } catch (error) {
        await stream.abort().catch(() => {});
        throw error;
      }
    },
    async mkdir(path) {
      await directory(projectPath(path), true);
    },
    async remove(path) {
      const parts = projectPath(path);
      const name = parts.pop();
      if (name === undefined) throw new Error('Expected a file or directory path');
      await (await directory(parts)).removeEntry(name, { recursive: true });
    },
  };
}
