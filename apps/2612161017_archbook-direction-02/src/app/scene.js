import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { objectKey, objectReferenceKey, combinedObjectGroup, queryObjects } from '../core/object-query.js';
import { defaultCamera } from '../tools/project/views.js';
import { resolveScene, sceneFallbacks } from '../core/scene-representation.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { affectedGroups, drawableGroups } from './drawable-groups.js';
import { previewGeometryCache } from './preview-geometry.js';

const vector = (value) => new THREE.Vector3(...value);

function partHasAppearanceTarget(part, target) {
  const surface = part.positions?.length && part.indices?.length;
  const boundary = part.boundary ?? Boolean(surface);
  if (target === 'surfaces') return Boolean(surface || part.points?.length);
  if (target === 'curves') return !boundary && Boolean(part.lines?.length);
  return boundary && Boolean(part.lines?.length || (surface && part.inferEdges !== false));
}

export function createScene(upAxis = 'Z', { forExport = false } = {}) {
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
  const anchors = new Map();
  const bounds = new THREE.Box3();
  const boundsCentre = new THREE.Vector3();
  const boundsHalfSize = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const items = [];
  const preview = previewGeometryCache();
  let batches = { groups: [], bySelection: new Map() };
  const materials = new Map();
  let frameRequest;
  let camera;
  let navigationListener;
  let controls;
  let changeListener;
  let navigationEnabled = true;
  let rotationEnabled = true;
  let width = 1, height = 1;
  let settings = defaultCamera;
  let data = {};
  let background = sceneFallbacks.background;
  const legendColors = new Map();
  let resolveKey = objectKey;
  let selectionColor;
  let selectedKeys = new Set();

  function updateCamera() {
    const aspect = width / height;
    const distance = settings.verticalSize ?? 220;
    if (camera?.isOrthographicCamera) {
      camera.left = -distance * aspect / 2;
      camera.right = distance * aspect / 2;
      camera.top = distance / 2;
      camera.bottom = -distance / 2;
    } else if (camera) camera.aspect = aspect;
    camera?.updateProjectionMatrix();
  }

  function fitClippingPlanes() {
    if (bounds.isEmpty()) return;
    camera.getWorldDirection(direction);
    const centre = direction.dot(offset.copy(boundsCentre).sub(camera.position));
    const extent = Math.abs(direction.x) * boundsHalfSize.x + Math.abs(direction.y) * boundsHalfSize.y
      + Math.abs(direction.z) * boundsHalfSize.z;
    const padding = Math.max(1, extent * 0.05);
    const far = Math.max(1, centre + extent + padding);
    const near = Math.max(camera.isOrthographicCamera ? 0 : far * 1e-7, centre - extent - padding);
    if (near === camera.near && far === camera.far) return;
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }

  function setCamera(value) {
    settings = { ...defaultCamera, ...value };
    const old = controls;
    const orthographic = settings.projection === 'orthographic';
    camera = orthographic
      ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1e8)
      : new THREE.PerspectiveCamera(settings.fov ?? 38, width / height, 0.1, 1e8);
    camera.up.copy(vector(settings.up ?? (upAxis === 'Y' ? [0, 1, 0] : [0, 0, 1])));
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

  function snapshot() {
    const target = controls?.target.toArray() ?? settings.target;
    return {
      projection: camera.isOrthographicCamera ? 'orthographic' : 'perspective',
      position: camera.position.toArray(), target,
      fov: settings.fov ?? 38,
      verticalSize: (settings.verticalSize ?? 220) / (camera.zoom || 1),
      up: camera.up.toArray(),
    };
  }

  function connectControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = navigationEnabled;
    controls.enableRotate = rotationEnabled;
    controls.target.copy(vector(settings.target));
    controls.update();
    controls.addEventListener('change', () => {
      draw();
      if (navigationListener) navigationListener(snapshot());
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

  function appearance(kind, color, opacity, lineWidth = 1, unlit = false) {
    const key = [kind, color?.isColor ? color.getHexString() : color, opacity, lineWidth, unlit].join(':');
    if (!materials.has(key)) {
      const base = { color, opacity, transparent: opacity < 1 || kind === 'line', depthWrite: opacity >= 1 && kind !== 'line' };
      const surface = { ...base, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
      const material = kind === 'mesh'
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
    return materials.get(key);
  }

  function lineItem(lines, material) {
    const geometry = new LineSegmentsGeometry().setPositions(lines);
    geometry.computeBoundingBox();
    return new LineSegments2(geometry, material);
  }

  function updateGroup(group) {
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
        batch = new THREE.Mesh(mergeGeometries(unselected.map(({ geometry }) => geometry)), base);
      } else {
        const lines = new Float32Array(unselected.reduce((length, item) => length + item.userData.lines.length, 0));
        let offset = 0;
        for (const item of unselected) { lines.set(item.userData.lines, offset); offset += item.userData.lines.length; }
        batch = lineItem(lines, base);
      }
      batch.renderOrder = order;
      group.batch = batch;
      group.drawn.push(batch);
    }
    for (const object of group.drawn) objects.add(object);
  }

  function materialFor(item) {
    const { kind, base, width: lineWidth, selectionKey } = item.userData;
    if (!selectedKeys.has(selectionKey) || !selectionColor || base.opacity <= 0) return base;
    const color = kind === 'mesh' ? base.color.clone().lerp(new THREE.Color(selectionColor), 0.65) : selectionColor;
    return appearance(kind, color, Math.max(base.opacity, kind === 'mesh' ? 0.8 : 1), lineWidth, base.isMeshBasicMaterial === true);
  }

  function updateDrawables() {
    clearBatches();
    batches = drawableGroups(items);
    for (const group of batches.groups) updateGroup(group);
  }

  function addGeometry(part, styles, record, locked) {
    const key = objectKey(record);
    const bounds = anchors.get(key) ?? new THREE.Box3();
    const { surfaces, surfaceEdges, curves } = styles;
    let meshGeometry;
    if (part.positions?.length && part.indices?.length) {
      const geometry = preview.mesh(part, surfaces.show);
      bounds.union(geometry.boundingBox);
      meshGeometry = geometry;
      if (surfaces.show) {
        const material = appearance('mesh', surfaces.color, surfaces.opacity, 1, surfaces.unlit);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.userData = { record, selectionKey: key, kind: 'mesh', base: material, locked };
        items.push(mesh);
      }
    }
    const boundary = part.boundary ?? Boolean(part.positions?.length);
    const stroke = boundary ? surfaceEdges : curves;
    const line = stroke.show && preview.line(part, boundary && part.inferEdges !== false && Boolean(meshGeometry));
    if (line) {
      const { geometry, lines } = line;
      const lineWidth = stroke.thickness ?? 1;
      const material = appearance('line', stroke.color, stroke.opacity, lineWidth);
      const item = new LineSegments2(geometry, material);
      item.renderOrder = boundary ? 1 : 2;
      item.userData = { record, selectionKey: key, kind: 'line', base: material, boundary, lines, width: lineWidth, locked };
      items.push(item);
      bounds.union(item.geometry.boundingBox);
    }
    if (part.points?.length && surfaces.show) {
      const geometry = preview.points(part);
      const material = appearance('point', surfaces.color, surfaces.opacity);
      const item = new THREE.Points(geometry, material);
      item.userData = { record, selectionKey: key, kind: 'point', base: material, locked };
      items.push(item);
      bounds.union(geometry.boundingBox);
    }
    anchors.set(key, bounds);
  }

  function setRecords(records, view = {}, { selection, representation = resolveScene(records), visible } = {}) {
    clear();
    preview.retain(new Set(records.flatMap(record => record.parts ?? [])));
    data = view;
    legendColors.clear();
    resolveKey = objectReferenceKey(records);
    background = representation.background;
    ambient.intensity = representation.environment?.ambientIntensity ?? 2.2;
    sun.intensity = representation.environment?.sunIntensity ?? 2;
    renderer.setClearColor(background.color, background.show ? background.opacity : 0);
    const wanted = Array.isArray(view.models) ? new Set(view.models) : null;
    const selected = selection && new Set(selection.map(resolveKey));
    for (const record of records) {
      const key = objectKey(record);
      const styles = representation.byObject.get(key);
      const included = visible ? visible(record) : styles.object.visible &&
        (!wanted || wanted.has(record.modelId)) && (!selected || selected.has(key));
      if (!included) continue;
      const legend = view.legend;
      const geometry = legend?.geometry ?? 'surfaces';
      const legendTarget = styles[geometry];
      if (legend?.groupBy?.length && legendTarget?.show && legendTarget.opacity > 0 &&
          record.parts.some((part) => partHasAppearanceTarget(part, geometry))) {
        const groups = legend.groupMode === 'combined'
          ? [combinedObjectGroup(record, legend.groupBy)].filter(Boolean)
          : queryObjects([record], { groupBy: legend.groupBy }).groups;
        const legendColor = legendTarget.color?.isColor ? '#' + legendTarget.color.getHexString() : legendTarget.color;
        for (const { label } of groups) legendColors.set(JSON.stringify([label, legendColor]), [label, legendColor]);
      }
      for (const part of record.parts) addGeometry(part, styles, record, styles.object.locked);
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
      changeListener?.();
    });
  }

  function setSelection(references, color) {
    const next = new Set(references.map(resolveKey));
    if (color === selectionColor && next.size === selectedKeys.size && [...next].every((key) => selectedKeys.has(key))) return;
    const dirty = affectedGroups(batches.bySelection, selectedKeys, next, color !== selectionColor);
    selectionColor = color;
    selectedKeys = next;
    if (dirty.size) {
      for (const group of dirty) updateGroup(group);
      draw();
    }
  }

  function resize(w, h) {
    const nextWidth = Math.max(1, Math.round(w)), nextHeight = Math.max(1, Math.round(h));
    if (width === nextWidth && height === nextHeight && renderer.domElement.width === width && renderer.domElement.height === height) return;
    width = nextWidth;
    height = nextHeight;
    renderer.setSize(width, height, false);
    for (const material of materials.values()) if (material.isLineMaterial) material.resolution.set(width, height);
    updateCamera();
    draw();
  }

  function frame(selection) {
    const chosen = selection?.length ? selection.map(resolveKey) : [...anchors.keys()];
    const bounds = new THREE.Box3();
    chosen.forEach((key) => { if (anchors.has(key)) bounds.union(anchors.get(key)); });
    if (bounds.isEmpty()) return;
    const target = bounds.getCenter(new THREE.Vector3());
    const diagonal = Math.max(1, bounds.getSize(new THREE.Vector3()).length());
    const direction = camera.position.clone().sub(vector(snapshot().target)).normalize();
    setCamera({ ...snapshot(), target: target.toArray(),
      position: target.clone().addScaledVector(direction, diagonal * 1.65).toArray(), verticalSize: diagonal * 1.1 });
  }

  function pointerRay(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    const ray = new THREE.Raycaster();
    const span = camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom
      : 2 * camera.position.distanceTo(vector(snapshot().target)) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    ray.params.Line2 = { threshold: 6 };
    ray.params.Points.threshold = span / Math.max(1, rect.height) * 6;
    ray.setFromCamera(pointer, camera);
    return ray;
  }

  function pick(event) {
    const ray = pointerRay(event);
    const candidates = items.filter(({ userData, material }) => !userData.locked && !userData.boundary && material.opacity > 0);
    const hits = ray.intersectObjects(candidates, false);
    const surface = hits.find(({ object }) => object.isMesh);
    const depthTolerance = !surface ? 0 : camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom / height
      : 2 * surface.distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / height;
    const primitive = hits.find(({ object, distance }) => !object.isMesh &&
      (!surface || distance <= surface.distance + depthTolerance));
    return (primitive ?? surface)?.object.userData.record;
  }

  function project(position) {
    const p = vector(position).project(camera);
    return [(p.x + 1) * width / 2, (1 - p.y) * height / 2];
  }

  function overlay(context, { paperScale } = {}) {
    const fontSize = paperScale === undefined ? Math.max(11, Math.min(width, height) * 0.025) : 3 * paperScale;
    context.font = fontSize + 'px Arial';
    context.textBaseline = 'middle';
    const unit = paperScale === undefined ? 1 : paperScale / 3;
    for (const annotation of data.annotations ?? []) {
      const bounds = annotation.object && anchors.get(resolveKey(annotation.object));
      if (annotation.object && (!bounds || bounds.isEmpty())) continue;
      const at = annotation.at ?? (bounds && bounds.getCenter(new THREE.Vector3()).toArray());
      context.strokeStyle = context.fillStyle = annotation.color ?? '#24372e';
      context.lineWidth = paperScale === undefined ? Math.max(1, fontSize * 0.09) : 0.3 * paperScale;
      if (annotation.from && annotation.to) {
        const from = project(annotation.from);
        const to = project(annotation.to);
        const shaft = new Path2D();
        shaft.moveTo(...from);
        shaft.lineTo(...to);
        let head;
        if (annotation.type === 'arrow') {
          const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
          head = new Path2D();
          head.moveTo(...to);
          for (const offset of [-0.55, 0.55]) head.lineTo(to[0] - 10 * unit * Math.cos(angle + offset), to[1] - 10 * unit * Math.sin(angle + offset));
          head.closePath();
        }
        context.stroke(shaft);
        if (head) context.fill(head);
      }
      if (at) {
        const [x, y] = project(at);
        if (annotation.type === 'point' || annotation.object) {
          const dot = new Path2D();
          dot.arc(x, y, 2.5 * unit, 0, Math.PI * 2);
          context.fill(dot);
        }
        if (annotation.text) {
          context.save();
          context.globalAlpha = background.opacity;
          context.strokeStyle = background.color;
          context.lineWidth = 4 * unit;
          context.strokeText(annotation.text, x + 7 * unit, y - 4 * unit);
          context.restore();
          context.fillText(annotation.text, x + 7 * unit, y - 4 * unit);
        }
      }
    }
    if (data.legend?.entries?.length || legendColors.size) {
      const legend = data.legend;
      const size = legend.compact !== false ? Math.max(10, fontSize * 0.66) : fontSize;
      const values = legend.entries ?? [...legendColors.values()].sort(([a], [b]) => a.localeCompare(b));
      const rows = Math.max(1, Math.floor(height / (size * 1.4)) - 2);
      const entries = values.length <= rows ? values
        : [...values.slice(0, rows - 1), ['+' + (values.length - rows + 1) + ' more']];
      const x = fontSize;
      context.font = size + 'px Arial';
      let y = height - (entries.length + 1) * size * 1.4;
      if (legend.compact === false) {
        context.fillStyle = '#263a31';
        context.fillText(legend.title ?? legend.groupBy?.at(-1) ?? '', x, y);
      }
      for (const [label, color] of entries) {
        y += size * 1.35;
        if (color) {
          context.fillStyle = color;
          context.fillRect(x, y - size * 0.38, size * 0.8, size * 0.76);
        }
        context.fillStyle = '#263a31';
        context.fillText(legend.labels?.[label] ?? label, x + size + 3, y);
      }
    }
  }

  setCamera(settings);
  return {
    canvas: renderer.domElement, resize, drawNow, setCamera, snapshot, setRecords, setSelection, frame, pick, connectControls, overlay,
    setRotationEnabled(enabled) {
      rotationEnabled = enabled;
      if (controls) controls.enableRotate = enabled;
    },
    onChange(callback) { changeListener = callback; },
    onNavigation(callback) { navigationListener = callback; },
    setNavigationEnabled(enabled) { navigationEnabled = enabled; if (controls) controls.enabled = enabled; },
    dispose() {
      if (frameRequest !== undefined) cancelAnimationFrame(frameRequest);
      controls?.dispose(); clear(); preview.clear(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}

export async function renderViewImage(view, records, width, height, upAxis, { representation, paperScale } = {}) {
  const stage = createScene(upAxis, { forExport: true });
  try {
    stage.resize(width, height);
    stage.setCamera(view.camera);
    stage.setRecords(records, view, { representation });
    stage.drawNow();
    const result = document.createElement('canvas');
    result.width = width;
    result.height = height;
    const context = result.getContext('2d');
    context.drawImage(stage.canvas, 0, 0);
    stage.overlay(context, { paperScale });
    return result;
  } finally {
    stage.dispose();
  }
}
