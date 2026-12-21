const nativeBodies = new WeakMap();
export const nativeGeometry = body => nativeBodies.get(body);

export function createCad(rhino) {
  const owned = new Set();
  function body(native, lines, triangles = []) {
    if (!native?.isValid) {
      native?.delete();
      throw new Error('Could not construct valid Rhino geometry.');
    }
    const immutablePoints = points => Object.freeze(points.map(p => Object.freeze([...p])));
    const pointAt = native instanceof rhino.Curve ? u => {
      const [start, end] = native.domain;
      return native.pointAt(start + (end - start) * u);
    } : undefined;
    const item = Object.freeze({
      lines: Object.freeze(lines.map(immutablePoints)), triangles: immutablePoints(triangles), pointAt,
    });
    nativeBodies.set(item, native);
    owned.add(item);
    return item;
  }
  function curve(points) {
    return body(new rhino.PolylineCurve(points), [points]);
  }
  function sampledCurve(native) {
    if (!native) throw new Error('Could not construct a Rhino curve.');
    const [start, end] = native.domain;
    return body(native, [Array.from({ length: 65 }, (_, i) => native.pointAt(start + (end - start) * i / 64))]);
  }
  function spline(points, degree = 3) {
    return sampledCurve(rhino.NurbsCurve.create(false, degree, points));
  }
  function readCurves(bytes) {
    if (!(bytes instanceof Uint8Array)) throw new Error('Select a binary Rhino reference.');
    const doc = rhino.File3dm.fromByteArray(bytes);
    if (!doc) throw new Error('Could not open Rhino reference.');
    const objects = doc.objects();
    try {
      const curves = [];
      for (let i = 0; i < objects.count; i++) {
        const entry = objects.get(i);
        const geometry = entry.geometry();
        try {
          if (geometry instanceof rhino.Curve) curves.push(sampledCurve(geometry.duplicate()));
        } finally { geometry.delete(); entry.delete(); }
      }
      if (!curves.length) throw new Error('Rhino reference contains no curves.');
      return curves;
    } finally {
      // The table shadows Embind's delete() with deletion by Rhino object ID.
      Object.getPrototypeOf(rhino.File3dmObjectTable.prototype).delete.call(objects);
      doc.delete();
    }
  }
  function ruled(lower, upper, count = 40) {
    const surface = rhino.NurbsSurface.createRuledSurface(nativeGeometry(lower), nativeGeometry(upper));
    if (!surface) throw new Error('Ruled surface requires compatible curves.');
    try {
      const [u0, u1] = surface.domain(0);
      const [v0, v1] = surface.domain(1);
      const edge = v => Array.from({ length: count + 1 }, (_, i) => surface.pointAt(u0 + (u1 - u0) * i / count, v));
      const a = edge(v0);
      const b = edge(v1);
      const triangles = a.slice(1).flatMap((point, i) => [a[i], point, b[i+1], a[i], b[i+1], b[i]]);
      return body(rhino.Brep.createFromSurface(surface), [a, b, [a[0], b[0]], [a.at(-1), b.at(-1)]], triangles);
    } finally { surface.delete(); }
  }
  function box(origin, size) {
    if (size.some(n => !Number.isFinite(n) || n <= 0)) throw new Error('Box dimensions must be positive.');
    const [x, y, z] = origin;
    const [w, d, h] = size;
    const base = [[x,y,z], [x+w,y,z], [x+w,y+d,z], [x,y+d,z]];
    return extrude(base, h);
  }
  function extrude(base, height) {
    if (!Number.isFinite(height) || height <= 0 || base.length < 3) throw new Error('Invalid planar extrusion.');
    const profile = new rhino.PolylineCurve([...base, base[0]]);
    let solid;
    try { solid = rhino.Extrusion.create(profile, height, true); }
    finally { profile.delete(); }
    if (!solid) throw new Error('The extrusion profile must be planar.');
    const end = solid.pathEnd;
    const axis = solid.pathStart.map((start, i) => end[i] - start);
    const top = base.map(point => point.map((value, i) => value + axis[i]));
    const triangles = [];
    for (let i = 1; i < base.length - 1; i++) {
      triangles.push(base[0],base[i+1],base[i],top[0],top[i],top[i+1]);
    }
    for (let i = 0; i < base.length; i++) {
      const j = (i + 1) % base.length;
      triangles.push(base[i],base[j],top[j],base[i],top[j],top[i]);
    }
    return body(solid, [[...base,base[0]], [...top,top[0]], ...base.map((p,i) => [p,top[i]])], triangles);
  }
  function member(a, b, width) {
    const direction = b.map((value, i) => value - a[i]);
    const length = Math.hypot(...direction);
    if (!length || !Number.isFinite(width) || width <= 0) throw new Error('Invalid framing member.');
    const [x,y,z] = direction.map(value => value / length);
    const u = Math.abs(z) < .9 ? [-y,x,0] : [0,-z,y];
    const normal = Math.hypot(...u);
    const p = u.map(value => value / normal);
    const q = [y*p[2]-z*p[1], z*p[0]-x*p[2], x*p[1]-y*p[0]];
    const base = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) =>
      a.map((value, axis) => value + width/2*(p[axis]*i + q[axis]*j)));
    const result = extrude(base, length);
    const native = nativeGeometry(result);
    const end = native.pathEnd;
    const delta = native.pathStart.map((value, i) => end[i] - value);
    return delta.reduce((sum, value, i) => sum + value * direction[i], 0) >= 0 ?
      result : extrude(base.toReversed(), length);
  }
  return {
    api: Object.freeze({ curve, box, spline, readCurves, ruled, extrude, member }),
    prune(values) {
      const keep = new WeakSet();
      function visit(data) {
        if (!data || typeof data !== 'object' || keep.has(data) || ArrayBuffer.isView(data)) return;
        keep.add(data);
        if (nativeBodies.has(data)) return;
        for (const child of data instanceof Map ? data.values() : Object.values(data)) visit(child);
      }
      visit(values);
      for (const item of owned) {
        if (keep.has(item)) continue;
        nativeBodies.get(item).delete();
        nativeBodies.delete(item);
        owned.delete(item);
      }
    },
  };
}
