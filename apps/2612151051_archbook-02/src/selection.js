export function createWorkspaceSelection() {
  let mode = 'Object';
  let modelId;
  let anchor;
  const elements = new Set();

  function useModel(id) {
    if (modelId !== id) {
      modelId = id;
      clear();
    }
  }
  function clear() {
    elements.clear();
    anchor = undefined;
  }
  function setMode(value) {
    mode = value;
    if (mode === 'Object') clear();
  }
  function pick(id, elementId, { extend = false, range } = {}) {
    useModel(id);
    if (elementId === undefined) return clear();
    mode = 'Element';
    if (!extend) elements.clear();
    if (range && anchor && range.includes(anchor) && range.includes(elementId)) {
      const a = range.indexOf(anchor), b = range.indexOf(elementId);
      for (const key of range.slice(Math.min(a, b), Math.max(a, b) + 1)) elements.add(key);
    } else {
      if (extend && elements.has(elementId)) elements.delete(elementId);
      else elements.add(elementId);
      anchor = elementId;
    }
  }
  function reconcile(contents) {
    if (!modelId || !elements.size) return;
    const valid = new Set(contents.get(modelId)?.elements?.map(element => element.id));
    for (const id of elements) if (!valid.has(id)) elements.delete(id);
    if (anchor && !valid.has(anchor)) anchor = undefined;
  }
  return {
    get mode() { return mode; },
    get modelId() { return modelId; },
    elements, useModel, pick, setMode, reconcile,
    references: () => [...elements].map(elementId => ({ objectId: modelId, elementId })),
    reset() { modelId = undefined; setMode('Object'); },
  };
}
