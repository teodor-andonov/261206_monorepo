import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { ComputeControl, ObjectSummary, ProjectClient } from '../engine/client.ts'
import { isRecord } from '../tools/project/objects/project.ts'
import { validTableCell, type TableColumn } from '../tools/project/objects/table-controls.ts'

type Reference = { objectId: string; elementId: string }
type Choice = { value: string; label: string }
type Row<T> = { id: string; value: T }
type Save = (value: unknown) => Promise<void>
const createRow = <T,>(value: T): Row<T> => ({ id: crypto.randomUUID(), value })
const emptyReference: Reference = { objectId: '', elementId: '' }
const asReference = (value: unknown): Reference => isRecord(value) ? {
  objectId: typeof value.objectId === 'string' ? value.objectId : '',
  elementId: typeof value.elementId === 'string' ? value.elementId : '',
} : emptyReference

function Choices({ label, options, value, select, disabled }: {
  label: string; options: readonly Choice[]; value: string; select: (value: string) => void; disabled?: boolean
}) {
  return <FieldLabel className="grid w-full min-w-0 gap-1">{label}
    <NativeSelect aria-label={label} className="w-full" value={value} disabled={disabled}
      onChange={event => select(event.target.value)}>
      <NativeSelectOption value="">Unassigned</NativeSelectOption>
      {value && !options.some(option => option.value === value) &&
        <NativeSelectOption value={value}>Unavailable · {value}</NativeSelectOption>}
      {options.map(option => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
    </NativeSelect>
  </FieldLabel>
}

function Commit({ label, value, initial, save, problem }: {
  label: string; value: unknown; initial: unknown; save: Save; problem?: string
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(value) !== JSON.stringify(initial)
  return <>
    {problem && <p className="text-muted-foreground">{problem}</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <Button type="button" size="sm" variant="outline" disabled={!dirty || !!problem || saving}
      onClick={() => {
        setError('')
        setSaving(true)
        void save(value).catch(error => setError(error instanceof Error ? error.message : String(error)))
          .finally(() => setSaving(false))
      }}>Apply {label}</Button>
  </>
}

function Rows<T>({ label, rows, change, create, editor, order = true }: {
  label: string; rows: readonly Row<T>[]; change: (rows: Row<T>[]) => void; create: () => T
  editor: (value: T, change: (next: T) => void, index: number) => ReactNode; order?: boolean
}) {
  function move(index: number, offset: number) {
    const result = [...rows]
    const next = index + offset
    const [row] = result.splice(index, 1)
    result.splice(next, 0, row)
    change(result)
  }
  return <>
    {rows.map((row, index) => <div key={row.id} className="grid min-w-0 gap-2 rounded-lg border p-2">
      {editor(row.value, value => change(rows.map(entry => entry.id === row.id ? { ...entry, value } : entry)), index)}
      <div className="flex flex-wrap gap-1">
        {order && <>
          <Button type="button" size="sm" variant="outline" disabled={index === 0}
            aria-label={`Move ${label} row ${index + 1} up`} onClick={() => move(index, -1)}>Move up</Button>
          <Button type="button" size="sm" variant="outline" disabled={index === rows.length - 1}
            aria-label={`Move ${label} row ${index + 1} down`} onClick={() => move(index, 1)}>Move down</Button>
        </>}
        <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${label} row ${index + 1}`}
          onClick={() => change(rows.filter(entry => entry.id !== row.id))}>Remove</Button>
      </div>
    </div>)}
    <Button type="button" size="sm" variant="outline" onClick={() => change([...rows, createRow(create())])}>Add {label} row</Button>
  </>
}

function ObjectCollection({ control, label, value, objects, save }: {
  control: ComputeControl; label: string; value: unknown; objects: readonly ObjectSummary[]; save: Save
}) {
  const mapped = control.collection === 'map'
  const initial = mapped && isRecord(value) ? Object.entries(value) :
    Array.isArray(value) ? value.map((entry, index): [string, unknown] => [String(index), entry]) : []
  const [rows, change] = useState(() => initial.map(([key, objectId]) =>
    createRow({ key, objectId: typeof objectId === 'string' ? objectId : '' })))
  const pairs = rows.map(({ value: { key, objectId } }) => [key, objectId] as const)
  const problem = rows.some(row => !row.value.objectId || (mapped && !row.value.key.trim())) ? 'Complete each row before applying.' :
    mapped && new Set(rows.map(row => row.value.key)).size < rows.length ? 'Map keys must be unique.' : undefined
  const options = objects.filter(object => !control.objectType || object.type === control.objectType)
    .map(object => ({ value: object.id, label: object.name }))
  return <FieldSet className="min-w-0 rounded-lg border p-2">
    <FieldLegend variant="label">{label}</FieldLegend>
    <Rows label={label} rows={rows} change={change} order={!mapped} create={() => ({ key: '', objectId: '' })}
      editor={(row, update, index) => <>
        {mapped && <FieldLabel className="grid min-w-0 gap-1">Key {index + 1}
          <Input aria-label={`${label} key ${index + 1}`} value={row.key} onChange={event => update({ ...row, key: event.target.value })} />
        </FieldLabel>}
        <Choices label={`${label} Object ${index + 1}`} options={options} value={row.objectId}
          select={objectId => update({ ...row, objectId })} />
      </>} />
    <Commit label={label} value={mapped ? Object.fromEntries(pairs) : pairs.map(([, objectId]) => objectId)}
      initial={value ?? (mapped ? {} : [])} save={save} problem={problem} />
  </FieldSet>
}

function ElementFields({ label, value, update, objects, client }: {
  label: string; value: Reference; update: (value: Reference) => void; objects: readonly ObjectSummary[]; client: ProjectClient
}) {
  const models = objects.filter(object => object.type === 'Model')
  const elements = models.some(object => object.id === value.objectId) ?
    client.inspect(value.objectId, Infinity).elements ?? [] : []
  return <div className="grid min-w-0 gap-2">
    <Choices label={`${label} Model`} options={models.map(object => ({ value: object.id, label: object.name }))}
      value={value.objectId} select={objectId => update({ objectId, elementId: '' })} />
    <Choices label={`${label} Element`} options={elements.map(element => ({ value: element.id, label: element.id }))}
      value={value.elementId} select={elementId => update({ ...value, elementId })} disabled={!value.objectId} />
  </div>
}

function ElementReference({ label, value, objects, client, save }: {
  label: string; value: unknown; objects: readonly ObjectSummary[]; client: ProjectClient; save: Save
}) {
  const [reference, update] = useState(() => asReference(value))
  return <FieldSet className="min-w-0 rounded-lg border p-2">
    <FieldLegend variant="label">{label}</FieldLegend>
    <ElementFields label={label} value={reference} update={update} objects={objects} client={client} />
    <Commit label={label} value={reference.objectId ? reference : null} initial={value ?? null} save={save}
      problem={reference.objectId && !reference.elementId ? 'Choose an Element before applying.' : undefined} />
  </FieldSet>
}

function Selection({ label, value, objects, client, save }: {
  label: string; value: unknown; objects: readonly ObjectSummary[]; client: ProjectClient; save: Save
}) {
  const initial: unknown[] = Array.isArray(value) ? value : []
  const [rows, change] = useState(() => initial.map(reference => createRow(asReference(reference))))
  return <FieldSet className="min-w-0 rounded-lg border p-2">
    <FieldLegend variant="label">{label}</FieldLegend>
    <Rows label={label} rows={rows} change={change} create={() => emptyReference}
      editor={(reference, update, index) => <ElementFields
        label={`${label} ${index + 1}`} value={reference} update={update} objects={objects} client={client} />} />
    <Commit label={label} value={rows.map(row => row.value)} initial={initial} save={save}
      problem={rows.some(({ value }) => !value.objectId || !value.elementId) ? 'Complete each reference before applying.' : undefined} />
  </FieldSet>
}

const kinds = ['text', 'number', 'boolean', 'null', 'list', 'record'] as const
type Kind = typeof kinds[number]
const defaults: Record<Kind, unknown> = { text: '', number: 0, boolean: false, null: null, list: [], record: {} }
const kindOf = (value: unknown): Kind => value == null ? 'null' :
  typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' :
    Array.isArray(value) ? 'list' : isRecord(value) ? 'record' : 'text'

function Cell({ label, value, set, column, disabled }: {
  label: string; value: unknown; set: (value: unknown) => void; column?: TableColumn; disabled: boolean
}) {
  const kind = column?.type ?? kindOf(value)
  const list: unknown[] = Array.isArray(value) ? value : []
  const record = isRecord(value) ? value : {}
  const [newKey, setNewKey] = useState('')
  return <div className="grid min-w-0 gap-1">
    {!column && <Choices label={`${label} type`} options={kinds.map(value => ({ value, label: value }))} value={kind}
      select={type => {
        const next = kinds.find(candidate => candidate === type)
        if (next) set(defaults[next])
      }} />}
    {kind === 'boolean' && <FieldLabel>
      <Checkbox aria-label={label} checked={value === true} disabled={disabled} onCheckedChange={set} />{label}
    </FieldLabel>}
    {(kind === 'text' || kind === 'number') && <FieldLabel className="grid min-w-0 gap-1">{label}
      <Input aria-label={label} type={kind === 'number' ? 'number' : 'text'} step={kind === 'number' ? 'any' : undefined}
        value={typeof value === 'string' || typeof value === 'number' ? value : ''}
        onChange={event => set(kind === 'number' ? event.target.value ? event.target.valueAsNumber : null : event.target.value)} />
    </FieldLabel>}
    {kind === 'list' && <>
      {list.map((item, index) => <div key={index} className="grid min-w-0 gap-1 rounded-md border p-2">
        <Cell label={`${label} item ${index + 1}`} value={item} disabled={disabled}
          set={next => set(list.map((entry, at) => at === index ? next : entry))} />
        <Button type="button" variant="ghost" size="sm"
          onClick={() => set(list.filter((_, at) => at !== index))}>Remove item {index + 1}</Button>
      </div>)}
      <Button type="button" variant="outline" size="sm" onClick={() => set([...list, null])}>Add item</Button>
    </>}
    {kind === 'record' && <>
      {Object.entries(record).map(([key, item]) => <div key={key} className="grid min-w-0 gap-1 rounded-md border p-2">
        <Cell label={`${label} ${key}`} value={item} disabled={disabled} set={next => set({ ...record, [key]: next })} />
        <Button type="button" variant="ghost" size="sm"
          onClick={() => set(Object.fromEntries(Object.entries(record).filter(([name]) => name !== key)))}>Remove {key}</Button>
      </div>)}
      <FieldLabel className="grid min-w-0 gap-1">New property
        <Input value={newKey} onChange={event => setNewKey(event.target.value)} />
      </FieldLabel>
      <Button type="button" variant="outline" size="sm" disabled={!newKey.trim() || Object.hasOwn(record, newKey)}
        onClick={() => { set({ ...record, [newKey]: null }); setNewKey('') }}>Add property</Button>
    </>}
  </div>
}

function TableControl({ label, value, columns = [], save, disabled }: {
  label: string; value: unknown; columns?: readonly TableColumn[]; save: Save; disabled: boolean
}) {
  const initial: Record<string, unknown>[] = Array.isArray(value) ? value.filter(isRecord) : []
  const [rows, change] = useState(() => initial.map(row => createRow(row)))
  const [newColumn, setNewColumn] = useState('')
  const [added, setAdded] = useState<string[]>([])
  const data = rows.map(row => row.value)
  const names = [...new Set([...columns.map(column => column.key), ...added, ...data.flatMap(Object.keys)])]
  const problem = data.some(row => columns.some(column => !validTableCell(column, row[column.key]))) ?
    'Complete the required fields and use the declared column types before applying.' : undefined
  return <FieldSet className="min-w-0 rounded-lg border p-2">
    <FieldLegend variant="label">{label}</FieldLegend>
    <Rows<Record<string, unknown>> label={label} rows={rows} change={change} create={() => ({})}
      editor={(row, update, index) => <>
        <span className="text-xs font-medium">Row {index + 1}</span>
        {names.map(key => {
          const column = columns.find(candidate => candidate.key === key)
          const name = `${column?.label ?? key} row ${index + 1}`
          return <div key={key} className="grid min-w-0 gap-1">
            <Cell label={name} column={column} value={row[key]} disabled={disabled}
              set={next => update({ ...row, [key]: next })} />
            {!column && Object.hasOwn(row, key) &&
              <Button type="button" variant="ghost" size="sm" aria-label={`Clear ${name}`}
                onClick={() => update(Object.fromEntries(Object.entries(row).filter(([field]) => field !== key)))}>Clear field</Button>}
          </div>
        })}
      </>} />
    {!columns.length && <div className="grid gap-1">
      <FieldLabel className="grid min-w-0 gap-1">Column name
        <Input aria-label={`${label} column name`} value={newColumn} onChange={event => setNewColumn(event.target.value)} />
      </FieldLabel>
      <Button type="button" variant="outline" size="sm" disabled={!newColumn.trim() || names.includes(newColumn)}
        onClick={() => { setAdded([...added, newColumn]); setNewColumn('') }}>Add column</Button>
    </div>}
    <Commit label={label} value={data} initial={initial} save={save} problem={problem} />
  </FieldSet>
}

export function ComplexParameter({ control, label, value, objects, client, save, disabled }: {
  control: ComputeControl; label: string; value: unknown; objects: readonly ObjectSummary[]; client: ProjectClient; save: Save
  disabled: boolean
}) {
  if (control.type === 'object') return <ObjectCollection {...{ control, label, value, objects, save }} />
  if (control.type === 'element') return <ElementReference {...{ label, value, objects, client, save }} />
  if (control.type === 'selection') return <Selection {...{ label, value, objects, client, save }} />
  return <TableControl label={label} value={value} columns={control.columns} save={save} disabled={disabled} />
}
