import { validReference } from './dataset.ts';
import { isId, isRecord, manifestPath, requireProject, sourcePath } from './project.ts';

const isInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value);

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isId);
}

function readEdit(operation: unknown, args: unknown) {
  if (!Array.isArray(args)) return;
  const [id, value, offset]: unknown[] = args;
  if (!isId(id)) return;
  switch (operation) {
    case 'editConfig':
      if (args.length === 2 && isRecord(value)) return { operation, id, config: value } as const;
      break;
    case 'bindObject':
    case 'removeParticipation':
      if (args.length === 2 && isId(value)) return { operation, id, objectId: value } as const;
      break;
    case 'reorderParticipation':
      if (args.length === 3 && isInteger(value) && (offset === -1 || offset === 1)) return { operation, id, index: value, offset } as const;
  }
}

export function readObjectRequest(action: string, payload: unknown) {
  if (!isRecord(payload) || !isInteger(payload.revision) || payload.revision < 1) {
    throw new Error('Invalid Object worker revision.');
  }
  const { revision } = payload;
  switch (action) {
    case 'object-evaluate': {
      const { changed, removed, force, project } = payload;
      if (!(changed instanceof Map) || !isIdList(removed) || !isIdList(force)) break;
      const files = new Map<string, string | Uint8Array>();
      for (const path of removed) if (path !== manifestPath) sourcePath(path);
      const entries: ReadonlyMap<unknown, unknown> = changed;
      for (const [path, data] of entries) {
        const validated = path === manifestPath ? path : sourcePath(path);
        if (typeof data !== 'string' && !(data instanceof Uint8Array)) {
          throw new Error('Invalid Object worker source data.');
        }
        files.set(validated, data);
      }
      return { action, revision, project: requireProject(project), changed: files, removed, force } as const;
    }
    case 'object-publish':
      if (typeof payload.accept === 'boolean') return { action, revision, accept: payload.accept } as const;
      break;
    case 'object-action': {
      const { computeId, key, selection } = payload;
      if (!isId(computeId) || !isId(key) || !Array.isArray(selection)) break;
      const refs: readonly unknown[] = selection;
      const valid = (ref: unknown) => validReference(ref, 'object') || validReference(ref, 'element');
      if (refs.every(valid)) return { action, revision, computeId, key, selection: refs } as const;
      break;
    }
    case 'object-feedback':
      if (isId(payload.computeId) && isId(payload.key)) return { action, revision, computeId: payload.computeId, key: payload.key } as const;
      break;
    case 'object-edit': {
      const edit = readEdit(payload.operation, payload.arguments);
      if (edit) return { action, revision, edit } as const;
      break;
    }
    case 'object-preview':
    case 'object-step':
    case 'object-rhino':
      if (isId(payload.objectId) && (payload.computeId === undefined || isId(payload.computeId)) &&
          (payload.elementIds === undefined || isIdList(payload.elementIds))) {
        return { action, revision, objectId: payload.objectId, computeId: payload.computeId, elementIds: payload.elementIds } as const;
      }
      break;
    default:
      throw new Error('Unknown Object runtime operation.');
  }
  throw new Error('Invalid payload for Object worker operation: ' + action);
}

export function validateObjectRequest(action: string, payload: unknown): void {
  readObjectRequest(action, payload);
}
