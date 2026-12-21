import { resolveCollectionSelection } from '../tools/project/component-views.js';

const empty = [];

export function selectedObjects(state) {
  const selection = state.selection;
  if (selection?.type === 'objects') return selection.refs;
  if (selection?.componentId && state.components) {
    return resolveCollectionSelection(state.project.project, state.components, selection).refs ?? empty;
  }
  return empty;
}

export function viewerSelectionColor(canvas) {
  return getComputedStyle(canvas).color;
}
