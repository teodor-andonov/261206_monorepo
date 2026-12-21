import { validateCanvas } from '../tools/project/canvases.js';
import { parseSourceJSON } from './source-drafts.js';

const snapshots = new WeakMap();

export function canvasDraft(app, id) {
  if (!id || !app.state.project) return;
  const matches = app.state.project.resources.canvas.filter(({ descriptor }) => descriptor.id === id);
  if (matches.length !== 1) return;
  const resource = matches[0];
  const entry = app.drafts.fromSnapshot(resource.path, resource.source);
  const current = snapshots.get(entry);
  if (current?.text === entry.draft && current.resource === resource) return current;
  const target = { resource, entry, text: entry.draft };
  try {
    target.canvas = validateCanvas(parseSourceJSON(entry.draft));
  } catch (error) {
    target.canvas = resource.descriptor;
    target.error = error.message;
  }
  snapshots.set(entry, target);
  return target;
}
