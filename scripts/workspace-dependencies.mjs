import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

export function packageDirectory(name, from) {
  const require = createRequire(join(from, 'package.json'));
  const directory = require.resolve.paths(name)
    ?.map(path => join(path, name))
    .find(path => existsSync(join(path, 'package.json')));
  if (!directory) throw new Error(`Missing dependency ${name} from ${from}`);
  return directory;
}

export function runtimePackages(workspace) {
  const packages = new Map();

  function visit(directory, isWorkspace = false) {
    const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
    if (!isWorkspace) packages.set(directory, manifest);
    const { dependencies, optionalDependencies, peerDependencies, peerDependenciesMeta } = manifest;
    for (const name of Object.keys({ ...dependencies, ...peerDependencies, ...optionalDependencies })) {
      let resolved;
      try {
        resolved = packageDirectory(name, directory);
      } catch (error) {
        if (optionalDependencies?.[name] || peerDependenciesMeta?.[name]?.optional) continue;
        throw error;
      }
      if (!packages.has(resolved)) visit(resolved);
    }
  }

  visit(workspace, true);
  return packages;
}
