import { getRhino } from './cad.js';
import { createCad } from './cad-core.js';
import { evaluateStages, loadComputes } from './evaluate.js';
import { withManifest } from './files.js';
import { browserModules } from './modules.js';
import { reconcileProject } from './relationships.js';

export function createProjectRuntime() {
  let cad;
  let active;
  return {
    async prepare(project, files) {
      const source = withManifest(project, files);
      const resolver = browserModules(source);
      const definitions = await loadComputes(project, path => resolver.load(path));
      return {
        definitions,
        reconcile: prior => reconcileProject(project, definitions.modules, source, definitions.errors, prior),
        async evaluate(prior, force) {
          cad ??= createCad(await getRhino());
          return evaluateStages(project, { prior, force, files: source, cad: cad.api, definitions,
            dependencies: path => resolver.dependencies(path) });
        },
        retain() {
          active?.dispose();
          active = resolver;
        },
        dispose() { if (active !== resolver) resolver.dispose(); },
      };
    },
    reset() {
      active?.dispose();
      active = undefined;
    },
    prune(roots) { cad?.prune(roots); },
  };
}
