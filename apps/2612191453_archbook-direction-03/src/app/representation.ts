import { autoFrameView, modelRepresentation, renderObjectCanvas, viewCamera } from './object-presentation.ts'
import { createScene } from './scene.ts'
import type { openProjectSession } from '../engine/project-session.ts'
import type { CameraSettings, ObjectRef, ViewSettings } from '../engine/client.ts'

type Session = Awaited<ReturnType<typeof openProjectSession>>
type Display = {
  objectId?: string
  free: ViewSettings
  hidden: readonly string[]
  preview?: { objectId: string; computeId: string }
}

export function mountRepresentation(host: HTMLElement, session: Session, {
  pick,
  diagnose,
}: {
  pick: (ref: ObjectRef | undefined, extend: boolean) => void
  diagnose: (issues: readonly string[]) => void
}) {
  let scene: ReturnType<typeof createScene> | undefined
  let key: string | undefined
  let cameraKey: string | undefined
  let selection: ObjectRef[] = []
  let ticket = 0
  let fit = true
  let pointer: [number, number] | undefined

  const resize = () => {
    if (host.clientWidth && host.clientHeight) scene?.resize(host.clientWidth, host.clientHeight)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)

  const selectedRecords = () => selection.flatMap(ref => ref.elementId
    ? [{ modelId: ref.objectId, id: ref.elementId }]
    : (session.latest?.snapshots.get(ref.objectId)?.data.elements ?? []).map((element: { id: string }) =>
      ({ modelId: ref.objectId, id: element.id })))

  function updateSelection(next: ObjectRef[]) {
    selection = next
    scene?.setSelection(selectedRecords(), getComputedStyle(host).color)
  }

  function createViewport() {
    const viewport = createScene(session.project.upAxis)
    const canvas = viewport.canvas
    canvas.setAttribute('aria-label', '3D Viewer')
    canvas.style.display = 'block'
    canvas.tabIndex = 0
    viewport.connectControls()
    canvas.onpointerdown = event => {
      pointer = event.button === 0 ? [event.clientX, event.clientY] : undefined
      canvas.focus({ preventScroll: true })
    }
    canvas.onpointerup = event => {
      const start = pointer
      pointer = undefined
      if (event.button || !start || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) return
      const hit = viewport.pick(event)
      pick(hit && { objectId: hit.modelId, elementId: hit.id }, event.shiftKey || event.ctrlKey || event.metaKey)
    }
    canvas.onkeydown = event => { if (event.key.toLowerCase() === 'f') viewport.frame(selectedRecords()) }
    host.replaceChildren(canvas)
    return viewport
  }

  async function update(display: Display) {
    const call = ++ticket
    const { project, latest } = session
    const snapshots = latest?.snapshots ?? new Map()
    const object = project.objects.find((item: { id: string }) => item.id === display.objectId)
    if (object?.type === 'Canvas') {
      const state = display.preview
        ? await session.runtime.preview(display.preview.objectId, display.preview.computeId)
        : snapshots.get(object.id)
      if (call !== ticket) return
      const next = JSON.stringify([object.id, state?.revision, latest?.revision, project.objects.filter(
        (item: { type: string }) => item.type === 'View'), display.preview?.computeId])
      if (next === key && !scene && host.childElementCount) return
      scene?.dispose()
      scene = undefined
      cameraKey = undefined
      const output = await renderObjectCanvas(session.files, project, snapshots, object.id, state)
      if (call !== ticket) return
      output.canvas.setAttribute('aria-label', 'Canvas preview')
      output.canvas.className = 'mx-auto h-auto max-h-full max-w-full object-contain'
      host.replaceChildren(output.canvas)
      key = next
      diagnose(output.issues)
      return
    }
    if (!scene) {
      scene = createViewport()
      resize()
      key = undefined
    }
    const view = object?.type === 'View' ? object.view : undefined
    const shown = view ?? (object?.type === 'Model' ? { ...display.free, models: [object.id] } : display.free)
    const nextCamera = JSON.stringify([object?.id, view?.camera])
    if (cameraKey !== nextCamera) {
      cameraKey = nextCamera
      scene.setCamera(viewCamera(view?.camera, project.upAxis, undefined))
      fit = !view || autoFrameView(view.camera)
    }
    const next = JSON.stringify([shown, display.hidden, display.preview,
      shown.models.map((id: string) => snapshots.get(id)?.revision)])
    if (key === next) return
    const preview = display.preview && {
      id: display.preview.objectId,
      state: await session.runtime.preview(display.preview.objectId, display.preview.computeId),
    }
    if (call !== ticket || !scene) return
    const visible = new Map(display.hidden.map(id => [id, false]))
    const result = modelRepresentation(project, snapshots, shown, visible, preview)
    scene.setRecords(result.records, result.representation)
    if (fit && result.records.some(record => record.parts.length)) {
      scene.frame([])
      fit = false
    }
    updateSelection(selection)
    diagnose(result.issues)
    key = next
  }

  return {
    update,
    updateSelection,
    frame() { scene?.frame(selectedRecords()) },
    camera(): CameraSettings | undefined {
      if (!scene) return undefined
      const { position, target, verticalSize, projection, up, fov, clip } = scene.snapshot()
      const vector = position.map((coordinate: number, index: number) => coordinate - target[index])
      const distance = Math.hypot(...vector)
      if (!distance) return undefined
      return { projection: projection === 'perspective' ? 'perspective' : 'orthographic',
        target, direction: vector.map((value: number) => value / distance), distance,
        up, fov, clip, scale: verticalSize }
    },
    dispose() {
      ticket++
      observer.disconnect()
      scene?.dispose()
      scene = undefined
      host.replaceChildren()
    },
  }
}
