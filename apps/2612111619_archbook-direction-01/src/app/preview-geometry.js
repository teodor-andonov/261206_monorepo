import * as THREE from 'three';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

// The published preview part is immutable. Authored attribute and Scene
// updates reuse it; a new preview produces new parts. Cache per WebGL stage
// so one stage's disposal cannot invalidate another stage's GPU resources.
export function previewGeometryCache() {
  const entries = new Map();
  function entry(part) {
    if (!entries.has(part)) entries.set(part, {});
    return entries.get(part);
  }
  function mesh(part, normals = false) {
    const data = entry(part);
    if (!data.mesh) {
      data.mesh = new THREE.BufferGeometry();
      data.mesh.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
      data.mesh.setIndex(new THREE.BufferAttribute(part.indices, 1));
      data.mesh.computeBoundingBox();
    }
    if (normals && !data.mesh.hasAttribute('normal')) data.mesh.computeVertexNormals();
    return data.mesh;
  }
  function line(part, infer) {
    const data = entry(part);
    if (data.line) return data.line;
    let lines = part.lines;
    if (!lines?.length && infer) {
      const edges = new THREE.EdgesGeometry(mesh(part), 22);
      lines = edges.getAttribute('position').array;
      edges.dispose();
    }
    if (!lines?.length) return;
    const geometry = new LineSegmentsGeometry().setPositions(lines);
    geometry.computeBoundingBox();
    return data.line = { geometry, lines };
  }
  function points(part) {
    const data = entry(part);
    if (!data.points) {
      data.points = new THREE.BufferGeometry();
      data.points.setAttribute('position', new THREE.BufferAttribute(part.points, 3));
      data.points.computeBoundingBox();
    }
    return data.points;
  }
  function retain(parts) {
    for (const [part, data] of entries) {
      if (parts.has(part)) continue;
      data.mesh?.dispose();
      data.line?.geometry.dispose();
      data.points?.dispose();
      entries.delete(part);
    }
  }
  return { mesh, line, points, retain, clear: () => retain(new Set()) };
}
