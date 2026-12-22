import { posix } from 'node:path';

// Use npm lockfile v3's installed-package locations (not just package names).
// A nested dependency may resolve a different version from the root copy.
export function resolveLockedPackage(packages, from, name) {
  if (!/^(@[\w.-]+\/)?[\w.-]+$/.test(name)) return undefined;
  let directory = from;
  while (true) {
    if (posix.basename(directory) !== 'node_modules') {
      const candidate = (directory ? directory + '/' : '') + 'node_modules/' + name;
      if (Object.hasOwn(packages, candidate)) return candidate;
    }
    if (!directory) return undefined;
    const parent = posix.dirname(directory);
    directory = parent === '.' ? '' : parent;
  }
}

const isWorkspace = path => /^(apps|packages)\/[^/]+$/.test(path);

// Include workspace/root dev dependencies (build + test), external runtime,
// optional and peer dependencies, and internal workspace dependency sources.
// Unknown lock formats or unresolved required entries conservatively use the
// entire lock and all workspace source directories, never a false cache hit.
export function workspaceLockInputs(lock, workspace, { hasManifest = true } = {}) {
  const packages = lock?.packages;
  const fallback = reason => ({
    records: lock,
    workspaceSources: Object.keys(packages ?? {}).filter(isWorkspace).sort(),
    conservative: reason,
  });
  if (lock?.lockfileVersion !== 3 || !packages || !packages['']) return fallback('unsupported lockfile');
  if (hasManifest && !packages[workspace]) return fallback('missing workspace record');
  const visited = new Map(), workspaceSources = new Set(), missingOptional = new Set();
  let failure;
  function visit(path) {
    if (failure || visited.has(path)) return;
    const entry = packages[path];
    if (!entry) { failure = 'missing package record: ' + path; return; }
    visited.set(path, entry);
    if (entry.link) {
      if (typeof entry.resolved !== 'string' || !isWorkspace(entry.resolved) || !packages[entry.resolved]) {
        failure = 'unsupported local link: ' + path; return;
      }
      visit(entry.resolved);
      return;
    }
    if (typeof entry.resolved === 'string' && /^(file:|link:|\.\.?\/)/.test(entry.resolved)) {
      failure = 'unsupported file dependency: ' + path;
      return;
    }
    if (isWorkspace(path) && path !== workspace) workspaceSources.add(path);
    const optional = entry.optionalDependencies ?? {};
    const peers = entry.peerDependencies ?? {};
    const deps = {
      ...(path === '' || isWorkspace(path) ? entry.devDependencies : {}),
      ...entry.dependencies, ...peers, ...optional,
    };
    for (const name of Object.keys(deps).sort()) {
      const target = resolveLockedPackage(packages, path, name);
      if (target) visit(target);
      else if (Object.hasOwn(optional, name) || entry.peerDependenciesMeta?.[name]?.optional) {
        missingOptional.add(path + ':' + name);
      } else { failure = 'unresolved dependency ' + name + ' from ' + path; return; }
    }
  }
  visit('');
  if (hasManifest || packages[workspace]) visit(workspace);
  if (failure) return fallback(failure);
  return {
    records: { lockfileVersion: lock.lockfileVersion, packages: [...visited].sort(([a],[b])=>a.localeCompare(b)), missingOptional: [...missingOptional].sort() },
    workspaceSources: [...workspaceSources].sort(),
    conservative: null,
  };
}
