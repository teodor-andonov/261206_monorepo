import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { ComputeControl, ObjectRef, ObjectSummary, ProjectClient } from '../engine/client.ts'
import { ComplexParameter } from './compute-collections.tsx'

type Run = (operation: () => Promise<unknown> | void) => void
const labelOf = (control: ComputeControl) => control.label ?? control.key
const isOption = (value: unknown): value is { value: unknown; label?: string } =>
  typeof value === 'object' && value !== null && 'value' in value

function Feedback({ client, id, field, revision }: {
  client: ProjectClient; id: string; field: string; revision: number | undefined
}) {
  const [text, setText] = useState('')
  useEffect(() => {
    let current = true
    if (revision !== undefined) void client.feedback(id, field).then(
      value => { if (current) setText(value) },
      () => { if (current) setText('Unavailable') },
    )
    return () => { current = false }
  }, [client, id, field, revision])
  return <output className="text-muted-foreground">{text}</output>
}

function Parameter({ control, value, objects, paths, set, client, save, disabled }: {
  control: ComputeControl
  value: unknown
  objects: readonly ObjectSummary[]
  paths: readonly string[]
  set: (value: unknown) => void
  save: (value: unknown) => Promise<void>
  client: ProjectClient
  disabled: boolean
}) {
  const label = labelOf(control)
  if (control.type === 'boolean') {
    return <Field orientation="horizontal"><FieldLabel>
      <Checkbox aria-label={label} checked={!!value} disabled={disabled} onCheckedChange={set} />{label}
    </FieldLabel></Field>
  }
  if (control.type === 'options' || control.type === 'file' || (control.type === 'object' && !control.collection)) {
    const options = control.type === 'object'
      ? objects.filter(object => !control.objectType || object.type === control.objectType)
        .map(object => ({ value: object.id, label: object.name }))
      : control.type === 'file' ? paths.filter(path => !control.suffix || path.endsWith(control.suffix))
      : control.options ?? []
    const selected = value == null ? '' : JSON.stringify(value)
    const entries = options.map(option => ({
      key: JSON.stringify(isOption(option) ? option.value : option),
      label: isOption(option) ? option.label ?? String(option.value) : String(option),
    }))
    return <FieldLabel className="grid w-full gap-1">{label}<NativeSelect aria-label={label} className="w-full" value={selected}
      onChange={event => set(event.target.value ? JSON.parse(event.target.value) : null)}>
      <NativeSelectOption value="">Unassigned</NativeSelectOption>
      {selected && !entries.some(entry => entry.key === selected) && <NativeSelectOption value={selected}>Missing · {String(value)}</NativeSelectOption>}
      {entries.map(entry => <NativeSelectOption key={entry.key} value={entry.key}>{entry.label}</NativeSelectOption>)}
    </NativeSelect></FieldLabel>
  }
  if (['object', 'table', 'element', 'selection'].includes(control.type)) {
    return <ComplexParameter key={JSON.stringify(value)} {...{ control, label, value, objects, client, save, disabled }} />
  }
  const text = value == null ? '' : String(value)
  return <FieldLabel className="grid w-full gap-1">{label}
    <Input key={text} defaultValue={text} type={control.type === 'number' ? 'number' : 'text'}
      min={control.min} max={control.max} step={control.step ?? 'any'} onBlur={event => {
        const field = event.currentTarget
        if (field.value !== text && field.reportValidity()) {
          set(control.type === 'number' ? (field.value ? field.valueAsNumber : null) : field.value)
        }
      }} />
  </FieldLabel>
}

export function ComputeInspector({ item, client, objects, selection, run, report }: {
  item: ObjectSummary
  client: ProjectClient
  objects: readonly ObjectSummary[]
  selection: ObjectRef[]
  run: Run
  report: (message: string) => void
}) {
  const controls = client.controls(item.id)
  const evaluation = client.snapshot().evaluation
  const [editing, setEditing] = useState(false)
  const current = evaluation.state === 'ready' && evaluation.revision === evaluation.evaluatedRevision
  const disabled = editing || !current
  async function edit<T>(operation: () => Promise<T>) {
    setEditing(true)
    try {
      return await operation()
    } finally {
      setEditing(false)
    }
  }
  const paths = client.sources().filter(entry => entry.kind === 'file').map(entry => entry.path)
  function field(control: ComputeControl) {
    if (control.type === 'action') return <Button key={control.key} variant="outline" disabled={disabled}
      onClick={() => run(async () => {
        const message = await edit(() => client.action(item.id, control.key, selection))
        if (message) report(message)
      })}>{labelOf(control)}</Button>
    if (control.type === 'feedback') return <div key={control.key} className="grid gap-1">
      <span>{labelOf(control)}</span>
      <Feedback client={client} id={item.id} field={control.key} revision={current ? evaluation.evaluatedRevision : undefined} />
    </div>
    const value = item.config && Object.hasOwn(item.config, control.key) ? item.config[control.key] : control.default
    return <Parameter key={item.id + ':' + control.key} control={control} value={value} paths={paths} objects={objects}
      client={client} disabled={disabled} save={next => edit(() => client.setParameter(item.id, control.key, next))}
      set={next => run(() => edit(() => client.setParameter(item.id, control.key, next)))} />
  }
  function fields(items: readonly ComputeControl[], intent?: 'read' | 'write'): React.ReactNode[] {
    return items.flatMap((control, index) => {
      if (!control.controls) return control.intent === intent ? [field(control)] : []
      const children = fields(control.controls, intent)
      if (!children.length) return []
      return [<FieldSet key={index} className="min-w-0 rounded-lg border p-2">
        <FieldLegend variant="label">{control.label ?? 'Parameters'}</FieldLegend>
        {children}
      </FieldSet>]
    })
  }

  return <div className="grid gap-3 text-sm">
    <div className="flex flex-wrap items-center gap-3">
      <FieldLabel><Checkbox aria-label="Enabled" checked={item.enabled !== false}
        onCheckedChange={value => run(() => client.setComputeState(item.id, 'enabled', value))} />Enabled</FieldLabel>
      <FieldLabel><Checkbox aria-label="Paused" checked={!!item.paused}
        onCheckedChange={value => run(() => client.setComputeState(item.id, 'paused', value))} />Paused</FieldLabel>
      <Button size="sm" variant="outline" onClick={() => run(() => client.evaluate({ computeId: item.id, force: true }))}>
        Recompute
      </Button>
    </div>
    <FieldSet disabled={disabled} className="grid gap-3 disabled:opacity-70">
      {(['read', 'write'] as const).map(intent => {
        const bindings = fields(controls, intent)
        return <FieldSet key={intent} className="rounded-lg border p-3">
          <FieldLegend className="px-1">{intent === 'read' ? 'Inputs' : 'Outputs'}</FieldLegend>
          {bindings.length ? bindings : <span className="text-muted-foreground">None</span>}
        </FieldSet>
      })}
      {fields(controls)}
    </FieldSet>
  </div>
}

export function Participation({ item, client, objects, inspect, run, preview }: {
  item: ObjectSummary
  client: ProjectClient
  objects: readonly ObjectSummary[]
  inspect: (id: string) => void
  run: Run
  preview: (computeId: string) => void
}) {
  if (!item.stack) return null
  const stack = item.stack
  const computes = objects.filter(object => object.type === 'Compute')
  const { evaluation } = client.snapshot()
  return <FieldSet className="grid gap-2 text-sm" disabled={evaluation.state !== 'ready'}>
    <FieldLegend variant="label" className="mb-2">Compute order</FieldLegend>
    {stack.map((id, index) => <div key={id} className="flex flex-wrap items-center gap-1">
      <Button size="sm" variant="ghost" onClick={() => inspect(id)}>{computes.find(compute => compute.id === id)?.name ?? id}</Button>
      <Button size="sm" variant="outline" aria-label={`Move stage ${index + 1} up`} disabled={index === 0}
        onClick={() => run(() => client.reorder(item.id, index, -1))}>↑</Button>
      <Button size="sm" variant="outline" aria-label={`Move stage ${index + 1} down`} disabled={index === stack.length - 1}
        onClick={() => run(() => client.reorder(item.id, index, 1))}>↓</Button>
      <Button size="sm" variant="ghost" onClick={() => run(() => client.unbind(id, item.id))}>Remove</Button>
      <Button size="sm" variant="ghost" onClick={() => preview(id)}>Preview stage</Button>
    </div>)}
    {!!computes.length && <FieldLabel className="grid w-full gap-1">Bind a Compute
      <NativeSelect className="w-full" value="" onChange={event => run(() => client.bind(event.target.value, item.id))}>
        <NativeSelectOption value="">Choose a Compute</NativeSelectOption>
        {computes.filter(compute => !stack.includes(compute.id)).map(compute =>
          <NativeSelectOption key={compute.id} value={compute.id}>{compute.name}</NativeSelectOption>)}
      </NativeSelect>
    </FieldLabel>}
  </FieldSet>
}
