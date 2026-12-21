import type { FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { CameraSettings, ViewSettings } from '../engine/client.ts'

const coordinates = ['X', 'Y', 'Z']
const vectors = [['direction', 'Direction'], ['up', 'Up'], ['target', 'Target']] as const
const scalars = [
  { key: 'scale', label: 'Orthographic height', min: 0 },
  { key: 'distance', label: 'Camera distance', min: 0 },
  { key: 'fov', label: 'Vertical field of view', min: 0, max: 180 },
] as const
const fieldClass = 'grid w-full gap-1'

function optionalNumber(form: FormData, name: string) {
  const raw = form.get(name)
  return typeof raw === 'string' && raw.trim() ? Number(raw) : undefined
}

function optionalVector(form: FormData, key: string, labels: string[]) {
  const vector = labels.map((_, index) => optionalNumber(form, key + index))
  if (vector.every(value => value === undefined)) return undefined
  return vector.map(value => value ?? NaN)
}

export function CameraProperties({ settings, update }: { settings: CameraSettings; update: (value: CameraSettings) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    update({
      projection: form.get('projection') === 'perspective' ? 'perspective' :
        form.get('projection') === 'orthographic' ? 'orthographic' : undefined,
      direction: optionalVector(form, 'direction', coordinates),
      up: optionalVector(form, 'up', coordinates),
      target: optionalVector(form, 'target', coordinates),
      clip: optionalVector(form, 'clip', ['Near', 'Far']),
      scale: optionalNumber(form, 'scale'),
      distance: optionalNumber(form, 'distance'),
      fov: optionalNumber(form, 'fov'),
    })
  }
  return <form key={JSON.stringify(settings)} onSubmit={submit} className="grid gap-3">
    <FieldSet>
      <FieldLegend>Camera</FieldLegend>
      <FieldLabel className={fieldClass}>Projection
        <NativeSelect name="projection" aria-label="Projection" defaultValue={settings.projection ?? ''} className="w-full">
          <NativeSelectOption value="">Automatic</NativeSelectOption>
          <NativeSelectOption value="orthographic">Orthographic</NativeSelectOption>
          <NativeSelectOption value="perspective">Perspective</NativeSelectOption>
        </NativeSelect>
      </FieldLabel>
      {vectors.map(([key, label]) => <FieldSet key={key} className="grid grid-cols-3 gap-2">
        <FieldLegend variant="label">{label}</FieldLegend>
        {coordinates.map((coordinate, index) => <FieldLabel key={coordinate} className={fieldClass}>
          {coordinate}<Input type="number" name={key + index} step="any" aria-label={label + ' ' + coordinate}
            defaultValue={settings[key]?.[index]} />
        </FieldLabel>)}
      </FieldSet>)}
      <div className="grid gap-2 sm:grid-cols-3">
        {scalars.map(({ key, label, min, ...limits }) => <FieldLabel key={key} className={fieldClass}>
          {label}<Input type="number" name={key} step="any" defaultValue={settings[key]} min={min}
            max={'max' in limits ? limits.max : undefined} />
        </FieldLabel>)}
      </div>
      <FieldSet className="grid grid-cols-2 gap-2">
        <FieldLegend variant="label">Clipping interval</FieldLegend>
        {['Near', 'Far'].map((label, index) => <FieldLabel key={label} className={fieldClass}>
          {label}<Input type="number" name={'clip' + index} aria-label={label + ' clip'} step="any" min={0}
            defaultValue={settings.clip?.[index]} />
        </FieldLabel>)}
      </FieldSet>
    </FieldSet>
    <Button type="submit" variant="outline" size="sm" className="justify-self-start">Apply camera</Button>
  </form>
}

type Rendering = NonNullable<ViewSettings['rendering']>

export function RenderingProperties({ settings, update }: { settings: Rendering; update: (value: Rendering) => void }) {
  return <FieldSet className="grid items-end gap-2 sm:grid-cols-2">
    <FieldLegend>Rendering</FieldLegend>
    {([
      ['defaultColor', 'Default material', '#808080'],
      ['background', 'Background', '#f2f2f2'],
    ] as const).map(([key, label, fallback]) => <div key={key} className="flex flex-wrap items-end gap-2">
      <FieldLabel className="grid gap-1">{label}
        <Input className="w-12 px-1.5" type="color" value={settings[key] ?? fallback}
          onChange={event => update({ ...settings, [key]: event.target.value })} />
      </FieldLabel>
      {settings[key] !== undefined && <Button variant="ghost" size="sm" onClick={() => {
        const next = { ...settings }
        delete next[key]
        update(next)
      }}>Reset {label.toLowerCase()}</Button>}
    </div>)}
    <FieldLabel className={fieldClass}>Default opacity
      <Input key={settings.defaultOpacity ?? 'default'} type="number" defaultValue={settings.defaultOpacity}
        min={0} max={1} step="any" placeholder="1" onBlur={event => {
          const field = event.currentTarget
          if (!field.reportValidity()) return
          if (!field.value) {
            const next = { ...settings }
            delete next.defaultOpacity
            if (settings.defaultOpacity !== undefined) update(next)
          } else if (field.valueAsNumber !== settings.defaultOpacity) {
            update({ ...settings, defaultOpacity: field.valueAsNumber })
          }
        }} />
    </FieldLabel>
    <div className="flex flex-wrap gap-3">
      {(['faces', 'edges'] as const).map(flag => <FieldLabel className="capitalize" key={flag}>
        <Checkbox aria-label={flag} checked={settings[flag] ?? true}
          onCheckedChange={value => update({ ...settings, [flag]: value })} />{flag}
      </FieldLabel>)}
    </div>
  </FieldSet>
}
