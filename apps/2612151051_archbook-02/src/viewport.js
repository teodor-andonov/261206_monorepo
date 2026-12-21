import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { geometryOf } from './dataset.js';
import { containsModel, modelColor } from './view.js';

export function createViewport(host, pick) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  const modelsById = new Map();
  const selectedMesh = new THREE.MeshStandardMaterial({ color: 0xe5a54f, side: THREE.DoubleSide });
  const selectedLine = new THREE.LineBasicMaterial({ color: 0xe5a54f });
  let lineColor = 0x526777;
  let lastPickState;
  scene.add(group, new THREE.HemisphereLight(0xffffff, 0x70777e, 2.5));
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(4, -6, 8);
  scene.add(light);
  const perspective = new THREE.PerspectiveCamera(42, 1, 0.01, 1000);
  const orthographic = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.01, 1000);
  let camera = perspective;
  let activeView;
  let viewKey = '';
  let scale = 25;
  let aspect = 1;
  let freeCamera;
  camera.up.set(0, 0, 1);
  camera.position.set(12, -18, 12);
  const orbit = new OrbitControls(camera, renderer.domElement);
  const ray = new THREE.Raycaster();
  const draw = () => renderer.render(scene, camera);
  orbit.addEventListener('change', draw);
  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    aspect = host.clientWidth / host.clientHeight;
    if (camera.isOrthographicCamera) {
      camera.left = -scale * aspect / 2;
      camera.right = scale * aspect / 2;
      camera.top = scale / 2;
      camera.bottom = -scale / 2;
    } else camera.aspect = aspect;
    camera.updateProjectionMatrix();
    draw();
  }
  new ResizeObserver(resize).observe(host);
  function theme() {
    scene.background = new THREE.Color(getComputedStyle(host).backgroundColor);
    lineColor = scene.background.getHSL({}).l < .45 ? 0xa3b9ce : 0x405970;
    if (lastPickState) update(...lastPickState);
    else draw();
  }
  document.addEventListener('testlab:themechange', theme);
  window.addEventListener('testlab:themechange', theme);
  let down;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (e.button || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - rect.left) / rect.width * 2 - 1,
      -(e.clientY - rect.top) / rect.height * 2 + 1), camera);
    const height = camera.isOrthographicCamera ? scale / camera.zoom :
      2 * camera.position.distanceTo(orbit.target) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
    ray.params.Line.threshold = 4 * height / rect.height;
    const hits = ray.intersectObjects([...modelsById.values()].flatMap(record => record.group.children.filter(shape => shape.visible)), false)
      .filter(item => item.distance >= camera.near && item.distance <= camera.far);
    const surface = hits.find(item => item.object.isMesh);
    const line = hits.find(item => item.object.isLine && (!surface || item.distance <= surface.distance + ray.params.Line.threshold));
    const hit = line ?? surface;
    pick(hit?.object.userData, e.shiftKey || e.ctrlKey || e.metaKey);
  });
  function frame(matches = () => true) {
    const box = new THREE.Box3();
    for (const record of modelsById.values()) {
      for (const shape of record.group.children) {
        if (shape.visible && matches(shape.userData)) box.expandByObject(shape);
      }
    }
    if (box.isEmpty()) return false;
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() / 2 || 1;
    const direction = camera.position.clone().sub(orbit.target).normalize();
    orbit.target.copy(center);
    camera.position.copy(center).addScaledVector(direction, radius * 3.2 / Math.min(1, aspect));
    scale = radius * 2.2 / Math.min(1, aspect);
    camera.near = activeView?.clip?.[0] ?? radius * .001;
    camera.far = activeView?.clip?.[1] ?? radius * 100;
    camera.updateProjectionMatrix();
    orbit.update();
    resize();
    return true;
  }
  function primitive(parent, points, material, lines, ids) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
    if (!lines) geometry.computeVertexNormals();
    const shape = lines ? new THREE.Line(geometry, material) : new THREE.Mesh(geometry, material);
    shape.userData = ids;
    parent.add(shape);
    return { shape, material };
  }
  function configure(view, id) {
    const key = JSON.stringify([id, view]);
    if (key === viewKey) return;
    viewKey = key;
    if (!activeView) freeCamera = { position: perspective.position.clone(), target: orbit.target.clone() };
    activeView = view;
    camera = view?.projection === 'orthographic' ? orthographic : perspective;
    orbit.object = camera;
    camera.zoom = 1;
    if (view) {
      const direction = new THREE.Vector3(...view.direction).normalize();
      camera.up.set(0, Math.abs(direction.z) > .99 ? 1 : 0, Math.abs(direction.z) > .99 ? 0 : 1);
      scale = view.scale ?? 25;
      orbit.target.set(...(view.target ?? [0,0,0]));
      const distance = view.distance ?? scale * 2;
      camera.position.copy(orbit.target).addScaledVector(direction, distance);
      if (camera.isPerspectiveCamera) camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(scale / (2 * distance)));
      camera.far = view.clip?.[1] ?? 1000;
      camera.near = view.clip?.[0] ?? .01;
      if (camera.isPerspectiveCamera && camera.near === 0) camera.near = Math.min(.001, camera.far / 2);
    } else {
      camera.up.set(0,0,1);
      camera.fov = 42;
      if (freeCamera) {
        camera.position.copy(freeCamera.position);
        orbit.target.copy(freeCamera.target);
      }
      camera.near = .01;
      camera.far = 1000;
    }
    orbit.update();
    resize();
  }
  function release(record) {
    group.remove(record.group);
    for (const shape of record.group.children) shape.geometry.dispose();
    for (const material of record.materials.values()) material.dispose();
  }

  function reshape(data, objectId, view, styleKey) {
    const materials = new Map();
    const model = new THREE.Group();
    group.add(model);
    function material(color, line) {
      const key = (line ? 'line/' : 'mesh/') + color;
      if (!materials.has(key)) materials.set(key, line ? new THREE.LineBasicMaterial({ color }) :
        new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }));
      return materials.get(key);
    }
    const elements = [];
    for (const element of data.elements ?? []) {
      const ids = { objectId, elementId: element.id };
      const shapes = [];
      for (const body of geometryOf(data, element)) {
        if (body.triangles.length && view?.style !== 'wireframe') {
          shapes.push(primitive(model, body.triangles, material(modelColor(view, data, element, 0x8a9db1), false), false, ids));
        }
        if (view?.showEdges === false && view.style !== 'wireframe' && body.triangles.length) continue;
        for (const line of body.lines) {
          shapes.push(primitive(model, line, material(modelColor(view, data, element, lineColor), true), true, ids));
        }
      }
      elements.push({ ids, shapes });
    }
    return { data, styleKey, elements, materials, group: model };
  }

  function update(models, isSelected, isVisible, view, viewId) {
    lastPickState = [models, isSelected, isVisible, view, viewId];
    configure(view, viewId);
    const styleKey = JSON.stringify([view?.style, view?.showEdges, view?.colorBy, view?.colors, lineColor]);
    const next = new Map(models.filter(([id]) => containsModel(view, id)));
    for (const [id, record] of modelsById) {
      if (next.get(id) === record.data && record.styleKey === styleKey) continue;
      release(record);
      modelsById.delete(id);
    }
    for (const [objectId, data] of next) {
      if (!modelsById.has(objectId)) modelsById.set(objectId, reshape(data, objectId, view, styleKey));
      for (const { ids, shapes } of modelsById.get(objectId).elements) {
        const visible = isVisible(ids);
        const selected = isSelected(ids);
        for (const { shape, material } of shapes) {
          shape.visible = visible;
          shape.material = selected ? (shape.isLine ? selectedLine : selectedMesh) : material;
        }
      }
    }
    draw();
  }
  theme();
  return { frame, update };
}
