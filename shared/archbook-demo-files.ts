type Entry = { name: string; kind: 'file' | 'directory' }
type StoredFile = { bytes: Uint8Array<ArrayBuffer>; revision: number }

export function memoryProjectFiles(parsePath: (path: string) => string[]) {
  const directories = new Set(['.'])
  const files = new Map<string, StoredFile>()
  let revision = Date.now()
  const key = (path: string) => parsePath(path).join('/') || '.'
  const parent = (path: string) => path.split('/').slice(0, -1).join('/') || '.'
  const name = (path: string) => path.slice(path.lastIndexOf('/') + 1)
  const missing = (path: string) => new DOMException('Missing project entry: ' + path, 'NotFoundError')
  const get = (path: string) => {
    const file = files.get(key(path))
    if (!file) throw missing(path)
    return file
  }
  function mkdir(path: string) {
    let directory = ''
    for (const part of parsePath(path)) {
      directory = directory ? directory + '/' + part : part
      if (files.has(directory)) throw new DOMException('A file occupies ' + directory, 'TypeMismatchError')
      directories.add(directory)
    }
  }
  return {
    async list(path: string): Promise<Entry[]> {
      const directory = key(path)
      if (!directories.has(directory)) throw missing(path)
      const entries: Entry[] = []
      for (const child of directories) {
        if (child !== '.' && parent(child) === directory) entries.push({ name: name(child), kind: 'directory' })
      }
      for (const child of files.keys()) {
        if (parent(child) === directory) entries.push({ name: name(child), kind: 'file' })
      }
      return entries
    },
    async readText(path: string) { return new TextDecoder().decode(get(path).bytes) },
    async readBytes(path: string) { return get(path).bytes.slice() },
    async stat(path: string): Promise<[number, number]> {
      const file = get(path)
      return [file.revision, file.bytes.length]
    },
    async write(path: string, value: string | ArrayBuffer | Uint8Array<ArrayBuffer>) {
      const file = key(path)
      if (directories.has(file)) throw new DOMException('A directory occupies ' + path, 'TypeMismatchError')
      mkdir(parent(file))
      const bytes = typeof value === 'string' ? new TextEncoder().encode(value)
        : value instanceof ArrayBuffer ? new Uint8Array(value.slice(0)) : value.slice()
      files.set(file, { bytes, revision: ++revision })
    },
    async mkdir(path: string) { mkdir(path) },
    async remove(path: string) {
      const entry = key(path)
      if (entry === '.') throw new Error('Cannot remove the project root')
      if (files.delete(entry)) return
      if (!directories.has(entry)) throw missing(path)
      const descendant = entry + '/'
      for (const file of files.keys()) if (file.startsWith(descendant)) files.delete(file)
      for (const directory of directories) {
        if (directory === entry || directory.startsWith(descendant)) directories.delete(directory)
      }
    },
  }
}
