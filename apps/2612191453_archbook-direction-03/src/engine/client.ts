import { evaluateProject, inspectObject, inspectProject, readEvaluationArgs, readInspectionArgs, type Inspection } from './inspection.ts'
import { exportObject, objectFormats, readExportArgs, type ExportFormat, type ExportHost } from './exports.ts'
import { isTableColumns, type TableColumn } from '../tools/project/objects/table-controls.ts'
import type { openProjectSession } from './project-session.ts'
import { addProjectGroup, editProjectGroup, removeProjectGroup } from '../tools/project/objects/groups.ts'

type Session = Awaited<ReturnType<typeof openProjectSession>>

import { isComputeSource, isRecord, objectTypes, type ObjectType, type Project } from '../tools/project/objects/project.ts'
export type { ObjectType } from '../tools/project/objects/project.ts'
export { projectUnits, projectUpAxes } from '../tools/project/objects/project.ts'
export type { ExportFormat } from './exports.ts'
export type ObjectSummary = Readonly<{
  id: string
  name: string
  type: ObjectType
  groupId?: string
  source?: string
  view?: ViewSettings
  config?: Record<string, unknown>
  stack?: readonly string[]
  enabled?: boolean
  paused?: boolean
}>
export type ObjectGroup = Readonly<{ id: string; name: string; children?: readonly ObjectGroup[] }>
export type CameraSettings = Readonly<{
  projection?: 'orthographic' | 'perspective'
  target?: readonly number[]
  direction?: readonly number[]
  up?: readonly number[]
  clip?: readonly number[]
  scale?: number
  distance?: number
  fov?: number
}>
export type ModelProperties = Readonly<{ material?: string; visibility?: string }>
export type ViewSettings = Readonly<{
  models: readonly string[]
  properties?: Record<string, ModelProperties>
  camera?: CameraSettings
  rendering?: { faces?: boolean; edges?: boolean; background?: string; defaultColor?: string; defaultOpacity?: number }
}>
export type ProjectSummary = Readonly<{
  id: string
  name: string
  units: Project['units']
  upAxis: Project['upAxis']
  objects: readonly ObjectSummary[]
  groups?: Partial<Record<ObjectType, readonly ObjectGroup[] | null>>
}>
export type Evaluation = Readonly<{
  state: 'evaluating' | 'ready' | 'error'
  revision: number
  evaluatedRevision?: number
  computeId?: string
  error?: string
}>

export type { Inspection } from './inspection.ts'

export type ObjectRef = { objectId: string; elementId?: string }
export type ComputeControl = Readonly<{
  key: string
  label?: string
  type: string
  intent?: 'read' | 'write'
  objectType?: ObjectType
  collection?: 'list' | 'map'
  controls?: readonly ComputeControl[]
  default?: unknown
  min?: number
  max?: number
  step?: number
  suffix?: string
  options?: readonly unknown[]
  columns?: readonly TableColumn[]
}>

function readControl(value: unknown): ComputeControl {
  if (!isRecord(value) || typeof value.type !== 'string' ||
      (value.type !== 'group' && typeof value.key !== 'string')) {
    throw new Error('Invalid Compute control.');
  }
  return {
    key: typeof value.key === 'string' ? value.key : '',
    type: value.type,
    label: typeof value.label === 'string' ? value.label : undefined,
    intent: value.intent === 'read' || value.intent === 'write' ? value.intent : undefined,
    objectType: objectTypes.find(type => type === value.objectType),
    collection: value.collection === 'list' || value.collection === 'map' ? value.collection : undefined,
    controls: Array.isArray(value.controls) ? value.controls.map(readControl) : undefined,
    default: value.default,
    min: typeof value.min === 'number' ? value.min : undefined,
    max: typeof value.max === 'number' ? value.max : undefined,
    step: typeof value.step === 'number' ? value.step : undefined,
    suffix: typeof value.suffix === 'string' ? value.suffix : undefined,
    options: Array.isArray(value.options) ? value.options : undefined,
    columns: isTableColumns(value.columns) ? value.columns : undefined,
  }
}

export function projectClient(session: Session, exportHost: ExportHost = {}) {
  const dirty = () => session.drafts.entries()
  return {
    snapshot: () => ({
      project: inspectProject(session),
      evaluation: session.evaluation,
    }),
    inspect(objectId: string, limit?: number): Inspection {
      const args = readInspectionArgs({ objectId, limit })
      return inspectObject(session, args.objectId, args.limit)
    },
    controls: (id: string): readonly ComputeControl[] => session.latest?.controls.get(id)?.map(readControl) ?? [],
    stale: (id: string): boolean => session.latest?.staleObjects.has(id) ?? false,
    sources: (): readonly { path: string; kind: 'file' | 'directory' }[] => session.tree,
    readSource: (path: string): string | undefined => session.readSource(path),
    editSource(path: string, text: string) {
      session.drafts.edit(session.sourceDraft(path), text);
    },
    dirtyPaths: (): readonly string[] => dirty().map(entry => entry.path),
    draftError: (path: string): string | undefined => session.drafts.get(path)?.error,
    async save(path?: string) {
      await session.save(dirty().filter(entry => path === undefined || entry.path === path));
    },
    async reload(path: string) {
      const entry = session.drafts.get(path);
      if (entry) await session.drafts.discard(entry);
      await session.refresh();
    },
    async discardDrafts() {
      for (const entry of dirty()) await session.drafts.discard(entry);
      await session.refresh();
    },
    hasDrafts: () => dirty().length > 0,
    refresh: session.refresh,
    async setParameter(id: string, key: string, value: unknown) {
      const compute = inspectObject(session, id, 0).object;
      if (compute.type !== 'Compute') throw new Error('Compute is no longer available.')
      await session.workerEdit('editConfig', id, { ...compute.config, [key]: value });
    },
    setComputeState(id: string, key: 'enabled' | 'paused', value: boolean) {
      session.editProject((project: Project) => {
        const object = project.objects.find(item => item.id === id && item.type === 'Compute')
        if (!object) throw new Error('Compute is no longer available.')
        Object.assign(object, { [key]: value })
      });
    },
    bind: (computeId: string, id: string) => session.workerEdit('bindObject', computeId, id),
    reorder: (id: string, index: number, offset: -1 | 1) => session.workerEdit('reorderParticipation', id, index, offset),
    unbind: (computeId: string, id: string) => session.workerEdit('removeParticipation', computeId, id),
    register: (type: ObjectType, name: string, path?: string): ObjectSummary => session.register(type, name, path),
    editProjectProperties(properties: Pick<Project, 'name' | 'units' | 'upAxis'>) {
      session.editProject(project => {
        const { name, units, upAxis } = properties
        Object.assign(project, { name: name.trim(), units, upAxis })
      })
    },
    editObjectProperties(id: string, { name, groupId, source }: { name: string; groupId?: string; source?: string }) {
      session.editProject(project => {
        const object = project.objects.find(candidate => candidate.id === id)
        if (!object) throw new Error('Object is no longer available.')
        object.name = name.trim()
        if (groupId === undefined) delete object.groupId
        else object.groupId = groupId
        if (source !== undefined) {
          if (object.type !== 'Compute' || !isComputeSource(source) ||
            (source !== object.source && session.readSource(source) === undefined)) {
            throw new Error('Choose an existing TypeScript or JavaScript source.')
          }
          object.source = source
        }
      })
    },
    addGroup: (type: ObjectType, name: string, parentId?: string) =>
      session.editProject(project => addProjectGroup(project, type, name.trim(), parentId)),
    editGroup: (type: ObjectType, id: string, name: string, parentId?: string) =>
      session.editProject(project => editProjectGroup(project, type, id, name.trim(), parentId)),
    removeGroup: (type: ObjectType, id: string) => session.editProject(project => removeProjectGroup(project, type, id)),
    editView(id: string, patch: Partial<ViewSettings>) {
      session.editProject((project: Project) => {
        const object = project.objects.find(item => item.id === id && item.type === 'View')
        if (object?.type !== 'View') throw new Error('View is no longer available.')
        Object.assign(object.view, patch)
      })
    },
    action: (id: string, key: string, selection: ObjectRef[]): Promise<string | undefined> => session.action(id, key, selection),
    feedback: (id: string, key: string): Promise<string> => session.runtime.feedback(id, key),
    evaluate: (options: { computeId?: string; force?: boolean } = {}) =>
      evaluateProject(session, readEvaluationArgs(options)),
    formats: objectFormats,
    async export(objectId: string, format: ExportFormat, dpi?: number) {
      const args = readExportArgs({ objectId, format, dpi })
      return exportObject(session, exportHost, args.objectId, args.format, args.dpi)
    },
    close: () => session.close(),
  }
}

export type ProjectClient = ReturnType<typeof projectClient>
