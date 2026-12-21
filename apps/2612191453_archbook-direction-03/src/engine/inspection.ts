import { propertyType } from '../tools/project/objects/dataset.ts';
import { isRecord, type Project, type ProjectObject } from '../tools/project/objects/project.ts';
import type { openProjectSession } from './project-session.ts';

import type { StageRole } from '../tools/project/objects/evaluate.ts';

type Session = Awaited<ReturnType<typeof openProjectSession>>;
type InspectionSource = Pick<Session, 'project' | 'latest'>;
type PropertyDefinition = string | { type: string; label?: string };

export interface Inspection {
  object: ProjectObject;
  elementCount?: number;
  elements?: { id: string; values: Record<string, unknown> }[];
  diagnostics?: { message: string }[];
  schema?: Record<string, PropertyDefinition>;
  stage?: { state: string; message?: string; roles: Record<string, StageRole> };
  sheet?: unknown;
}

function isPropertyDefinition(value: unknown): value is PropertyDefinition {
  return typeof value === 'string' || (isRecord(value) && typeof value.type === 'string' &&
    (value.label === undefined || typeof value.label === 'string'));
}

export function inspectProject(source: { project: Project }) {
  const { id, name, units, upAxis, objects, groups } = source.project;
  return { id, name, units, upAxis, objects, groups };
}

export function inspectObject(source: InspectionSource, id: string, limit: number): Inspection {
  const object = source.project.objects.find(item => item.id === id);
  if (!object) throw new Error('Missing Object · ' + id);
  const result = source.latest?.snapshots.get(id);
  if (object.type === 'Model') {
    const elements = result?.data.elements ?? [];
    const rawSchema = result?.data.schema;
    const schema = Object.fromEntries(Object.entries(isRecord(rawSchema) ? rawSchema : {}).map(([key, value]) => {
      if (!isPropertyDefinition(value)) throw new Error('Invalid Model property definition: ' + key);
      return [key, value] as const;
    }));
    return { object, schema, elementCount: elements.length, diagnostics: result?.issues ?? [],
      elements: elements.slice(0, limit).map(({ id, values }) => ({
        id, values: Object.fromEntries(Object.entries(values).map(([key, value]) =>
          [key, propertyType(schema[key]) === 'geometry' && Array.isArray(value)
            ? { bodies: value.length } : value])),
      })),
    };
  }
  if (object.type === 'Compute') {
    const stage = source.latest?.stages.get(id);
    return { object, stage: stage && { ...stage, roles: Object.fromEntries(stage.roles) } };
  }
  return { object, ...(result && { sheet: result.data }) };
}

export function requireId(id: unknown) {
  if (typeof id !== 'string' || !id.trim()) throw new Error('An Object ID is required.');
  return id;
}

export function readInspectionArgs({ objectId, limit = 100 }: Record<string, unknown>, max = Infinity) {
  const id = requireId(objectId);
  if (typeof limit !== 'number' || (!Number.isInteger(limit) && limit !== Infinity) || limit < 0 || limit > max) {
    throw new Error('Invalid Element limit.');
  }
  return { objectId: id, limit };
}

export function readEvaluationArgs({ computeId: rawId, force = false }: Record<string, unknown>) {
  const computeId = rawId === undefined ? undefined : requireId(rawId);
  if (typeof force !== 'boolean') throw new Error('Force must be a Boolean.');
  return { computeId, force };
}

export async function evaluateProject(source: Pick<Session, 'project' | 'latest' | 'force' | 'synchronize'>,
  { computeId, force }: ReturnType<typeof readEvaluationArgs>) {
  const ids = source.project.objects.filter(object => object.type === 'Compute').map(object => object.id);
  if (computeId !== undefined && !ids.includes(computeId)) throw new Error('Missing Compute · ' + computeId);
  const requested = computeId === undefined ? ids : [computeId];
  if (force) await source.force(requested);
  else await source.synchronize();
  const stages = requested.map(id => inspectObject(source, id, 0));
  const failures = stages.filter(({ stage }) => ['error', 'blocked', 'incomplete'].includes(stage?.state ?? ''));
  if (failures.length) throw new Error(failures.map(({ object, stage }) =>
    object.name + ' · ' + stage?.message).join('\n'));
  return { stages };
}
