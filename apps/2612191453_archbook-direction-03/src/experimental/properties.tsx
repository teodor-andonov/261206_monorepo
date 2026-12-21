import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { projectUnits, projectUpAxes, type ObjectGroup, type ObjectSummary, type ProjectClient, type ProjectSummary } from '../engine/client.ts'
import { projectGroups } from '../tools/project/objects/groups.ts'
import { isComputeSource } from '../tools/project/objects/project.ts'

type Run = (operation: () => unknown) => void
const fieldClass = 'grid w-full gap-1'
const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

export function ProjectProperties({ client, project, run }: { client: ProjectClient; project: ProjectSummary; run: Run }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const units = projectUnits.find(value => value === text(form, 'units'))
    const upAxis = projectUpAxes.find(value => value === text(form, 'upAxis'))
    if (units && upAxis) run(() => client.editProjectProperties({ name: text(form, 'name'), units, upAxis }))
  }
  return <Collapsible className="rounded-lg border p-2">
    <CollapsibleTrigger render={<Button variant="ghost" size="sm" />}>Project properties</CollapsibleTrigger>
    <CollapsibleContent>
      <form key={JSON.stringify([project.name, project.units, project.upAxis])} onSubmit={submit}
        className="grid items-end gap-3 p-2 sm:grid-cols-[minmax(10rem,2fr)_1fr_1fr_auto]">
        <FieldLabel className={fieldClass}>Project name<Input name="name" defaultValue={project.name} required /></FieldLabel>
        <FieldLabel className={fieldClass}>Units
          <NativeSelect name="units" aria-label="Units" defaultValue={project.units} className="w-full">
            {projectUnits.map(unit => <NativeSelectOption key={unit}>{unit}</NativeSelectOption>)}
          </NativeSelect>
        </FieldLabel>
        <FieldLabel className={fieldClass}>Up axis
          <NativeSelect name="upAxis" aria-label="Up axis" defaultValue={project.upAxis} className="w-full">
            {projectUpAxes.map(axis => <NativeSelectOption key={axis}>{axis}</NativeSelectOption>)}
          </NativeSelect>
        </FieldLabel>
        <Button type="submit" variant="outline" size="sm">Apply project properties</Button>
      </form>
    </CollapsibleContent>
  </Collapsible>
}

type GroupEntry = { group: ObjectGroup; parents: readonly ObjectGroup[] }
const groupPath = ({ group, parents }: GroupEntry) => [...parents, group].map(item => item.name).join(' / ')

function GroupOptions({ entries }: { entries: readonly GroupEntry[] }) {
  return entries.map(entry => <NativeSelectOption key={entry.group.id} value={entry.group.id}>
    {groupPath(entry)}
  </NativeSelectOption>)
}

export function ObjectProperties({ client, object, groups, run }: {
  client: ProjectClient; object: ObjectSummary; groups: readonly ObjectGroup[]; run: Run;
}) {
  const entries = [...projectGroups(groups)]
  const paths = object.type === 'Compute' ? client.sources().filter(({ kind, path }) =>
    kind === 'file' && isComputeSource(path)).map(({ path }) => path) : []
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    run(() => client.editObjectProperties(object.id, {
      name: text(form, 'name'), groupId: text(form, 'groupId') || undefined,
      source: object.type === 'Compute' ? text(form, 'source') : undefined,
    }))
  }
  return <Collapsible className="rounded-lg border p-2">
    <CollapsibleTrigger render={<Button variant="ghost" size="sm" />}>Object properties</CollapsibleTrigger>
    <CollapsibleContent className="space-y-3 p-2">
      <form key={JSON.stringify([object.id, object.name, object.groupId, object.source])} onSubmit={submit} className="grid gap-3">
        <FieldLabel className={fieldClass}>Object name<Input name="name" defaultValue={object.name} required /></FieldLabel>
        <FieldLabel className={fieldClass}>Object group
          <NativeSelect name="groupId" aria-label="Object group" defaultValue={object.groupId ?? ''} className="w-full">
            <NativeSelectOption value="">Ungrouped</NativeSelectOption>
            <GroupOptions entries={entries} />
          </NativeSelect>
        </FieldLabel>
        {object.type === 'Compute' && <FieldLabel className={fieldClass}>Compute source file
          <NativeSelect name="source" aria-label="Compute source file" defaultValue={object.source} className="w-full">
            {object.source && !paths.includes(object.source) && <NativeSelectOption value={object.source}>
              Unavailable · {object.source}
            </NativeSelectOption>}
            {paths.map(path => <NativeSelectOption key={path}>{path}</NativeSelectOption>)}
          </NativeSelect>
        </FieldLabel>}
        <Button type="submit" variant="outline" size="sm" className="justify-self-start">Apply Object properties</Button>
      </form>
      <GroupManagement client={client} object={object} entries={entries} run={run} />
    </CollapsibleContent>
  </Collapsible>
}

function GroupManagement({ client, object, entries, run }: {
  client: ProjectClient; object: ObjectSummary; entries: readonly GroupEntry[]; run: Run;
}) {
  const [editing, setEditing] = useState('')
  const entry = entries.find(({ group }) => group.id === editing)
  const parents = entries.filter(({ group, parents }) =>
    group.id !== editing && parents.every(parent => parent.id !== editing))

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    run(() => {
      const group = client.addGroup(object.type, text(data, 'name'), text(data, 'parent') || undefined)
      form.reset()
      setEditing(group.id)
    })
  }
  function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    run(() => client.editGroup(object.type, editing, text(form, 'name'), text(form, 'parent') || undefined))
  }

  return <Collapsible className="rounded-lg border p-2">
    <CollapsibleTrigger render={<Button variant="ghost" size="sm" />}>Manage {object.type} groups</CollapsibleTrigger>
    <CollapsibleContent className="space-y-4 p-2">
      <form onSubmit={add} className="grid gap-2">
        <FieldLabel className={fieldClass}>New group name<Input name="name" required /></FieldLabel>
        <FieldLabel className={fieldClass}>Parent for new group
          <NativeSelect name="parent" aria-label="Parent for new group" className="w-full">
            <NativeSelectOption value="">Top level</NativeSelectOption>
            <GroupOptions entries={entries} />
          </NativeSelect>
        </FieldLabel>
        <Button type="submit" variant="outline" size="sm" className="justify-self-start">Create group</Button>
      </form>
      {entries.length > 0 && <FieldLabel className={fieldClass}>Group to edit
        <NativeSelect aria-label="Group to edit" value={entry?.group.id ?? ''}
          onChange={event => setEditing(event.target.value)} className="w-full">
          <NativeSelectOption value="">Choose a group</NativeSelectOption>
          <GroupOptions entries={entries} />
        </NativeSelect>
      </FieldLabel>}
      {entry && <form key={JSON.stringify([entry.group.id, entry.group.name, entry.parents.at(-1)?.id])}
        onSubmit={edit} className="grid gap-2">
        <FieldLabel className={fieldClass}>Group name<Input name="name" defaultValue={entry.group.name} required /></FieldLabel>
        <FieldLabel className={fieldClass}>Group parent
          <NativeSelect name="parent" aria-label="Group parent" defaultValue={entry.parents.at(-1)?.id ?? ''} className="w-full">
            <NativeSelectOption value="">Top level</NativeSelectOption>
            <GroupOptions entries={parents} />
          </NativeSelect>
        </FieldLabel>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline" size="sm">Apply group changes</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => run(() => {
            client.removeGroup(object.type, entry.group.id)
            setEditing('')
          })}>Remove group</Button>
        </div>
      </form>}
    </CollapsibleContent>
  </Collapsible>
}
