import { writeProjectExport } from '../tools/project/exports.ts';
import type { ProjectFiles } from '../tools/project/files.ts';
import type { ObjectType, Project, ProjectObject } from '../tools/project/objects/project.ts';
import type { createObjectSession } from '../tools/project/objects/session.ts';
import { nativeModelExport } from './native-export.ts';
import type { openProjectSession } from './project-session.ts';
import { requireId } from './inspection.ts';

export type ExportFormat = 'step' | '3dm' | 'pdf' | 'png';
type Session = Awaited<ReturnType<typeof openProjectSession>>;
type DisplayObject = Extract<ProjectObject, { type: 'View' }> | (ProjectObject & { type: 'Canvas' });
type Evaluation = NonNullable<ReturnType<typeof createObjectSession>['latest']>;

export interface ExportHost {
  render?(input: {
    files: ProjectFiles;
    project: Project;
    object: DisplayObject;
    latest: Evaluation | undefined;
    format: 'pdf' | 'png';
    dpi: number;
  }): Promise<{ data: Uint8Array<ArrayBuffer>; warnings: string[] }>;
  withOutputLock?<T>(projectId: string, write: () => Promise<T>): Promise<T>;
}

export const objectFormats: Partial<Record<ObjectType, readonly ExportFormat[]>> = {
  Model: ['3dm', 'step'], View: ['png'], Canvas: ['pdf', 'png'],
};

export function readExportArgs({ objectId, format, dpi = 150 }: Record<string, unknown>):
  { objectId: string; format: ExportFormat; dpi: number } {
  const id = requireId(objectId);
  if ((format !== 'step' && format !== '3dm' && format !== 'pdf' && format !== 'png') ||
    typeof dpi !== 'number' || !Number.isFinite(dpi) || dpi < 36 || dpi > 600) {
    throw new Error('Invalid export format or raster resolution.');
  }
  return { objectId: id, format, dpi };
}

export async function exportObject(source: Session, host: ExportHost, objectId: string, format: ExportFormat, dpi: number) {
  await source.synchronize();
  const { project, files, latest } = source;
  const object = project.objects.find(item => item.id === objectId);
  if (!object || !objectFormats[object.type]?.includes(format)) throw new Error('Unsupported Object export format.');
  let output: Awaited<ReturnType<typeof nativeModelExport>>;
  if (object.type === 'Model' && (format === '3dm' || format === 'step')) {
    output = await nativeModelExport(source, objectId, format);
  } else if ((object.type === 'Canvas' || object.type === 'View') && (format === 'pdf' || format === 'png')) {
    if (!host.render) throw new Error('This host does not provide visual exports.');
    const displayObject = object.type === 'View' ? object : { ...object, type: object.type };
    output = { ...await host.render({ project, files, latest, object: displayObject, format, dpi }), sidecar: undefined };
  } else {
    throw new Error('Unsupported Object export format.');
  }
  const { data, warnings, sidecar } = output;
  if (!data?.length) throw new Error(warnings.join(' · ') || 'Export produced no data.');
  const write = () => {
    if (source.closed) throw new Error('The project closed before the export could be saved.');
    return writeProjectExport(files, { kind: object.type.toLowerCase(), id: objectId, format, data, sidecar });
  };
  const exported = host.withOutputLock ? await host.withOutputLock(project.id, write) : await write();
  return { ...exported, warnings };
}
