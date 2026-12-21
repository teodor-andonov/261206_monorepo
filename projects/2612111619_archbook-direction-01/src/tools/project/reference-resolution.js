import { objectKey, objectReferenceKey } from '../../core/object-query.js';
import { parseReference, visitReferences } from '../../core/references.js';
import { findCanvasElement } from './canvases.js';
import { joinPath, parentPath } from './files.js';

export function projectReferenceResolver(project, recordsFor = () => undefined) {
  const objects = new Map();
  const resources = (kind, id) => (kind === 'model' ? project.models : project.resources.canvas)
    .filter(item => item.descriptor.id === id);
  const files = new Set((project.tree ?? []).filter(item => item.kind === 'file').map(item => item.path));
  return (value, owner) => {
    const target = parseReference(value);
    if (!target) return { code: 'invalid-reference' };
    const { kind, id } = target;
    const missing = { code: 'unresolved-reference', target };
    if (kind === 'file') {
      const path = target.scope === '/' ? target.path : owner?.path && joinPath(parentPath(owner.path), target.path);
      return files.has(path) ? { target, path } : missing;
    }
    if (['model', 'canvas'].includes(kind)) {
      const matches = resources(kind, id);
      return matches.length === 1 ? { target, path: matches[0].path } :
        matches.length ? { code: 'ambiguous-reference', target } : missing;
    }
    if (kind === 'object') {
      const key = target.modelId;
      if (!objects.has(key)) {
        const records = recordsFor(key);
        objects.set(key, records && { byKey: new Map(records.map(record => [objectKey(record), record])), key: objectReferenceKey(records) });
      }
      const index = objects.get(key);
      if (!index) {
        const matches = key.startsWith('canvas:') ? resources('canvas', key.slice(7)) : resources('model', key);
        return matches.length === 1 ? { code: 'unevaluated-reference', target } :
          matches.length ? { code: 'ambiguous-reference', target } : missing;
      }
      const record = index.byKey.get(index.key(target));
      return record ? { target, record } : missing;
    }
    const canvas = owner?.descriptor;
    const item = kind === 'element' ? findCanvasElement(canvas?.elements, id) :
      canvas?.[kind + 's']?.find(item => item.id === id);
    return item ? { target, item, canvasId: canvas.id } : missing;
  };
}

export function referenceDiagnostics(value, resolve, owner, { includeUnevaluated = false } = {}) {
  const diagnostics = [];
  visitReferences(value, (ref, path) => {
    const { code } = resolve(ref, owner);
    if (!code || (!includeUnevaluated && code === 'unevaluated-reference')) return;
    diagnostics.push({ code, reference: ref.$ref, path,
      message: code + ' ' + JSON.stringify(ref.$ref) + ' at ' + JSON.stringify(path) + '.' });
  });
  return diagnostics;
}
