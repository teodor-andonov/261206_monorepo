import { validateCollectionQuery } from '../../core/collection-query.js';

export const browserPerspectives = ['All', 'Model', 'Canvases', 'Components', 'Views', 'Scenes'];
export const defaultBrowserPreset = { name: 'All entities', perspective: 'All', query: {} };

export function validateBrowserPresets(project) {
  const { browserPresets = {}, defaultBrowserPreset } = project;
  if (!browserPresets || typeof browserPresets !== 'object' || Array.isArray(browserPresets)) {
    throw new Error('Browser presets must map IDs to configurations.');
  }
  for (const [id, preset] of Object.entries(browserPresets)) {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(id) || typeof preset?.name !== 'string' || !preset.name.trim() ||
      !browserPerspectives.includes(preset.perspective) || (preset.components !== undefined &&
      (!Array.isArray(preset.components) || !preset.components.every(id => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]*$/.test(id)) ||
        new Set(preset.components).size !== preset.components.length))) {
      throw new Error('Invalid Browser preset ' + id + '.');
    }
    validateCollectionQuery(preset.query ?? {});
  }
  if (defaultBrowserPreset !== undefined && !Object.hasOwn(browserPresets, defaultBrowserPreset)) {
    throw new Error('Default Browser preset must name a saved preset.');
  }
  return project;
}
