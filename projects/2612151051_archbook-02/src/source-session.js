import { download, equalFiles, readFolder, withManifest, writeFolder, writeOutput } from './files.js';

async function allowWrite(root) {
  const mode = { mode: 'readwrite' };
  if (root.queryPermission && await root.queryPermission(mode) !== 'granted' &&
      await root.requestPermission(mode) !== 'granted') throw new Error('Folder write permission was denied.');
}

export function createSourceSession({ status, report }) {
  let root;
  let baseline = new Map();
  let observer;
  let saving = false;
  let outputQueue = Promise.resolve();

  function attach(directory, disk) {
    observer?.disconnect();
    observer = undefined;
    root = directory;
    baseline = new Map(disk);
    if (root && window.FileSystemObserver) {
      const next = new window.FileSystemObserver(records => {
        if (directory === root && records.some(record => record.relativePathComponents[0] === 'src')) void check();
      });
      observer = next;
      void next.observe(directory, { recursive: true }).catch(() => {});
    }
  }

  async function check() {
    if (!root || saving) return;
    const directory = root;
    const previous = baseline;
    try {
      const latest = await readFolder(directory, true);
      if (directory === root && baseline === previous && !saving && !equalFiles(latest, previous)) {
        status('Folder source changed. Reload project folder to review the disk version.');
      }
    } catch (error) { if (directory === root) report(error); }
  }

  async function reload() {
    if (!root || saving) return;
    const directory = root;
    const previous = baseline;
    const latest = await readFolder(directory);
    if (directory !== root || baseline !== previous || saving) return;
    if (equalFiles(latest, previous)) {
      status('Folder source matches the last opened or saved version.');
      return;
    }
    return latest;
  }

  async function save(copy, prepare) {
    if (!window.showDirectoryPicker) throw new Error('Folder access is unavailable in this browser. Download project instead.');
    if (saving) throw new Error('A folder save is already in progress.');
    saving = true;
    try {
      const destination = !copy && root ? root : await window.showDirectoryPicker({ mode: 'readwrite' });
      await allowWrite(destination);
      const same = !!root && await root.isSameEntry(destination);
      const disk = await readFolder(destination, true);
      if (same && !equalFiles(disk, baseline)) {
        throw new Error('Folder source changed on disk. Reload project folder or save to another folder.');
      }
      if (!same && disk.size && !confirm('This folder already has source files. Replace files with matching paths?')) return;
      const prepared = await prepare();
      const latest = await readFolder(destination, true);
      if (!equalFiles(latest, disk)) throw new Error('Folder source changed while preparing the save. Retry after reviewing the disk version.');
      await writeFolder(destination, prepared.project, prepared.files);
      attach(destination, new Map([...disk, ...withManifest(prepared.project, prepared.files)]));
      status('Source saved to ' + destination.name);
      return prepared;
    } finally { saving = false; }
  }

  async function deliver(name, value, type) {
    if (!root) {
      download(name, value, type);
      status('Downloaded ' + name);
      return;
    }
    if (saving) throw new Error('Wait for the source save before exporting.');
    const directory = root;
    const write = outputQueue.then(async () => {
      if (directory !== root || saving) throw new Error('The output folder changed before export.');
      await allowWrite(directory);
      if (directory !== root || saving) throw new Error('The output folder changed before export.');
      const output = await writeOutput(directory, name, value);
      status('Saved output/' + output);
    });
    outputQueue = write.catch(() => {});
    await write;
  }
  return { attach, check, reload, save, deliver, get root() { return root; }, get saving() { return saving; } };
}
