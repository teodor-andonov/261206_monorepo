import assert from 'node:assert/strict';
import { addObject, type ObjectType, type Project, type ProjectObject } from '../../src/tools/project/objects/project.ts';
import type { ProjectFiles } from '../../src/tools/project/files.ts';

export function objectOfType<T extends ObjectType>(object: ProjectObject | undefined, type: T):
  ProjectObject & { type: T } {
  function matches(candidate: ProjectObject | undefined): candidate is ProjectObject & { type: T } {
    return candidate?.type === type;
  }
  assert.ok(matches(object));
  return object;
}

export function addTestObject<T extends ObjectType>(project: Project, type: T, name: string, source?: string) {
  return objectOfType(addObject(project, type, name, source), type);
}

export function projectFiles(content: Map<string, string>): ProjectFiles {
  async function readText(path: string) {
    const value = content.get(path);
    if (value === undefined) throw new DOMException(path, 'NotFoundError');
    return value;
  }
  return {
    readText,
    async readBytes(path) { return new TextEncoder().encode(await readText(path)); },
    async list(path) {
      const prefix = path === '.' ? '' : path + '/';
      const entries = new Map<string, 'directory' | 'file'>();
      for (const file of content.keys()) {
        if (!file.startsWith(prefix)) continue;
        const [name, descendant] = file.slice(prefix.length).split('/');
        entries.set(name, descendant === undefined ? 'file' : 'directory');
      }
      return [...entries].map(([name, kind]) => ({ name, kind }));
    },
    async stat(path) { return [0, (await readText(path)).length]; },
    async write(path, value) { content.set(path, typeof value === 'string' ? value : new TextDecoder().decode(value)); },
    async mkdir() {},
    async remove(path) { content.delete(path); },
  };
}
