export const defaultCamera = {
  projection: 'perspective', position: [360, -340, 260], target: [100, 75, 0], verticalSize: 220,
};

export function viewModelStatus(view, project, runtime) {
  const ids = Array.isArray(view.models) ? view.models : (project?.models ?? []).map(({ descriptor }) => descriptor.id);
  const missing = [], retained = [];
  for (const id of ids) {
    const state = runtime?.model(id);
    if (state?.status === 'ready') continue;
    if (state?.records.length) retained.push(id + ' (' + state.status + ')');
    else missing.push(id);
  }
  return {
    ids: new Set(ids),
    message: [missing.length && 'Missing results: ' + missing.join(', '),
      retained.length && 'Retained results: ' + retained.join(', ')].filter(Boolean).join(' · '),
  };
}
