import { composeCanvas } from './canvas.js';
import { createRepresentationResolver } from './representation.js';

export function createWorkspaceRepresentations(current) {
  const drawingsBySnapshot = new WeakMap();

  function previewOf(id, preview, stages) {
    return preview?.objectId === id ? stages.get(preview.computeId) : undefined;
  }

  function view(id) {
    const { objects, snapshots, staleObjects, preview, stages } = current();
    const resolver = createRepresentationResolver(objects, snapshots, staleObjects);
    const { state, issue } = resolver.root(id, 'View', previewOf(id, preview, stages));
    const result = resolver.view(state);
    if (issue) result.issues.unshift(issue);
    return result;
  }

  function canvas(id, allowPreview = true) {
    const { objects, snapshots, staleObjects, files, preview, stages } = current();
    let cache = drawingsBySnapshot.get(snapshots);
    if (cache?.objects !== objects || cache.files !== files) {
      cache = { objects, files, drawings: new Map() };
      drawingsBySnapshot.set(snapshots, cache);
    }
    const stage = allowPreview ? previewOf(id, preview, stages) : undefined;
    const key = JSON.stringify([id, stage ? preview.computeId : null]);
    if (!cache.drawings.has(key)) {
      const resolver = createRepresentationResolver(objects, snapshots, staleObjects);
      cache.drawings.set(key, composeCanvas(id, resolver, files, stage));
    }
    return cache.drawings.get(key);
  }

  return { view, canvas };
}
