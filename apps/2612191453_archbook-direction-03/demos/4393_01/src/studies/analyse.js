import { model, number, records } from '../domain.js';
import { cross, dot, subtract } from '../details/member.js';
import { measurePanel } from './height.js';
import { familyColors, glassCategory, groupGlass } from './glass.js';

export const controls = [model('grid', 'Facade grid', 'write'),
  number('heightLimit', 'Height review limit (mm)', 4880), number('deviationLimit', 'Corner deviation review limit (mm)', 5)];

const colors = {
  'grid cell': '#aebfbc', 'vertical edge': '#546c73', 'horizontal edge': '#7c8794', 'opening edge': '#98806e',
};
const neutral = '#a0adb3';

export const categories = [
  ['glazing_fao', 'Glazing FAO', '#e1cb32'],
  ['glazing_fritted', 'Fritted glazing', '#416caa'],
  ['glazing_ground-floor', 'Ground-floor glazing', '#7ab873'],
  ['glazing_ground-doors', 'Glazed doors', '#e88e46'],
  ['glazing_regular', 'Elevated glazing', '#65c4d1'],
  ['glazing_shadow-box', 'Glazed shadow box', '#465796'],
  ['mep', 'MEP band', '#d93882'],
  ['cladding_profiled-alum', 'Profiled aluminium', '#969b9e'],
  ['unknown', 'Unclassified', neutral],
];
export const priorities = [
  ['a', 'Primary · floors and roof', '#dd006e'],
  ['b', 'Secondary · glazing and MEP', '#334bea'],
  ['c', 'Tertiary · intermediate divisions', '#36ad8b'],
];
export const heightBands = limit => [
  [limit, 'Standard · < ' + limit + ' mm', '#78ab55'],
  [Math.max(limit, 7000), 'Jumbo · ' + limit + '–< ' + Math.max(limit, 7000) + ' mm', '#d79d3d'],
  [Infinity, 'Oversized', '#b84442'],
];
export function deviationBands(limit) {
  const bounds = [[0.2, '#267a45'], [0.4, '#7eb757'], [0.6, '#c9be36'], [0.8, '#de8c35'], [1, '#cb6539']]
    .filter(([upper]) => upper < limit);
  bounds.push([limit, '#ae7755']);
  return [
    ...bounds.map(([upper, color], index) => [upper, (bounds[index - 1]?.[0] ?? 0) + '–< ' + upper + ' mm', color]),
    [Infinity, '≥ ' + limit + ' mm', '#b84442'],
  ];
}
export const bandIndex = (value, bands) => Number.isFinite(value)
  ? bands.findIndex(([upper]) => value < upper) : bands.length;
const bandColor = (value, bands) => bands[bandIndex(value, bands)]?.[2] ?? neutral;

function cornerDeviation(corners) {
  if (corners?.length !== 4) return undefined;
  const [a, b, c, d] = corners;
  const normal = cross(subtract(b, a), subtract(c, a));
  const length = Math.hypot(...normal);
  return length > 0 ? Math.abs(dot(subtract(d, a), normal)) / length : undefined;
}

export function run({ input, config }) {
  const { grid, heightLimit, deviationLimit } = config;
  const data = input[grid];
  const indexed = new Map(records(data, grid).map(record => [record.id, record]));
  const included = record => record.type === 'grid cell' && !record.tags.includes('none_canopy-entrance');
  const { families } = groupGlass([...indexed.values()].filter(record => included(record) && glassCategory(record)));
  const recurring = families.filter(({ cells }) => cells.length > 1);
  const marks = new Map(families.flatMap(({ cells }, index) => cells.map(({ id }) =>
    [id, { glassFamily: index + 1, glassCount: cells.length,
      glassColor: cells.length > 1 && index < familyColors.length ? familyColors[index] :
        index < recurring.length ? '#7a868a' : '#e5e8e9' }])));
  const heightScale = heightBands(heightLimit), deviationScale = deviationBands(deviationLimit);
  return { [grid]: {
    schema: { ...data.schema, isPanel: 'boolean', isGlass: 'boolean', panelization: 'boolean', divisionColor: 'text',
      detailGlass: 'boolean', glazingFinish: 'data',
      panelCategory: 'text', categoryColor: 'text', typeColor: 'text', heightMm: 'number', heightColor: 'text',
      deviationMm: 'number', deviationColor: 'text', heightDiagnostic: 'text',
      heightReviewLimit: 'number', deviationReviewLimit: 'number',
      glassFamily: 'number', glassCount: 'number', glassColor: 'text' },
    elements: data.elements.map(({ id, values }) => {
      const cell = indexed.get(id);
      const isPanel = included(cell);
      const isGlass = isPanel && Boolean(glassCategory(cell));
      const typeColor = colors[cell.type] ?? '#999999';
      const priority = cell.type === 'horizontal edge' && priorities.find(([key]) =>
        Object.values(cell.sourcePriority ?? {}).some(value => String(value).toLowerCase().trim() === key));
      const base = { ...values, isPanel, isGlass, typeColor,
        detailGlass: isGlass && values.assemblyWindow && cell['facade-area'] === 'bot',
        glazingFinish: { color: '#6d8d9f', opacity: 0.48 },
        panelization: isPanel || cell.assignmentKind === 'edge', divisionColor: priority?.[2] ??
          (isPanel ? '#e3e6e8' : '#a4aeb1') };
      if (!isPanel) return { id, values: base };
      const height = measurePanel(cell, indexed);
      const deviation = cornerDeviation(cell.corners);
      const classified = categories.filter(([tag]) => cell.tags.includes(tag));
      const [panelCategory, , categoryColor] = classified.length === 1 ? classified[0] : categories.at(-1);
      return { id, values: {
        ...base, panelCategory, categoryColor,
        ...(height.diagnostic ? { heightDiagnostic: height.diagnostic } : { heightMm: height.maxSideLengthMm }),
        ...(deviation === undefined ? {} : { deviationMm: deviation }),
        heightReviewLimit: heightLimit, deviationReviewLimit: deviationLimit,
        heightColor: bandColor(height.maxSideLengthMm, heightScale), deviationColor: bandColor(deviation, deviationScale),
        glassColor: isGlass ? neutral : '#535b60', ...marks.get(id),
      } };
    }),
  } };
}
