// Grid edge slots run around each panel: bottom, right, top, left.
function measureSide(refs, start, end, cell, byId, parseReference) {
  if (!refs?.length) return { diagnostic: 'Missing vertical side.' };
  const segments = new Map();
  const seen = new Set();
  let length = 0;
  for (const ref of refs) {
    const target = parseReference(ref);
    const edge = target?.modelId === cell.modelId ? byId.get(target.id) : undefined;
    if (!edge) return { diagnostic: 'Missing vertical edge reference.' };
    if (edge.type !== 'vertical edge' || seen.has(edge.id) || edge.endpoints?.length !== 2 ||
        !edge.cells?.flat().some(ref => {
          const incident = parseReference(ref);
          return incident?.modelId === cell.modelId && incident.id === cell.id;
        })) {
      return { diagnostic: 'Ambiguous vertical edge topology.' };
    }
    if (!Number.isFinite(edge.arcLength) || edge.arcLength <= 0) {
      return { diagnostic: 'Missing native arc length for ' + edge.id + '.' };
    }
    seen.add(edge.id);
    length += edge.arcLength;
    const [a, b] = edge.endpoints.map(point => point.join(','));
    for (const [from, to] of [[a, b], [b, a]]) {
      if (!segments.has(from)) segments.set(from, []);
      segments.get(from).push(to);
    }
  }
  const first = start.join(',');
  const last = end.join(',');
  if (first === last || segments.get(first)?.length !== 1 || segments.get(last)?.length !== 1 ||
      [...segments].some(([key, neighbors]) => key !== first && key !== last && neighbors.length !== 2)) {
    return { diagnostic: 'Vertical side does not form a chain between panel corners.' };
  }
  let current = first;
  let previous;
  let traversed = 0;
  while (current !== last && traversed < refs.length) {
    const next = segments.get(current).find(neighbor => neighbor !== previous);
    if (next === undefined) break;
    previous = current;
    current = next;
    traversed++;
  }
  return current === last && traversed === refs.length ? { length } :
    { diagnostic: 'Vertical side has disconnected segments.' };
}

function measurePanel(cell, byId, parseReference) {
  if (cell.diagnostic || cell.corners?.length !== 4 || cell.edges?.length !== 4) {
    return { diagnostic: 'Panel does not have four unambiguous corners and side slots.' };
  }
  const [bottomLeft, bottomRight, topRight, topLeft] = cell.corners;
  const right = measureSide(cell.edges[1], bottomRight, topRight, cell, byId, parseReference);
  const left = measureSide(cell.edges[3], bottomLeft, topLeft, cell, byId, parseReference);
  if (right.diagnostic || left.diagnostic) {
    return { diagnostic: [right.diagnostic && 'Right: ' + right.diagnostic,
      left.diagnostic && 'Left: ' + left.diagnostic].filter(Boolean).join(' ') };
  }
  return { leftSideLengthMm: left.length, rightSideLengthMm: right.length,
    maxSideLengthMm: Math.max(left.length, right.length) };
}

export function analysePanels(grid, objectRef, parseReference) {
  const byId = new Map(grid.map(record => [record.id, record]));
  return grid.filter(({ type }) => type === 'grid cell').map(cell => ({
    id: cell.id,
    name: cell.name,
    type: 'panel side-length analysis',
    'facade-area': cell['facade-area'],
    source: objectRef(cell.modelId, cell.id),
    parts: cell.parts,
    ...measurePanel(cell, byId, parseReference),
  }));
}
