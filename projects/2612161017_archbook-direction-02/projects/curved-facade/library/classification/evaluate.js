export function evaluate({ inputs, parameters: { glazingLimit = 110 }, componentRef }) {
  if (!Number.isFinite(glazingLimit) || glazingLimit < 0) throw new Error('Set a nonnegative glazing limit.');
  return { objects: inputs.grid.objects.map(({ parts, ...cell }) => ({
    ...cell,
    type: 'classified-cell', layer: 'Classification',
    panelClass: cell.planarityMm <= glazingLimit ? 'glazed' : 'opaque',
    glazingLimitMm: glazingLimit,
    source: componentRef(inputs.grid.componentId, cell.id),
  })) };
}
