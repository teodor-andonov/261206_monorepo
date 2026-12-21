import { supports } from './supports.js';

export function validate(parameters) {
  if (typeof parameters.depth !== 'number' || parameters.depth < 10 || parameters.depth > 80) {
    return 'Support depth must be between 10 and 80 mm.';
  }
}

export function build({ cad, inputs, parameters, assignments, applyAssignments, scope, objectRef, fileRef }) {
  const assign = (records) => applyAssignments(records.map((record) => ({ ...record, modelId: 'canopy' })), assignments);
  if (scope === 'supports') return assign(supports(cad, parameters.depth, fileRef));
  const [sourceId, surface] = Object.entries(inputs.reference.geometry)[0];
  const reference = objectRef('reference', sourceId);
  const opening = surface.area;
  return assign([
    {
      id: 'canopy', name: 'Trimmed canopy', type: 'canopy', shape: surface,
      area: Math.round(opening), finish: 'anodised',
      derivedFrom: [reference], provenance: { file: fileRef('main.js'), function: 'build' },
    },
    ...supports(cad, parameters.depth, fileRef),
    { id: 'area-check', name: 'Canopy area check', type: 'measurement', role: 'analysis',
      area: Math.round(opening), passes: opening > 20_000,
      measures: [objectRef('canopy', 'canopy')] },
  ]);
}
