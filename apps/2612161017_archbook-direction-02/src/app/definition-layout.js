export function dependencyLayers(components) {
  const ids = new Set(components.map(({ id }) => id));
  const remaining = new Map([...components].sort((a, b) => a.id < b.id ? -1 : 1)
    .map(component => [component.id, component]));
  const layers = [];
  while (remaining.size) {
    const layer = [...remaining.values()].filter(({ inputs }) =>
      Object.values(inputs).every(id => !ids.has(id) || !remaining.has(id)));
    if (!layer.length) {
      // Keep cycles and their dependants visible so authored connections can be repaired.
      layers.push([...remaining.values()]);
      break;
    }
    layers.push(layer);
    for (const { id } of layer) remaining.delete(id);
  }
  // Align branches with their neighbours while retaining deterministic tie ordering.
  const consumers = new Map(components.map(({ id }) => [id, []]));
  for (const { id, inputs } of components) {
    for (const source of new Set(Object.values(inputs))) consumers.get(source)?.push(id);
  }
  const ranks = new Map();
  const rank = layer => layer.forEach(({ id }, index) => ranks.set(id, (index + .5) / layer.length));
  layers.forEach(rank);
  function sweep(ordered, neighbours) {
    for (const layer of ordered) {
      const scores = new Map(layer.map(component => {
        const positions = neighbours(component).filter(id => ranks.has(id)).map(id => ranks.get(id));
        return [component.id, positions.length ? positions.reduce((sum, value) => sum + value, 0) / positions.length : ranks.get(component.id)];
      }));
      layer.sort((a, b) => scores.get(a.id) - scores.get(b.id));
      rank(layer);
    }
  }
  sweep(layers.slice(1), ({ inputs }) => Object.values(inputs));
  sweep(layers.slice(0, -1).reverse(), ({ id }) => consumers.get(id));
  return layers;
}

const svgElement = name => document.createElementNS('http://www.w3.org/2000/svg', name);

export function dependencyRoutes(graph, cards, layers) {
  const routes = svgElement('svg');
  routes.classList.add('definition-routes');
  routes.setAttribute('aria-hidden', 'true');
  const depth = new Map(layers.flatMap((layer, index) => layer.map(({ id }) => [id, index])));
  const edges = layers.flat().flatMap(({ id, inputs }) => Object.entries(inputs)
    .filter(([, source]) => cards.has(source))
    .map(([role, source]) => ({ role, source, target: id, adjacent: depth.get(id) === depth.get(source) + 1 })));
  const bypassCount = edges.filter(edge => !edge.adjacent).length;
  graph.style.setProperty('--graph-bypass', `${bypassCount * 8}px`);
  graph.prepend(routes);

  function draw() {
    const origin = graph.getBoundingClientRect();
    if (!origin.width) return;
    const scale = origin.width / graph.offsetWidth;
    const bottom = Math.max(...[...cards.values()].map(({ card }) =>
      (card.getBoundingClientRect().bottom - origin.top) / scale));
    let lane = 0;
    routes.replaceChildren(...edges.map(({ role, source, target, adjacent }) => {
      const upstream = cards.get(source).output.getBoundingClientRect();
      const targetCard = cards.get(target);
      const downstream = (targetCard.inputPorts.get(role) ?? targetCard.card).getBoundingClientRect();
      const x1 = (cards.get(source).card.getBoundingClientRect().right - origin.left) / scale;
      const x2 = (targetCard.card.getBoundingClientRect().left - origin.left) / scale;
      const y1 = ((upstream.top + upstream.bottom) / 2 - origin.top) / scale;
      const y2 = ((downstream.top + downstream.bottom) / 2 - origin.top) / scale;
      const path = svgElement('path');
      const label = svgElement('title');
      label.textContent = source + ' to ' + target + ' (' + role + ')';
      path.append(label);
      if (adjacent) {
        const mid = (x1 + x2) / 2;
        path.setAttribute('d', `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2 - 4} ${y2}`);
      } else {
        // Keep skipped-stage and recovery edges in the gutters and below the cards.
        const y = bottom + 16 + lane * 8;
        const offset = 13 + (lane % 5) * 3;
        const a = x1 + offset, b = x2 - offset;
        const radius = 9, direction = Math.sign(b - a);
        path.setAttribute('d', `M ${x1} ${y1} H ${a - radius} Q ${a} ${y1} ${a} ${y1 + radius}
          V ${y - radius} Q ${a} ${y} ${a + direction * radius} ${y}
          H ${b - direction * radius} Q ${b} ${y} ${b} ${y - radius}
          V ${y2 + radius} Q ${b} ${y2} ${b + radius} ${y2} H ${x2 - 4}`);
        lane++;
      }
      const arrow = svgElement('path');
      arrow.setAttribute('d', `M ${x2 - 7} ${y2 - 3} L ${x2 - 3} ${y2} L ${x2 - 7} ${y2 + 3}`);
      const edge = svgElement('g');
      edge.dataset.edgeSource = source;
      edge.dataset.edgeTarget = target;
      edge.append(path, arrow);
      return edge;
    }));
  }
  const observer = new ResizeObserver(draw);
  observer.observe(graph);
  for (const { card } of cards.values()) observer.observe(card);
  draw();
  return () => observer.disconnect();
}
