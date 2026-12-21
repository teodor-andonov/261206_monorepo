import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { Command as CommandIcon, FolderOpen, FolderPlus, Moon, Sun } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { ModelProperties, ObjectRef, ObjectType, ViewSettings } from '../engine/client.ts'
import { isComputeSource, objectTypes } from '../tools/project/objects/project.ts'
import { chooseFolder, copySample, createProject, openDemoFiles, openProject, saveDemoFiles, type BrowserProject } from './browser.ts'
import { Commands, type Command } from './commands.tsx'
import { Explorer } from './explorer.tsx'
import { ComputeInspector, Participation } from './compute.tsx'
import { Elements } from './elements.tsx'
import { ObjectProperties, ProjectProperties } from './properties.tsx'
import { ModelSettings, Viewport, type DisplayPreview } from './viewport.tsx'
import './theme.css'

const SourceEditor = lazy(() => import('./source-editor.tsx').then(({ SourceEditor }) => ({ default: SourceEditor })))

type Folder = Awaited<ReturnType<typeof chooseFolder>>
type Confirmation = {
  title: string
  description: string
  action: string
  destructive?: boolean
  run: () => unknown
}

function App() {
  const active = useRef<BrowserProject | undefined>(undefined)
  const demo = useRef<Folder['files'] | undefined>(undefined)
  const [, setVersion] = useState(0)
  const [selected, select] = useState<string>()
  const [representation, setRepresentation] = useState<string>()
  const [preview, setPreview] = useState<DisplayPreview>()
  const [hidden, setHidden] = useState<string[]>([])
  const [freeProperties, setFreeProperties] = useState<Record<string, ModelProperties>>({})
  const [sourcePath, setSourcePath] = useState<string>()
  const [selection, setSelection] = useState<ObjectRef[]>([])
  const [newObject, setNewObject] = useState(false)
  const [newType, setNewType] = useState<ObjectType>('Model')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingFolder, setPendingFolder] = useState<Folder>()
  const [commandsOpen, setCommandsOpen] = useState(false)
  const [demoPickerOpen, setDemoPickerOpen] = useState(false)
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const commandTrigger = useRef<HTMLButtonElement>(null)
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('archbook-experimental-theme')
    return saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  })
  const client = active.current
  const snapshot = client?.snapshot()
  const object = snapshot?.project.objects.find(candidate => candidate.id === selected)
  const representationObject = snapshot?.project.objects.find(candidate => candidate.id === representation)
  const evaluated = snapshot?.evaluation.evaluatedRevision
  const detail = useMemo(() => object && client?.inspect(object.id, Infinity), [client, object, evaluated])
  const computeSource = detail?.object.type === 'Compute' ? detail.object.source : undefined
  const models = useMemo(() => snapshot?.project.objects.filter(item => item.type === 'Model') ?? [],
    [snapshot?.project.objects])
  const free = useMemo<ViewSettings>(() => ({
    models: representationObject?.type === 'Model' ? [representationObject.id] : models.map(model => model.id),
    properties: freeProperties,
  }), [models, representationObject, freeProperties])
  const displaySettings = representationObject?.type === 'View' ? representationObject.view : free
  const source = sourcePath && client?.readSource(sourcePath)
  const dirty = client?.dirtyPaths() ?? []

  useEffect(() => () => active.current?.close(), [])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('archbook-experimental-theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandsOpen(value => !value)
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && active.current) {
        event.preventDefault()
        void active.current.save().catch(error => setMessage(error.message))
      }
    }
    function protectDrafts(event: BeforeUnloadEvent) {
      if (active.current?.hasDrafts() || demo.current) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('keydown', shortcut)
    window.addEventListener('beforeunload', protectDrafts)
    return () => {
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('beforeunload', protectDrafts)
    }
  }, [])

  function report(error: unknown) {
    if (!(error instanceof Error && error.name === 'AbortError')) {
      setMessage(error instanceof Error ? error.message : String(error))
    }
  }

  function run(operation: () => unknown) {
    setMessage('')
    setNotice('')
    try {
      void Promise.resolve(operation()).catch(report)
    } catch (error) {
      report(error)
    }
  }

  async function useFolder(files: Folder['files'], inMemory = false) {
    const next = await openProject(files, () => setVersion(value => value + 1), setMessage)
    if (active.current?.hasDrafts()) {
      next.close()
      throw new Error('Resolve unsaved changes before switching projects.')
    }
    active.current?.close()
    active.current = next
    demo.current = inMemory ? files : undefined
    setSourcePath(undefined)
    setRepresentation(undefined)
    setHidden([])
    setFreeProperties({})
    setPreview(undefined)
    setSelection([])
    select(undefined)
  }

  function canSwitchProject() {
    if (active.current?.hasDrafts()) {
      setMessage('Save or discard changes before switching projects.')
      return false
    }
    return !demo.current || window.confirm('Leave the in-memory demo? Use Save demo to folder to keep your work.')
  }

  async function openDemo(local: boolean) {
    setDemoPickerOpen(false)
    if (!canSwitchProject()) return
    setBusy(true)
    setMessage('')
    setNotice('')
    try {
      const folder = local ? await chooseFolder() : undefined
      await useFolder(await openDemoFiles(folder?.files), true)
    } catch (error) {
      report(error)
    } finally {
      setBusy(false)
    }
  }

  async function saveDemo() {
    const source = demo.current
    if (!source || !client) return
    setBusy(true)
    setMessage('')
    try {
      const target = await chooseFolder()
      if (client.hasDrafts()) await client.save()
      if (client.hasDrafts()) throw new Error('Resolve drafts before saving the demo.')
      await saveDemoFiles(source, target.files)
      if (client.hasDrafts()) {
        setNotice('Demo copied. Later drafts are still in memory.')
        return
      }
      await useFolder(target.files)
      setNotice('Demo saved to ' + target.name)
    } catch (error) {
      report(error)
    } finally {
      setBusy(false)
    }
  }

  async function open(mode: 'open' | 'sample' | 'new') {
    if (!canSwitchProject()) return
    setBusy(true)
    setMessage('')
    setNotice('')
    try {
      const folder = await chooseFolder()
      if (mode === 'new') {
        setPendingFolder(folder)
        return
      }
      if (mode === 'open') {
        setConfirmation({
          title: 'Open project',
          description: 'Archbook will evaluate the Compute modules in this folder.',
          action: 'Open and evaluate',
          async run() {
            setBusy(true)
            try { await useFolder(folder.files) }
            finally { setBusy(false) }
          },
        })
        return
      }
      await copySample(folder.files)
      await useFolder(folder.files)
    } catch (error) {
      report(error)
    } finally {
      setBusy(false)
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pendingFolder) return
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    if (!name) return
    setBusy(true)
    setMessage('')
    setPendingFolder(undefined)
    try {
      await createProject(pendingFolder.files, name)
      await useFolder(pendingFolder.files)
    } catch (error) {
      report(error)
    } finally {
      setBusy(false)
    }
  }

  function inspect(id: string) {
    setSourcePath(undefined)
    select(id)
  }

  function activate(id: string | undefined) {
    setRepresentation(id)
    setHidden([])
    setPreview(undefined)
  }

  function pick(reference: ObjectRef | undefined, extend: boolean) {
    if (reference) inspect(reference.objectId)
    setSelection(previous => {
      if (!reference) return []
      const selected = previous.some(ref => ref.objectId === reference.objectId && ref.elementId === reference.elementId)
      if (!extend) return [reference]
      return selected ? previous.filter(ref => ref.objectId !== reference.objectId || ref.elementId !== reference.elementId)
        : [...previous, reference]
    })
  }

  function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    if (!client || !name) return
    run(() => {
      const item = client.register(newType, name, String(form.get('script') ?? '') || undefined)
      inspect(item.id)
      setNewObject(false)
    })
  }

  const commands: Command[] = [
    ...(busy ? [] : [
      { label: 'Open project', run: () => void open('open') },
      { label: 'New project', run: () => void open('new') },
      { label: 'Open demo', run: () => setDemoPickerOpen(true) },
      { label: 'Copy curved facade', run: () => void open('sample') },
      ...(demo.current ? [{ label: 'Save demo to folder', run: () => void saveDemo() }] : []),
    ]),
    { label: dark ? 'Switch to light theme' : 'Switch to dark theme', run: () => setDark(!dark) },
    ...(client ? [
      { label: 'Add Object', run: () => setNewObject(true) },
      { label: 'Recompute project', run: () => run(() => client.evaluate({ force: true })) },
      { label: 'Refresh source files', run: () => run(() => client.refresh()) },
      { label: 'Show all Models', run: () => activate('') },
    ] : []),
    ...(client && dirty.length ? [{
      label: 'Discard all drafts',
      run: () => setConfirmation({
        title: 'Discard all drafts',
        description: 'Unsaved project changes will be lost.',
        action: 'Discard drafts',
        destructive: true,
        run: () => client.discardDrafts(),
      }),
    }] : []),
    ...(snapshot?.project.objects.map(item => ({
      label: `Inspect ${item.name} (${item.type}, ${item.id})`,
      run: () => inspect(item.id),
    })) ?? []),
  ]

  return <div className="min-h-dvh bg-muted/40">
    <header className="border-b bg-background">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
        <h1 className="mr-auto text-lg font-semibold">Archbook</h1>
        <Button variant="ghost" size="icon" aria-label={dark ? 'Light theme' : 'Dark theme'} onClick={() => setDark(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </Button>
        <Button ref={commandTrigger} variant="outline" size="icon" title="Commands (Ctrl+K or Command+K)" aria-label="Commands"
          onClick={() => setCommandsOpen(true)}><CommandIcon /></Button>
        {!!dirty.length && <Button variant="outline" title={dirty.join(', ')} onClick={() => run(() => client?.save())}>Save changes</Button>}
        <Button variant="outline" disabled={busy} onClick={() => void open('new')}><FolderPlus /> New project</Button>
        <Button disabled={busy} onClick={() => void open('open')}><FolderOpen /> Open project</Button>
      </div>
    </header>
    <Commands open={commandsOpen} setOpen={setCommandsOpen} commands={commands} trigger={commandTrigger} />
    <Dialog open={demoPickerOpen} onOpenChange={setDemoPickerOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Open demo</DialogTitle>
          <DialogDescription>Open an editable copy in browser memory. Save to a folder to keep your work.</DialogDescription>
        </DialogHeader>
        <Button onClick={() => void openDemo(false)}>Curved facade</Button>
        <Button variant="outline" onClick={() => void openDemo(true)}>Choose a local demo folder…</Button>
      </DialogContent>
    </Dialog>
    <AlertDialog open={!!confirmation} onOpenChange={open => { if (!open) setConfirmation(undefined) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{confirmation?.title}</AlertDialogTitle>
          <AlertDialogDescription>{confirmation?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant={confirmation?.destructive ? 'destructive' : 'default'} onClick={() => {
            if (!confirmation) return
            setConfirmation(undefined)
            run(confirmation.run)
          }}>{confirmation?.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <Dialog open={!!pendingFolder} onOpenChange={open => { if (!open) setPendingFolder(undefined) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
          <DialogDescription>Create a portable Archbook project in the selected empty folder.</DialogDescription>
        </DialogHeader>
        <form onSubmit={event => void create(event)} className="grid gap-3">
          <FieldLabel className="grid w-full gap-1.5">Project name<Input name="name" required defaultValue={pendingFolder?.name} /></FieldLabel>
          <Button type="submit" disabled={busy}>Create project</Button>
        </form>
      </DialogContent>
    </Dialog>
    <Dialog open={newObject} onOpenChange={setNewObject}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Object</DialogTitle>
          <DialogDescription>Register a new Object in the project source.</DialogDescription>
        </DialogHeader>
        <form onSubmit={register} className="grid gap-3">
          <FieldLabel className="grid w-full gap-1">Object type<NativeSelect className="w-full" value={newType}
            onChange={event => {
              const type = objectTypes.find(type => type === event.target.value)
              if (type) setNewType(type)
            }}>
            {objectTypes.map(type => <NativeSelectOption key={type}>{type}</NativeSelectOption>)}
          </NativeSelect></FieldLabel>
          <FieldLabel className="grid w-full gap-1">Name<Input name="name" required /></FieldLabel>
          {newType === 'Compute' && <FieldLabel className="grid w-full gap-1">Compute source
            <NativeSelect name="script" className="w-full">
              <NativeSelectOption value="">Create a TypeScript source file</NativeSelectOption>
              {client?.sources().filter(entry => entry.kind === 'file' && isComputeSource(entry.path)).map(({ path }) =>
                <NativeSelectOption key={path}>{path}</NativeSelectOption>)}
            </NativeSelect>
          </FieldLabel>}
          <Button type="submit">Register Object</Button>
        </form>
      </DialogContent>
    </Dialog>
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      {message && <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>}
      {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
      {!(snapshot && client) ? <Card className="max-w-lg">
        <CardHeader><CardTitle>Open an Archbook project</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Button disabled={busy} onClick={() => setDemoPickerOpen(true)}>Open demo</Button>
          <Button variant="outline" disabled={busy} onClick={() => void open('sample')}>Copy curved facade</Button>
        </CardContent>
      </Card> :
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-semibold">{snapshot.project.name}</h2>
            {demo.current && <Badge variant="outline">In memory</Badge>}
            <Badge variant="secondary" role="status">
              {snapshot.evaluation.state === 'ready' ? 'Evaluated' : snapshot.evaluation.state === 'error' ? 'Evaluation error' : 'Evaluating'}
            </Badge>
            <span className="text-sm text-muted-foreground">{snapshot.project.units} · {snapshot.project.upAxis} up</span>
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => setNewObject(true)}>Add Object</Button>
          </div>
          <ProjectProperties key={snapshot.project.id} project={snapshot.project} client={client} run={run} />
          <div className="grid items-start gap-4 md:grid-cols-[17rem_minmax(0,1fr)]">
            <Explorer key={snapshot.project.id} project={snapshot.project} client={client} selected={selected} select={inspect}
              sourcePath={sourcePath} openSource={setSourcePath} />
            <section className="grid min-w-0 gap-4" aria-label="Workspace">
              {representation !== undefined && <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto text-sm">Active representation · {representationObject?.name ?? 'Free Model display'}</span>
                  {preview && <Button variant="secondary" size="sm" onClick={() => setPreview(undefined)}>Exit stage preview</Button>}
                  {selection.length > 0 && <Button variant="outline" size="sm" onClick={() => setSelection([])}>Clear selection</Button>}
                  <Button variant="outline" size="sm" onClick={() => activate('')}>All Models</Button>
                  <Button variant="outline" size="sm" onClick={() => activate(undefined)}>Close representation</Button>
                </div>
                <Viewport key={snapshot.project.id + ':' + snapshot.project.upAxis} client={client} object={representationObject} free={free} hidden={hidden}
                  preview={preview} revision={evaluated} selection={selection} pick={pick}
                  capture={(id, camera) => run(() => client.editView(id, { camera }))}
                  exportFile={(id, format) => run(async () => {
                    const result = await client.export(id, format)
                    setNotice([result.artifacts.join(', '), ...result.warnings].join(' · '))
                  })} />
                {representationObject?.type !== 'Canvas' && <ModelSettings settings={displaySettings} models={models} client={client}
                  hidden={hidden} saved={representationObject?.type === 'View'}
                  setHidden={(id, hide) => setHidden(previous => hide ? [...previous, id] : previous.filter(item => item !== id))}
                  update={patch => {
                    if (representationObject?.type === 'View') run(() => client.editView(representationObject.id, patch))
                    else if (patch.properties) setFreeProperties(patch.properties)
                  }} />}
              </>}
              {sourcePath ? <Card>
                <CardHeader><CardTitle className="break-all">{sourcePath}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSourcePath(undefined)}>Close source</Button>
                    <Button size="sm" variant="outline" disabled={!dirty.includes(sourcePath)}
                      onClick={() => run(() => client.save(sourcePath))}>Save source</Button>
                    <Button size="sm" variant="outline" onClick={() => {
                      if (!dirty.includes(sourcePath)) run(() => client.reload(sourcePath))
                      else setConfirmation({
                        title: 'Reload source',
                        description: 'The unsaved source draft will be discarded and replaced with the file on disk.',
                        action: 'Discard and reload',
                        destructive: true,
                        run: () => client.reload(sourcePath),
                      })
                    }}>Reload source</Button>
                  </div>
                  {client.draftError(sourcePath) && <Alert variant="destructive">
                    <AlertDescription>{client.draftError(sourcePath)}</AlertDescription>
                  </Alert>}
                  {source === undefined ? <p>This source has no text preview.</p> :
                    <Suspense fallback={<p role="status">Loading source editor…</p>}>
                    <SourceEditor key={sourcePath} path={sourcePath} text={source}
                      revision={snapshot.evaluation.revision}
                      projectSources={() => [...new Set([...client.sources().map(entry => entry.path), ...dirty])]
                        .filter(path => isComputeSource(path) || path.endsWith('.d.ts'))
                        .flatMap(path => {
                          const text = client.readSource(path)
                          return text === undefined ? [] : [{ path, text }]
                        })}
                      onEdit={text => client.editSource(sourcePath, text)} />
                    </Suspense>}
                </CardContent>
              </Card> : detail ? <Card>
                <CardHeader><CardTitle>{detail.object.name}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <p className="mb-3 text-sm text-muted-foreground">
                    {detail.object.type}{detail.elementCount !== undefined && ` · ${detail.elementCount} Elements`}
                    {detail.stage && ` · ${detail.stage.state}`}
                    {client.stale(detail.object.id) && ' · Last available results'}
                  </p>
                  {detail.stage?.message && <p>{detail.stage.message}</p>}
                  <ObjectProperties key={detail.object.id} client={client} object={detail.object}
                    groups={snapshot.project.groups?.[detail.object.type] ?? []} run={run} />
                  {computeSource && <Button size="sm" variant="outline"
                    onClick={() => setSourcePath(computeSource)}>Open Compute source</Button>}
                  {detail.object.type === 'Compute' && <ComputeInspector key={detail.object.id} item={detail.object}
                    client={client} objects={snapshot.project.objects} selection={selection} run={run} report={setMessage} />}
                  <Participation item={detail.object} client={client} objects={snapshot.project.objects} inspect={inspect} run={run}
                    preview={computeId => {
                      activate(detail.object.id)
                      setPreview({ objectId: detail.object.id, computeId })
                    }} />
                  {detail.stage && <Collapsible className="rounded-lg border p-2 text-sm">
                    <CollapsibleTrigger render={<Button variant="ghost" size="sm" />}>Object relationships</CollapsibleTrigger>
                    <CollapsibleContent className="mt-2 flex flex-wrap items-center gap-2">
                      {Object.entries(detail.stage.roles).filter(([, role]) => role === 'read').map(([id]) =>
                        <Button key={id} size="sm" variant="outline" onClick={() => inspect(id)}>
                          {snapshot.project.objects.find(item => item.id === id)?.name ?? id}
                        </Button>)}
                      <span>{'→ ' + detail.object.name + ' →'}</span>
                      {Object.entries(detail.stage.roles).filter(([, role]) => role === 'write').map(([id]) =>
                        <Button key={id} size="sm" variant="outline" onClick={() => inspect(id)}>
                          {snapshot.project.objects.find(item => item.id === id)?.name ?? id}
                        </Button>)}
                    </CollapsibleContent>
                  </Collapsible>}
                  {detail.object.type !== 'Compute' && <Button size="sm" variant="outline" className="mb-3"
                    disabled={representation === detail.object.id} onClick={() => activate(detail.object.id)}>
                    Activate {detail.object.type}
                  </Button>}
                  {!!detail.diagnostics?.length && <ul className="text-sm text-muted-foreground">
                    {detail.diagnostics.slice(0, 10).map((issue, index) => <li key={index}>{issue.message}</li>)}
                  </ul>}
                  {!!detail.elements?.length && <Elements key={detail.object.id} detail={detail} selection={selection}
                    pick={pick} inspect={inspect} />}
                </CardContent>
              </Card> : <p className="text-sm text-muted-foreground">Select an Object to inspect it.</p>}
            </section>
          </div>
        </>}
    </main>
  </div>
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.warn)
}
createRoot(document.getElementById('root')!).render(<App />)
