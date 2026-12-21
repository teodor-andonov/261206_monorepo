import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { affectedGroups, drawableGroups, type DrawableGroup } from './drawable-groups.ts';
import { previewGeometryCache } from './preview-geometry.ts';
import type { DisplayPart } from '../tools/model/display-geometry.ts';

const vector = (value: readonly number[]) => new THREE.Vector3(value[0], value[1], value[2]);

type Camera = THREE.OrthographicCamera | THREE.PerspectiveCamera;
export type SceneCamera = {
  projection: 'orthographic' | 'perspective';
  position: readonly number[];
  target: readonly number[];
  up?: readonly number[];
  clip?: readonly number[];
  verticalSize: number;
  fov?: number;
};
export type SceneSelection = { modelId?: string; id: string };
export type SceneRecord = { modelId: string; id: string; parts: readonly DisplayPart[] };
type Style = { color: string; opacity: number; show: boolean };
export type ObjectStyles = {
  object: { visible: boolean };
  surfaces: Style & { unlit: boolean };
  surfaceEdges: Style & { thickness?: number };
  curves: Style & { thickness?: number };
};
export type SceneRepresentation = { byObject: ReadonlyMap<string, ObjectStyles>; background: Style };
type Kind = 'mesh' | 'line' | 'point';
type Material = THREE.MeshBasicMaterial | THREE.MeshStandardMaterial | THREE.PointsMaterial | LineMaterial;
type Drawable = THREE.Object3D & {
  geometry: THREE.BufferGeometry;
  material: Material;
  userData: { record: SceneRecord; selectionKey: string; kind: Kind; base: Material; lines?: Float32Array; width?: number };
};
type Batch = THREE.Mesh | LineSegments2;
type Group = DrawableGroup<Drawable, Batch>;

const defaultCamera: SceneCamera = {
  projection: 'perspective', position: [360, -340, 260], target: [100, 75, 0], verticalSize: 220,
};

export const viewportKey = ({ modelId, id }: SceneSelection) => JSON.stringify([modelId, id]);
export const sceneFallbacks = {
  object: { visible: true },
  material: { color: '#808080', opacity: 1 },
  surfaces: { show: true, unlit: false },
  surfaceEdges: { color: '#000000', opacity: 1, show: true, thickness: 1 },
  curves: { color: '#000000', opacity: 1, show: true, thickness: 2 },
  background: { color: '#f2f2f2', opacity: 0, show: true },
};

export function createScene(upAxis: 'Y' | 'Z' = 'Z', { forExport = false } = {}) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true, antialias: true, preserveDrawingBuffer: forExport, logarithmicDepthBuffer: true,
  });
  renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  const ambient = new THREE.HemisphereLight('#ffffff', '#777777', 2.2);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#ffffff', 2.0);
  sun.position.set(100, -160, 260);
  scene.add(sun);
  const objects = new THREE.Group();
  scene.add(objects);
  const anchors = new Map<string, THREE.Box3>();
  const bounds = new THREE.Box3();
  const boundsCentre = new THREE.Vector3();
  const boundsHalfSize = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const items: Drawable[] = [];
  const preview = previewGeometryCache();
  let batches = drawableGroups<Drawable, Batch>([]);
  const materials = new Map<string, Material>();
  let frameRequest: number | undefined;
  let camera: Camera;
  let controls: OrbitControls | undefined;
  let width = 1, height = 1;
  let settings = defaultCamera;
  let selectionColor: string | undefined;
  let selectedKeys = new Set<string>();

  function updateCamera() {
    const aspect = width / height;
    const distance = settings.verticalSize ?? 220;
    if (camera instanceof THREE.OrthographicCamera) {
      camera.left = -distance * aspect / 2;
      camera.right = distance * aspect / 2;
      camera.top = distance / 2;
      camera.bottom = -distance / 2;
    } else if (camera) camera.aspect = aspect;
    camera?.updateProjectionMatrix();
  }

  function fitClippingPlanes() {
    if (settings.clip) return;
    if (bounds.isEmpty()) return;
    camera.getWorldDirection(direction);
    const centre = direction.dot(offset.copy(boundsCentre).sub(camera.position));
    const extent = Math.abs(direction.x) * boundsHalfSize.x + Math.abs(direction.y) * boundsHalfSize.y
      + Math.abs(direction.z) * boundsHalfSize.z;
    const padding = Math.max(1, extent * 0.05);
    const far = Math.max(1, centre + extent + padding);
    const near = Math.max(camera instanceof THREE.OrthographicCamera ? 0 : far * 1e-7, centre - extent - padding);
    if (near === camera.near && far === camera.far) return;
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }

  function setCamera(value: Partial<SceneCamera>) {
    settings = { ...defaultCamera, ...value };
    const old = controls;
    const orthographic = settings.projection === 'orthographic';
    camera = orthographic
      ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1e8)
      : new THREE.PerspectiveCamera(settings.fov ?? 38, width / height, 0.1, 1e8);
    camera.up.copy(vector(settings.up ?? (upAxis === 'Y' ? [0, 1, 0] : [0, 0, 1])));
    if (settings.clip) { camera.near = orthographic ? settings.clip[0] : Math.max(1e-6, settings.clip[0]); camera.far = settings.clip[1]; }
    camera.position.copy(vector(settings.position));
    camera.lookAt(vector(settings.target));
    updateCamera();
    if (old) {
      old.dispose();
      connectControls();
    }
    fitClippingPlanes();
    draw();
  }

  function snapshot(): SceneCamera {
    const target = controls?.target.toArray() ?? settings.target;
    return {
      projection: camera instanceof THREE.OrthographicCamera ? 'orthographic' : 'perspective',
      position: camera.position.toArray(), target,
      fov: settings.fov ?? 38,
      verticalSize: (settings.verticalSize ?? 220) / (camera.zoom || 1),
      up: camera.up.toArray(), clip: settings.clip,
    };
  }

  function connectControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(vector(settings.target));
    controls.update();
    controls.addEventListener('change', () => {
      draw();
    });
  }

  function clearBatches() {
    objects.clear();
    for (const group of batches.groups) group.batch?.geometry.dispose();
    batches = { groups: [], bySelection: new Map() };
  }

  function clear() {
    clearBatches();
    for (const material of materials.values()) material.dispose();
    materials.clear();
    items.length = 0;
    anchors.clear();
    bounds.makeEmpty();
  }

  function appearance(kind: Kind, color: THREE.ColorRepresentation, opacity: number, lineWidth = 1, unlit = false) {
    const key = [kind, color instanceof THREE.Color ? color.getHexString() : color, opacity, lineWidth, unlit].join(':');
    let material = materials.get(key);
    if (!material) {
      const base = { color, opacity, transparent: opacity < 1 || kind === 'line', depthWrite: opacity >= 1 && kind !== 'line' };
      const surface = { ...base, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
      material = kind === 'mesh'
        ? (unlit ? new THREE.MeshBasicMaterial(surface)
          : new THREE.MeshStandardMaterial({ ...surface, roughness: 0.78, flatShading: true }))
        : kind === 'point'
          ? new THREE.PointsMaterial({ ...base, size: 5, sizeAttenuation: false })
          : new LineMaterial({ ...base, alphaToCoverage: true, linewidth: lineWidth, resolution: new THREE.Vector2(width, height) });
      if (kind === 'line') {
        // Leave a small depth margin for strokes on a surface. The log-depth
        // shader writes depth explicitly, so ordinary polygon offset cannot do this.
        material.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <logdepthbuf_fragment>', `
            #include <logdepthbuf_fragment>
            #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
              gl_FragDepth = max(0.0, gl_FragDepth - 0.0000002);
            #endif
          `);
        };
      }
      materials.set(key, material);
    }
    return material;
  }

  function lineItem(lines: Float32Array, material: LineMaterial) {
    const geometry = new LineSegmentsGeometry().setPositions(lines);
    geometry.computeBoundingBox();
    return new LineSegments2(geometry, material);
  }

  function updateGroup(group: Group) {
    const { kind, base, order } = group;
    if (group.direct) {
      const item = group.items[0];
      item.material = materialFor(item);
      if (item.parent !== objects) objects.add(item);
      return;
    }
    for (const object of group.drawn) objects.remove(object);
    group.drawn = [];
    group.batch?.geometry.dispose();
    group.batch = undefined;
    const unselected = [];
    for (const item of group.items) {
      item.material = materialFor(item);
      if (item.material !== base) group.drawn.push(item);
      else unselected.push(item);
    }
    if (unselected.length === 1) group.drawn.push(unselected[0]);
    else if (unselected.length > 1) {
      let batch;
      if (kind === 'mesh') {
        const geometry = mergeGeometries(unselected.map(({ geometry }) => geometry));
        if (!geometry) throw new Error('Cannot combine the display meshes.');
        batch = new THREE.Mesh(geometry, base);
      } else if (base instanceof LineMaterial) {
        const segments = unselected.flatMap(item => item.userData.lines ?? []);
        const lines = new Float32Array(segments.reduce((length, segment) => length + segment.length, 0));
        let offset = 0;
        for (const segment of segments) { lines.set(segment, offset); offset += segment.length; }
        batch = lineItem(lines, base);
      } else {
        throw new Error('Line batch requires a line material.');
      }
      batch.renderOrder = order;
      group.batch = batch;
      group.drawn.push(batch);
    }
    for (const object of group.drawn) objects.add(object);
  }

  function materialFor(item: Drawable) {
    const { kind, base, width: lineWidth, selectionKey } = item.userData;
    if (!selectedKeys.has(selectionKey) || !selectionColor || base.opacity <= 0) return base;
    const color = kind === 'mesh' ? base.color.clone().lerp(new THREE.Color(selectionColor), 0.65) : selectionColor;
    return appearance(kind, color, Math.max(base.opacity, kind === 'mesh' ? 0.8 : 1), lineWidth, base instanceof THREE.MeshBasicMaterial);
  }

  function updateDrawables() {
    clearBatches();
    batches = drawableGroups<Drawable, Batch>(items);
    for (const group of batches.groups) updateGroup(group);
  }

  function addGeometry(part: DisplayPart, styles: ObjectStyles, record: SceneRecord) {
    const key = viewportKey(record);
    const bounds = anchors.get(key) ?? new THREE.Box3();
    const { surfaces, surfaceEdges, curves } = styles;
    let meshGeometry;
    if (part.positions?.length && part.indices?.length) {
      const geometry = preview.mesh(part, surfaces.show);
      if (geometry.boundingBox) bounds.union(geometry.boundingBox);
      meshGeometry = geometry;
      if (surfaces.show) {
        const material = appearance('mesh', surfaces.color, surfaces.opacity, 1, surfaces.unlit);
        const mesh = new THREE.Mesh(geometry, material);
        items.push(Object.assign(mesh, { userData: { record, selectionKey: key, kind: 'mesh' as const, base: material } }));
      }
    }
    const boundary = part.boundary ?? Boolean(part.positions?.length);
    const stroke = boundary ? surfaceEdges : curves;
    const line = stroke.show && preview.line(part, boundary && part.inferEdges !== false && Boolean(meshGeometry));
    if (line) {
      const { geometry, lines } = line;
      const lineWidth = stroke.thickness ?? 1;
      const material = appearance('line', stroke.color, stroke.opacity, lineWidth);
      if (!(material instanceof LineMaterial)) throw new Error('Expected a line material.');
      const item = new LineSegments2(geometry, material);
      item.renderOrder = boundary ? 1 : 2;
      items.push(Object.assign(item, {
        userData: { record, selectionKey: key, kind: 'line' as const, base: material, boundary, lines, width: lineWidth },
      }));
      if (item.geometry.boundingBox) bounds.union(item.geometry.boundingBox);
    }
    if (part.points?.length && surfaces.show) {
      const geometry = preview.points(part);
      const material = appearance('point', surfaces.color, surfaces.opacity);
      const item = new THREE.Points(geometry, material);
      items.push(Object.assign(item, { userData: { record, selectionKey: key, kind: 'point' as const, base: material } }));
      if (geometry.boundingBox) bounds.union(geometry.boundingBox);
    }
    anchors.set(key, bounds);
  }

  function setRecords(records: readonly SceneRecord[], representation: SceneRepresentation) {
    clear();
    preview.retain(new Set(records.flatMap(record => record.parts)));
    const { background, byObject } = representation;
    renderer.setClearColor(background.color, background.show ? background.opacity : 0);
    for (const record of records) {
      const styles = byObject.get(viewportKey(record));
      if (!styles?.object.visible) continue;
      for (const part of record.parts) addGeometry(part, styles, record);
    }
    for (const box of anchors.values()) bounds.union(box);
    bounds.getCenter(boundsCentre);
    bounds.getSize(boundsHalfSize).multiplyScalar(0.5);
    updateDrawables();
    draw();
  }

  function drawNow() {
    if (!camera) return;
    fitClippingPlanes();
    renderer.render(scene, camera);
  }

  function draw() {
    if (forExport || frameRequest !== undefined) return;
    frameRequest = requestAnimationFrame(() => {
      frameRequest = undefined;
      drawNow();
    });
  }

  function setSelection(references: readonly SceneSelection[], color: string) {
    const next = new Set(references.map(viewportKey));
    if (color === selectionColor && next.size === selectedKeys.size && [...next].every((key) => selectedKeys.has(key))) return;
    const dirty = affectedGroups(batches.bySelection, selectedKeys, next, color !== selectionColor);
    selectionColor = color;
    selectedKeys = next;
    if (dirty.size) {
      for (const group of dirty) updateGroup(group);
      draw();
    }
  }

  function resize(w: number, h: number) {
    const nextWidth = Math.max(1, Math.round(w)), nextHeight = Math.max(1, Math.round(h));
    if (width === nextWidth && height === nextHeight && renderer.domElement.width === width && renderer.domElement.height === height) return;
    width = nextWidth;
    height = nextHeight;
    renderer.setSize(width, height, false);
    for (const material of materials.values()) if (material instanceof LineMaterial) material.resolution.set(width, height);
    updateCamera();
    draw();
  }

  function frame(selection?: readonly SceneSelection[]) {
    const chosen = selection?.length ? selection.map(viewportKey) : [...anchors.keys()];
    const bounds = new THREE.Box3();
    for (const key of chosen) {
      const anchor = anchors.get(key);
      if (anchor) bounds.union(anchor);
    }
    if (bounds.isEmpty()) return;
    const target = bounds.getCenter(new THREE.Vector3());
    const diagonal = Math.max(1, bounds.getSize(new THREE.Vector3()).length());
    const direction = camera.position.clone().sub(vector(snapshot().target)).normalize();
    const aspect = Math.min(1, width / height);
    const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 38;
    const perspectiveDistance = diagonal * 0.6 / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect);
    setCamera({ ...snapshot(), target: target.toArray(),
      position: target.clone().addScaledVector(direction, perspectiveDistance).toArray(), verticalSize: diagonal * 1.1 / aspect });
  }

  function pointerRay(event: Pick<PointerEvent, 'clientX' | 'clientY'>) {
    const rect = renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    const ray = new THREE.Raycaster();
    const span = camera instanceof THREE.OrthographicCamera ? (camera.top - camera.bottom) / camera.zoom
      : 2 * camera.position.distanceTo(vector(snapshot().target)) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    Object.assign(ray.params, { Line2: { threshold: 6 }, Points: { threshold: span / Math.max(1, rect.height) * 6 } });
    ray.setFromCamera(pointer, camera);
    return ray;
  }

  function pick(event: Pick<PointerEvent, 'clientX' | 'clientY'>): SceneRecord | undefined {
    const ray = pointerRay(event);
    const candidates = items.filter(({ material }) => material.opacity > 0);
    const hits = ray.intersectObjects(candidates, false);
    const surface = hits.find(({ object }) => object instanceof THREE.Mesh);
    const depthTolerance = !surface ? 0 : camera instanceof THREE.OrthographicCamera ? (camera.top - camera.bottom) / camera.zoom / height
      : 2 * surface.distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / height;
    const primitive = hits.find(({ object, distance }) => !(object instanceof THREE.Mesh) &&
      (!surface || distance <= surface.distance + depthTolerance));
    return (primitive ?? surface)?.object.userData.record;
  }

  setCamera(settings);
  return {
    canvas: renderer.domElement, resize, drawNow, setCamera, snapshot, setRecords, setSelection, frame, pick, connectControls,
    dispose() {
      if (frameRequest !== undefined) cancelAnimationFrame(frameRequest);
      controls?.dispose(); clear(); preview.clear(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}

export function renderViewImage(camera: SceneCamera, records: readonly SceneRecord[], width: number, height: number,
  upAxis: 'Y' | 'Z', representation: SceneRepresentation, fit = false) {
  const stage = createScene(upAxis, { forExport: true });
  try {
    stage.resize(width, height);
    stage.setCamera(camera);
    stage.setRecords(records, representation);
    if (fit) stage.frame();
    stage.drawNow();
    const result = document.createElement('canvas');
    result.width = width;
    result.height = height;
    const context = result.getContext('2d');
    if (!context) throw new Error('Canvas 2D rendering is unavailable.');
    context.drawImage(stage.canvas, 0, 0);
    return result;
  } finally {
    stage.dispose();
  }
}
