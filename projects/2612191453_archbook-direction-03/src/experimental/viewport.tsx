import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { CameraSettings, ExportFormat, ModelProperties, ObjectRef, ObjectSummary, ViewSettings } from '../engine/client.ts'
import type { BrowserProject } from './browser.ts'
import { CameraProperties, RenderingProperties } from './view-properties.tsx'

type Renderer = ReturnType<BrowserProject['mount']>
export type DisplayPreview = { objectId: string; computeId: string }

export function Viewport({ client, object, selection, revision, free, hidden, preview, pick, capture, exportFile }: {
  client: BrowserProject
  object?: ObjectSummary
  selection: ObjectRef[]
  revision?: number
  free: ViewSettings
  hidden: readonly string[]
  preview?: DisplayPreview
  pick: (ref: ObjectRef | undefined, extend: boolean) => void
  capture: (id: string, camera: CameraSettings) => void
  exportFile: (id: string, format: ExportFormat) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const renderer = useRef<Renderer | undefined>(undefined)
  const events = useRef({ pick })
  const [issues, setIssues] = useState<readonly string[]>([])
  useEffect(() => { events.current = { pick } }, [pick])
  useEffect(() => {
    if (!host.current) return
    const instance = client.mount(host.current, {
      pick: (reference, extend) => events.current.pick(reference, extend),
      diagnose: setIssues,
    })
    renderer.current = instance
    return () => {
      instance.dispose()
      renderer.current = undefined
    }
  }, [client])
  useEffect(() => {
    let current = true
    void renderer.current?.update({ objectId: object?.id, free, hidden, preview }).catch(error => {
      if (current) setIssues([error instanceof Error ? error.message : String(error)])
    })
    return () => { current = false }
  }, [client, object, free, hidden, preview, revision])
  useEffect(() => renderer.current?.updateSelection(selection), [client, selection])
  const canvas = object?.type === 'Canvas'
  return <section aria-label="Representation" className="grid min-w-0 gap-2 rounded-xl border bg-card p-3">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="mr-auto text-sm font-medium">{object?.name ?? 'Free Model display'}</h3>
      {!canvas && <Button size="sm" variant="outline" onClick={() => renderer.current?.frame()}>Frame model</Button>}
      {object?.type === 'View' && <Button size="sm" variant="outline" onClick={() => {
        const camera = renderer.current?.camera()
        if (camera) capture(object.id, camera)
      }}>Capture camera</Button>}
      {object && client.formats[object.type]?.map(format =>
        <Button key={format} size="sm" variant="outline" onClick={() => exportFile(object.id, format)}>
          Export {format.toUpperCase()}
        </Button>)}
    </div>
    <div ref={host} className="h-[min(52vh,36rem)] min-h-56 overflow-hidden rounded-lg border bg-muted" />
    {!!issues.length && <ul className="text-sm text-muted-foreground">
      {issues.map(issue => <li key={issue}>{issue}</li>)}
    </ul>}
  </section>
}

export function ModelSettings({ models, client, settings, hidden, setHidden, update, saved }: {
  models: readonly ObjectSummary[]
  client: BrowserProject
  settings: ViewSettings
  hidden: readonly string[]
  setHidden: (id: string, hide: boolean) => void
  update: (patch: Partial<ViewSettings>) => void
  saved: boolean
}) {
  function property(id: string, key: keyof ModelProperties, value: string) {
    const properties = { ...settings.properties }
    const model = { ...properties[id] }
    if (value) model[key] = value
    else delete model[key]
    properties[id] = model
    update({ properties })
  }
  return <Collapsible className="rounded-xl border bg-card px-3 py-2">
    <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="justify-start" />}>
      {saved ? 'Saved View settings' : 'Display settings'}
    </CollapsibleTrigger>
    <CollapsibleContent>
    {saved && <div className="my-3 grid gap-4 text-sm">
      <CameraProperties settings={settings.camera ?? {}} update={camera => update({ camera })} />
      <RenderingProperties settings={settings.rendering ?? {}} update={rendering => update({ rendering })} />
    </div>}
    <div className="mt-2 grid gap-2">
      {models.map(model => {
        const included = settings.models.includes(model.id)
        const { schema = {} } = client.inspect(model.id, 0)
        return <FieldSet key={model.id} className="grid gap-2 rounded-lg border px-3 pb-3 text-sm sm:grid-cols-2">
          <FieldLegend className="px-1">{model.name}</FieldLegend>
          {saved && <FieldLabel>
            <Checkbox aria-label="Include in View" checked={included} onCheckedChange={value => update({
              models: value ? [...settings.models, model.id] : settings.models.filter(id => id !== model.id),
            })} />Include in View
          </FieldLabel>}
          {included && <>
            <FieldLabel>
              <Checkbox aria-label="Show temporarily" checked={!hidden.includes(model.id)}
                onCheckedChange={value => setHidden(model.id, !value)} />Show temporarily
            </FieldLabel>
            {(['visibility', 'material'] as const).map(key => {
              const kinds = key === 'visibility' ? ['boolean'] : ['text', 'data']
              const options = Object.entries(schema).filter(([, definition]) =>
                kinds.includes(typeof definition === 'string' ? definition : definition.type))
              const current = settings.properties?.[model.id]?.[key] ?? ''
              return <FieldLabel key={key} className="grid w-full gap-1">
                {key === 'visibility' ? 'Visibility filter' : 'Material property'}
                <NativeSelect className="w-full" value={current}
                  onChange={event => property(model.id, key, event.target.value)}>
                  <NativeSelectOption value="">{key === 'visibility' ? 'Show all Elements' : 'Default material'}</NativeSelectOption>
                  {current && !options.some(([name]) => name === current) && <NativeSelectOption value={current}>Unavailable · {current}</NativeSelectOption>}
                  {options.map(([name, definition]) => <NativeSelectOption key={name} value={name}>
                    {typeof definition === 'string' ? name : definition.label ?? name}
                  </NativeSelectOption>)}
                </NativeSelect>
              </FieldLabel>
            })}
          </>}
        </FieldSet>
      })}
    </div>
    </CollapsibleContent>
  </Collapsible>
}
