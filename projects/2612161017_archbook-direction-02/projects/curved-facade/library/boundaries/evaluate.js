export async function evaluate({ readRhino, smlib }) {
  const [source, { cad, importRhino, publish }] = await Promise.all([readRhino('facade', { exact: true }), smlib()]);
  return { objects: ['bottom', 'top'].map(id => cad.scope(() => {
    const record = source.find(object => object.name.toLowerCase() === id);
    if (record?.native?.kind !== 'nurbs') {
      throw new Error('Expected a supported Rhino NURBS curve named ' + id + '. ' + (record?.exactError ?? ''));
    }
    let edge = importRhino(record.native);
    if (edge.start.x > edge.end.x) edge = edge.reversed();
    if (!(edge.start.x < edge.end.x)) throw new Error(id + ' must run along the facade span.');
    return publish({ id, name: record.name, type: 'boundary', layer: 'Boundaries',
      degree: record.native.degree, rhinoId: record.id, lengthMm: Number(edge.length.toFixed(1)) }, edge);
  })) };
}
