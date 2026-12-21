// Editor coordinates only. The shared page always lays out at 1600 CSS pixels.
export const PAGE_WIDTH = 1600;
export const clampZoom = zoom => Math.max(.1, Math.min(4, zoom));
export function fitWidth(width) {
  const zoom = clampZoom((width - 48) / PAGE_WIDTH);
  return {zoom, x:(width - PAGE_WIDTH * zoom)/2, y:24};
}
export function zoomAt(camera, zoom, point) {
  zoom = clampZoom(zoom);
  const ratio = zoom/camera.zoom;
  return {zoom, x:point.x-(point.x-camera.x)*ratio, y:point.y-(point.y-camera.y)*ratio};
}
export function toWorld(camera, point) {
  return {x:(point.x-camera.x)/camera.zoom, y:(point.y-camera.y)/camera.zoom};
}
