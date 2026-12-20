export function validateView(view) {
  if (!Object.keys(view).length) return;
  if (!['orthographic','perspective'].includes(view.projection) || !Array.isArray(view.direction) ||
      view.direction.length !== 3 || !view.direction.every(Number.isFinite) || Math.hypot(...view.direction) === 0 ||
      !Array.isArray(view.models) || !view.models.every(id => typeof id === 'string') ||
      (view.target !== undefined && (!Array.isArray(view.target) || view.target.length !== 3 ||
       !view.target.every(Number.isFinite))) ||
      (view.distance !== undefined && (!(view.distance > 0) || !Number.isFinite(view.distance))) ||
      (view.scale !== undefined && (!(view.scale > 0) || !Number.isFinite(view.scale))) ||
      (view.clip !== undefined && (!Array.isArray(view.clip) || view.clip.length !== 2 ||
       !view.clip.every(Number.isFinite) || view.clip[0] < 0 || view.clip[0] >= view.clip[1]))) {
    throw new Error('Invalid View projection, camera, visibility, scale or clipping.');
  }
}

export const colorValue = (value, fallback) => /^#[\da-f]{6}$/i.test(value ?? '') ? value : fallback;

export function modelColor(view, data, element, fallback) {
  const value = data.schema[view?.colorBy] ? element.values[view.colorBy] : undefined;
  return colorValue(view?.colors?.[value], fallback);
}

export function containsModel(view, id) {
  return !view?.models || view.models.includes(id);
}
