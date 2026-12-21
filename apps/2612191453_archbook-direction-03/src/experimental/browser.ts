import { browserProjectFiles } from '../app/browser-files.ts'
import { createObjectFolder, openBrowserSession } from '../app/object-sources.ts'
import { copyTree, parentPath, projectPath } from '../tools/project/files.ts'
import { mountRepresentation } from '../app/representation.ts'
import { memoryProjectFiles } from '../../../../shared/archbook-demo-files.ts'

type Files = ReturnType<typeof browserProjectFiles>
export const createProject: (files: Files, name: string) => Promise<void> = createObjectFolder

export async function chooseFolder() {
  if (!('showDirectoryPicker' in window) || typeof window.showDirectoryPicker !== 'function') {
    throw new Error('Use desktop Chromium or Edge over HTTPS or localhost to open project folders.')
  }
  const handle: unknown = await window.showDirectoryPicker({ mode: 'readwrite', id: 'archbook-project' })
  if (!(handle instanceof FileSystemDirectoryHandle)) throw new Error('Expected a project folder.')
  return { files: browserProjectFiles(handle), name: handle.name }
}

export type BundledDemo = 'curved-facade' | '4393'

async function loadSample(files: Files, demo: BundledDemo) {
  const base = new URL('./projects/' + demo + '/', location.href)
  const manifest = await fetch(new URL('manifest.json', base))
  if (!manifest.ok) throw new Error('Could not load the sample project.')
  const paths: unknown = await manifest.json()
  if (!Array.isArray(paths) || !paths.every((path): path is string => typeof path === 'string')) {
    throw new Error('Invalid sample project file list.')
  }
  const entries = paths.map(path => {
    const segments = projectPath(path)
    if (!segments.length) throw new Error('Invalid sample project file path.')
    return { path, url: new URL(segments.map(encodeURIComponent).join('/'), base) }
  })
  for (const { path, url } of entries) {
    const asset = await fetch(url)
    if (!asset.ok) throw new Error('Could not load ' + path)
    const directory = parentPath(path)
    if (directory !== '.') await files.mkdir(directory)
    await files.write(path, await asset.arrayBuffer())
  }
}

export async function openDemoFiles(demo: BundledDemo | Files) {
  const files = memoryProjectFiles(projectPath)
  if (typeof demo === 'string') await loadSample(files, demo)
  else await copyTree(demo, files, '.', '.')
  return files
}

export async function saveDemoFiles(files: Files, target: Files) {
  if ((await target.list('.')).length) throw new Error('Choose an empty folder for the demo.')
  await copyTree(files, target, '.', '.')
}

export async function openProject(files: Files, change: () => void, report: (message: string) => void) {
  const { session, client } = await openBrowserSession(files, { change, report })
  return {
    ...client,
    mount: (host: HTMLElement, events: Parameters<typeof mountRepresentation>[2]) =>
      mountRepresentation(host, session, events),
  }
}

export type BrowserProject = Awaited<ReturnType<typeof openProject>>
