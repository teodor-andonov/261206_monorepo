import { isRecord } from '../tools/project/objects/project.ts';
import type { openProjectSession } from './project-session.ts';

type ExportSource = Pick<Awaited<ReturnType<typeof openProjectSession>>, 'project' | 'latest' | 'runtime'>;

export async function nativeModelExport({ project, latest, runtime }: ExportSource, id: string, format: 'step' | '3dm') {
  const warnings = [];
  let data: string | Uint8Array<ArrayBuffer> | undefined;
  let sidecar: Record<string, unknown> | undefined;
  const snapshot = latest?.snapshots.get(id);
  if (!latest || !snapshot?.data.elements?.length) throw new Error('The Model has no current geometry to export.');
  if (latest.staleObjects.has(id)) warnings.push('Model results are stale.');
  if (format === 'step') {
    const result = await runtime.step(id);
    if (!isRecord(result) || typeof result.data !== 'string' || !Array.isArray(result.objects)) {
      throw new Error('Invalid STEP worker export.');
    }
    data = result.data;
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)));
    sidecar = { schemaVersion: 1, objectId: id, geometryFidelity: 'native',
      units: 'mm', upAxis: 'Z', sourceUnits: project.units, sourceUpAxis: project.upAxis, objects: result.objects,
      geometrySha256: Array.from(digest, value => value.toString(16).padStart(2, '0')).join(''),
    };
  } else {
    const result = await runtime.rhino(id);
    if (!isRecord(result) || !Array.isArray(result.failures)) throw new Error('Invalid 3DM worker export.');
    const bytes = result.data;
    if (bytes !== undefined) {
      if (!(bytes instanceof Uint8Array) || !(bytes.buffer instanceof ArrayBuffer)) {
        throw new Error('Invalid 3DM worker export bytes.');
      }
      data = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    for (const failure of result.failures) {
      if (!isRecord(failure) || typeof failure.id !== 'string' || typeof failure.message !== 'string') {
        throw new Error('Invalid 3DM worker export failure.');
      }
      warnings.push(failure.id + ' · ' + failure.message);
    }
  }
  return { data, sidecar, warnings };
}
