const ink = '#1e3038';
const secondary = '#4b626c';
const rule = '#a0b3b8';
const accent = '#126367';

function text(id, name, value, x, y, width, { size = 3.2, bold = false, color = ink, align = 'left' } = {}) {
  return { id, name, type: 'text', text: value, x, y, width, height: size * 1.3, size, bold, color, align, zIndex: 1 };
}

function rectangle(id, x, y, width, height, color) {
  return { id, name: id, type: 'rectangle', x, y, width, height, color };
}

function scaleBar(scale, y) {
  const distanceMm = [5000, 2500, 1000, 500, 250, 100, 50, 10, 1].find(distance => distance / scale <= 50);
  if (distanceMm === undefined) return [];
  const span = distanceMm / scale;
  return [
    rectangle('scale-left', 12, y, span / 2, 1.25, ink),
    rectangle('scale-right', 12 + span / 2, y, span / 2, 1.25, rule),
    text('scale-origin', 'Scale bar origin', '0', 12, y + 2, 8, { size: 2.8 }),
    text('scale-distance', 'Scale bar distance', distanceMm >= 1000 ? distanceMm / 1000 + ' m' : distanceMm + ' mm',
      12 + span, y + 2, 18, { size: 2.8 }),
  ];
}

const number = (value, digits) => value.toFixed(digits);
const panelMark = ({ floor, bay }) => 'F' + floor + '–B' + bay;

export function evaluate({ inputs: { assembly, framing }, parameters, authoredProperties, componentRef }) {
  const { sheetWidth = 297, sheetHeight = 210, facadeScale = 125, analysisScale = 175, detailScale = 40 } = parameters;
  if (!(sheetWidth >= 250 && sheetHeight >= 180) || ![sheetWidth, sheetHeight].every(Number.isFinite)) {
    throw new Error('Set a sheet width of at least 250 mm and height of at least 180 mm.');
  }
  const panels = assembly.objects.filter(object => object.type === 'panel');
  const members = framing.objects.filter(object => object.type === 'frame');
  if (!panels.length || !members.length) throw new Error('Connect facade panels and framing.');
  const panelRefs = panels.map(object => componentRef(assembly.componentId, object.id));
  const memberRefs = members.map(object => componentRef(framing.componentId, object.id));
  const width = sheetWidth - 24;
  const glazedCount = panels.filter(panel => panel.panelClass === 'glazed').length;
  const area = panels.reduce((sum, panel) => sum + panel.areaM2, 0);
  const maxDeviation = Math.max(...panels.map(panel => panel.cellPlanarityMm));
  const minDeviation = Math.min(...panels.map(panel => panel.cellPlanarityMm));
  const glazingLimitMm = panels[0].glazingLimitMm;

  function drawing(id, name, sheet, subtitle, { views = [], elements = [], notes, hasScaleBar, panelCount = panels.length }) {
    const { title = name, labelX = 12, labelY = sheetHeight - 27,
      viewX = views[0]?.rect.x, viewY = views[0]?.rect.y,
      viewWidth = views[0]?.rect.width, viewHeight = views[0]?.rect.height,
      viewScale = views[0]?.paperScale } = authoredProperties[id] ?? {};
    if (typeof title !== 'string' || ![labelX, labelY].every(Number.isFinite) ||
        (views.length && (![viewX, viewY].every(Number.isFinite) ||
          ![viewWidth, viewHeight, viewScale].every(value => Number.isFinite(value) && value > 0)))) {
      throw new Error('Set text, finite positions, positive dimensions and a positive scale for ' + name + '.');
    }
    if (views.length) {
      views[0] = { ...views[0], rect: { x: viewX, y: viewY, width: viewWidth, height: viewHeight }, paperScale: viewScale };
    }
    const footer = sheetHeight - 15;
    const artwork = [
      text('series', 'Drawing series', 'CURVED FACADE STUDY  /  ENVELOPE', 12, 8, width, { size: 2.8, bold: true, color: accent }),
      text('title', 'Title', title, 12, 14, width, { size: 7, bold: true }),
      text('subtitle', 'Drawing description', subtitle, 12, 24, width, { size: 3.1, color: secondary }),
      rectangle('header-rule', 12, 31, width, 0.35, accent),
      ...elements,
      ...(hasScaleBar ? scaleBar(viewScale, sheetHeight - 38) : []),
      rectangle('footer-rule', 12, footer, width, 0.22, rule),
      text('footer', 'Drawing status', 'FACADE DESIGN STUDY   /   SCHEMATIC', 12, footer + 3, width, { size: 2.8, color: secondary }),
      text('sheet-number', 'Sheet number', sheet, sheetWidth - 44, footer + 2.4, 32, { size: 3.6, bold: true, align: 'right' }),
    ];
    const edits = { title: ['title'] };
    if (notes) {
      artwork.push(text('notes', 'Drawing notes', notes(viewScale), labelX, labelY, width, { size: 3, color: secondary }));
      edits.notes = ['labelX', 'labelY'];
    }
    if (views.length) edits[views[0].id] = ['viewX', 'viewY', 'viewWidth', 'viewHeight', 'viewScale'];
    return {
      id, name, type: 'drawing', title, labelX, labelY, panelCount,
      ...(views.length && { viewX, viewY, viewWidth, viewHeight, viewScale }),
      canvas: { schemaVersion: 1, bounds: { width: sheetWidth, height: sheetHeight }, background: '#ffffff',
        views, scenes: [], elements: artwork, edits },
    };
  }

  function representation(id, name, viewId, sceneId, objects, rect, paperScale, legend = false) {
    return { id, name, representation: { viewId, sceneId }, objects, rect, paperScale, legend };
  }

  const overview = drawing('facade', 'Facade elevation', 'E-101', 'Street elevation  /  panel and framing layout', {
    views: [representation('elevation', 'Elevation', 'elevation', 'technical', [...panelRefs, ...memberRefs],
      { x: 12, y: 36, width, height: sheetHeight - 68 }, facadeScale)],
    hasScaleBar: true,
    notes: scale => '1:' + scale + ' at original sheet size   ·   ' + panels.length + ' panels   ·   ' +
      members.length + ' framing members   ·   ' + number(area, 1) + ' m² panel mid-surface area',
  });

  const split = (width - 8) / 2;
  const analysis = drawing('analysis', 'Panel rationalisation', 'E-102', 'Glazing suitability and curvature across the facade', {
    views: [
      representation('class-map', 'Classification map', 'elevation', 'linework', panelRefs,
        { x: 12, y: 46, width: split, height: sheetHeight - 82 }, analysisScale, true),
      representation('deviation-map', 'Planarity map', 'elevation', 'planarity', panelRefs,
        { x: 20 + split, y: 46, width: split, height: sheetHeight - 82 }, analysisScale, true),
    ],
    elements: [
      text('classification-heading', 'Classification heading', 'PANEL CLASS', 12, 37, split, { size: 3, bold: true }),
      text('planarity-heading', 'Planarity heading', 'CELL DEVIATION FROM TANGENT PLANE · mm', 20 + split, 37, split, { size: 3, bold: true }),
    ],
    notes: () => glazedCount + ' glazed ≤ ' + glazingLimitMm + ' mm   ·   ' + (panels.length - glazedCount) +
      ' opaque > ' + glazingLimitMm + ' mm   ·   sampled cell deviation ' + number(minDeviation, 1) + '–' + number(maxDeviation, 1) + ' mm',
  });

  const target = [6220, -1560, 5725];
  const distance = panel => Math.hypot(...panel.planeOrigin.map((value, axis) => value - target[axis]));
  const selected = panels.reduce((closest, panel) => distance(panel) < distance(closest) ? panel : closest);
  const related = members.filter(member => member.direction === 'horizontal'
    ? member.bay === selected.bay - 1 && [selected.floor - 1, selected.floor].includes(member.floor)
    : member.floor === selected.floor - 1 && [selected.bay - 1, selected.bay].includes(member.bay));
  const mullion = related.find(member => member.memberType === 'Mullion');
  const sectionWidth = width - split - 14;
  const sectionX = 26 + split;
  const sectionElements = [
    text('assembly-heading', 'Assembly heading', panelMark(selected) + '  /  PANEL AND FOUR EDGE MEMBERS', 12, 37, split, { size: 3, bold: true }),
    text('section-heading', 'Section heading', 'MULLION PROFILE  /  TRANSVERSE SECTION', sectionX, 37, sectionWidth, { size: 3, bold: true }),
    text('panel-material', 'Panel material', selected.material + '  ·  ' + selected.thicknessMm + ' mm nominal', sectionX, 116, sectionWidth),
    text('panel-joint', 'Joint width', 'Nominal panel-to-panel joint  ' + selected.joint + ' mm', sectionX, 124, sectionWidth),
  ];
  if (mullion) {
    const factor = Math.min(0.5, (sectionWidth - 16) / mullion.widthMm, 52 / mullion.depthMm);
    const w = mullion.widthMm * factor, d = mullion.depthMm * factor;
    const flange = mullion.flangeMm * factor, web = mullion.webMm * factor, shoulder = (w - web) / 2;
    const x = sectionX + (sectionWidth - w) / 2;
    sectionElements.push({
      id: 'mullion-profile', name: 'Mullion section', type: 'path', x: x - 1, y: 48, width: w + 2, height: d + 2,
      d: 'M 1 1 h ' + w + ' v ' + flange + ' h ' + -shoulder + ' v ' + (d - flange) +
        ' h ' + -web + ' v ' + (flange - d) + ' h ' + -shoulder + ' Z',
      color: '#dce9eb', stroke: accent, strokeWidth: 0.35,
    }, text('profile-dimensions', 'Profile dimensions', 'Aluminium T-section  ·  ' + mullion.widthMm + ' × ' + mullion.depthMm + ' mm',
      sectionX, 106, sectionWidth));
  }
  const detail = drawing('detail', 'Typical panel assembly', 'E-201', 'Panel envelope and framing profiles', {
    views: [representation('assembly-detail', 'Panel assembly', 'detail', 'technical',
      [componentRef(assembly.componentId, selected.id), ...related.map(object => componentRef(framing.componentId, object.id))],
      { x: 12, y: 45, width: split, height: sheetHeight - 79 }, detailScale)],
    elements: sectionElements,
    notes: scale => 'Assembly 1:' + scale + ' at original sheet size   ·   Profile diagram dimensioned in mm',
    panelCount: 1,
  });

  const schedules = [];
  const rowsPerPage = Math.floor((sheetHeight - 74) / 6.4);
  for (let offset = 0; offset < panels.length; offset += rowsPerPage) {
    const page = schedules.length + 1;
    const rows = panels.slice(offset, offset + rowsPerPage);
    const columns = [
      ['Panel', 0, 0.11, panelMark],
      ['Class', 0.11, 0.14, panel => panel.panelClass],
      ['Width mm', 0.25, 0.13, panel => number(panel.widthMm, 1)],
      ['Height mm', 0.38, 0.13, panel => number(panel.heightMm, 1)],
      ['Area m²', 0.51, 0.11, panel => number(panel.areaM2, 3)],
      ['Azimuth °', 0.62, 0.12, panel => number(panel.azimuthDeg, 1)],
      ['Tilt °', 0.74, 0.1, panel => number(panel.tiltDeg, 1)],
      ['Cell dev. mm', 0.84, 0.16, panel => number(panel.cellPlanarityMm, 2)],
    ];
    const table = [rectangle('table-heading', 12, 37, width, 8, '#dce9eb')];
    rows.forEach((_, index) => {
      if (index % 2 === 0) table.push(rectangle('row-' + index, 12, 45 + index * 6.4, width, 6.4, '#f0f5f5'));
    });
    columns.forEach(([heading, start, span, value], index) => {
      const x = 14 + start * width, w = span * width - 4;
      const align = index < 2 ? 'left' : 'right';
      table.push(text('column-' + index, heading, heading, x, 39.3, w, { size: 2.9, align, bold: true }));
      rows.forEach((panel, row) => {
        table.push(text('value-' + index + '-' + row, heading + ' ' + panelMark(panel), value(panel), x, 46.7 + row * 6.4, w, { size: 3, align }));
      });
    });
    schedules.push(drawing(page === 1 ? 'schedule' : 'schedule-' + page, 'Panel schedule' + (page > 1 ? ' · ' + page : ''),
      'E-' + (300 + page), 'Panels ' + (offset + 1) + '–' + (offset + rows.length) + ' of ' + panels.length +
      '  /  dimensions and net area of jointed panel mid-surfaces', {
      elements: [{ id: 'table', name: 'Panel measurements', type: 'group', x: 0, y: 0, width: sheetWidth,
        height: sheetHeight - 29, children: table }],
      notes: () => 'Cell deviation from centre tangent plane, 9 × 9 samples   ·   Azimuth clockwise from +Y   ·   Total ' + number(area, 2) + ' m²',
      panelCount: rows.length,
    }));
  }
  return { objects: [overview, analysis, detail, ...schedules] };
}
