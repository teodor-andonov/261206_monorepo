import { buildBeam, buildsBeam } from './beams.js';
import { edgeFrame } from './member.js';
import { buildMullion, buildsMullion } from './mullions.js';
import { buildTransom, buildsTransom } from './transoms.js';
import { buildFinPanels } from './fin-panels.js';
import { measureProfile } from './fin-profile.js';
import { roundedCanopyFin } from './fins-canopy.js';
import { lowerMainFin } from './fins-lower-main.js';
import { upperMainFin } from './fins-upper-main.js';
import { upperSmallFin } from './fins-upper-small.js';
import { buildGlazingCap, glazingCapSources } from './caps-glazing.js';
import { bandSeams, buildBandCap } from './caps-top-band.js';
import { buildCappingPanel, cappingCells } from './cladding-capping.js';
import { facadeFaoParts, faoCells } from './fao-module-facade.js';
import { rampFaoParts } from './fao-module-ramp.js';

const modules = [
  { type: 'beam', label: 'Beams', file: 'beams.js', match: buildsBeam, build: buildBeam },
  { type: 'mullion', label: 'Mullions', file: 'mullions.js', match: buildsMullion, build: buildMullion },
  { type: 'transom', label: 'Transoms', file: 'transoms.js', match: buildsTransom, build: buildTransom },
];

const fins = [upperMainFin, lowerMainFin, roundedCanopyFin, upperSmallFin];

function appendFins(result, { cad, records, parameters, report, objectRef, fileRef }) {
  const { tolerance } = parameters;
  for (const module of fins) {
    const dimensions = parameters[module.parameter];
    const runs = module.runs(records, dimensions, tolerance);
    const phase = 'Creating ' + module.label.toLowerCase();
    report(phase, 0, runs.length);
    for (const [index, { sources, nodes, slot, error }] of runs.entries()) {
      const [source] = sources;
      const sourceId = source.id;
      const area = source['facade-area'];
      const id = [module.type, sourceId, slot].filter((value) => value !== undefined).join('-');
      const properties = { 'facade-area': area, u: source.u, v: source.v, ...dimensions, finAssemblyId: id,
        reviewCategory: module.label, ...(slot && { slot, fraction: slot / (dimensions.interiorCount + 1) }) };
      const derivedFrom = sources.map(({ modelId, id }) => objectRef(modelId, id));
      const provenance = { file: fileRef(module.file), function: 'profile' };
      try {
        if (error) throw error;
        const profile = module.profile(nodes, dimensions, tolerance);
        const measurements = measureProfile(profile);
        const panels = buildFinPanels(cad, profile, dimensions.width, tolerance);
        for (const [panelIndex, { shape, role, band, section, region, piece, panelOutline }] of panels.entries()) {
          const panelId = [id, band, section, region, piece].join('-');
          result.push({ id: panelId, name: panelId, type: module.type, role, layer: module.label, shape,
            ...properties, ...(panelIndex === 0 && measurements), ...(panelOutline && { panelOutline }),
            band, section, projection: profile.projection, derivedFrom, provenance });
        }
      } catch (error) {
        result.push({ id, name: id, type: 'diagnostic', ...properties, derivedFrom, provenance,
          diagnostic: id + ': ' + error.message });
      }
      if ((index + 1) % 100 === 0 || index + 1 === runs.length) report(phase, index + 1, runs.length);
    }
  }
}

function appendDetails(result, { cad, records, parameters, report, objectRef, fileRef }) {
  const { tolerance, glazingCap, cappingBand, bandCap, facadeFao, rampFao } = parameters;
  const bandCells = cappingCells(records);
  const groups = [
    { type: 'glazing-cap', label: 'Glazing caps', file: 'caps-glazing.js', dimensions: glazingCap,
      jobs: glazingCapSources(records, glazingCap).map((edge) => ({ sources: [edge],
        parts: () => [{ build: () => buildGlazingCap(cad, edge, glazingCap, tolerance) }] })) },
    { type: 'lower-cone-band-panel', label: 'Capping panels', file: 'cladding-capping.js', dimensions: cappingBand,
      jobs: bandCells.map((cell) => ({ sources: [cell],
        parts: () => [{ build: () => buildCappingPanel(cad, cell, cappingBand, tolerance) }] })) },
    { type: 'bottom-band-seam-cap', label: 'Capping seam caps', file: 'caps-top-band.js', dimensions: bandCap,
      jobs: bandSeams(records, bandCells, objectRef).map(({ edge, pair }) => ({
        sources: [edge, ...pair.map(({ cell }) => cell)],
        parts: () => [{ build: () => buildBandCap(cad, pair, cappingBand, bandCap, tolerance) }],
      })) },
    { type: 'facade-fao', label: 'Facade FAO', file: 'fao-module-facade.js', dimensions: facadeFao,
      jobs: faoCells(records, 'bot').map((cell) => ({ sources: [cell],
        parts: () => facadeFaoParts(cell, facadeFao, tolerance) })) },
    { type: 'ramp-fao', label: 'Ramp FAO', file: 'fao-module-ramp.js', dimensions: rampFao,
      jobs: faoCells(records, 'top').map((cell) => ({ sources: [cell],
        parts: () => rampFaoParts(cell, rampFao, tolerance) })) },
  ];
  for (const { type, label, file, dimensions, jobs } of groups) {
    const phase = 'Creating ' + label;
    const provenance = { file: fileRef(file) };
    report(phase, 0, jobs.length);
    for (const [index, { sources, parts }] of jobs.entries()) {
      const [source] = sources;
      const id = type + '-' + source.id;
      const properties = {
        'facade-area': source['facade-area'], u: source.u, v: source.v, ...dimensions,
        layer: label, reviewCategory: label, provenance,
        derivedFrom: sources.map((record) => objectRef(record.modelId, record.id)),
      };
      const built = [];
      try {
        for (const { role, slot, build, ...part } of parts()) {
          const partId = [id, role, slot].filter((value) => value !== undefined).join('-');
          built.push({ id: partId, name: partId, type, ...properties, ...part, role, slot, shape: build(cad) });
        }
        result.push(...built);
      } catch (error) {
        for (const { shape } of built) shape.dispose();
        result.push({ id, name: id, type: 'diagnostic', ...properties, diagnostic: id + ': ' + error.message });
      }
      if ((index + 1) % 100 === 0 || index + 1 === jobs.length) report(phase, index + 1, jobs.length);
    }
  }
}

export function build({ objectRef, fileRef, cad, inputs, parameters, report }) {
  const result = [];
  const { tolerance } = parameters;
  for (const module of modules) {
    const edges = inputs.grid.records.filter(module.match);
    const dimensions = parameters[module.type];
    const counters = new Map();
    const phase = 'Creating ' + module.type + 's';
    report(phase, 0, edges.length);
    for (const [index, edge] of edges.entries()) {
      const { 'facade-area': area, u, v } = edge;
      const ordinal = counters.get(area) ?? 0;
      counters.set(area, ordinal + 1);
      const id = area + '-' + module.type + '_' + ordinal;
      const properties = { 'facade-area': area, u, v, ...dimensions };
      const derivedFrom = [objectRef(edge.modelId, edge.id)];
      const provenance = { file: fileRef(module.file), function: module.build.name };
      try {
        const shape = module.build(cad, edgeFrame(edge, tolerance), dimensions, tolerance);
        result.push({ id, name: id, type: module.type, layer: module.label, shape,
          ...properties, reviewCategory: module.label, derivedFrom, provenance });
      } catch (error) {
        result.push({ id, name: id, type: 'diagnostic', ...properties, derivedFrom, provenance, diagnostic: id + ': ' + error.message });
      }
      if ((index + 1) % 100 === 0 || index + 1 === edges.length) report(phase, index + 1, edges.length);
    }
  }
  appendFins(result, { cad, records: inputs.grid.records, parameters, report, objectRef, fileRef });
  appendDetails(result, { cad, records: inputs.grid.records, parameters, report, objectRef, fileRef });
  return result;
}
