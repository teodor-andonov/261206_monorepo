const empty = [];

export function selectedObjects(state) {
  return state.selection?.type === 'objects' ? state.selection.refs : empty;
}

export function viewerSelectionColor(canvas) {
  return getComputedStyle(canvas).color;
}
