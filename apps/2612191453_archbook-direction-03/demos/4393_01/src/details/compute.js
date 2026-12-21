import { model, number, records, ref, rows } from '../domain.js';
import { buildFinPanels, nominalFinFaces } from './fin-panels.js';
import { measureProfile } from './fin-profile.js';
import { edgeFrame } from './member.js';

const dimensionsLabel = key => key[0].toUpperCase() + key.slice(1).replace(/[A-Z]/g, letter => ' ' + letter.toLowerCase());

export function detailCompute({ type, label, file, defaults, jobs, color }) {
  const controls = [
    model('grid', 'Tagged grid'), model('target', label, 'write'),
    { key: 'scope', label: 'Detail extent', type: 'options', default: 'window', options: [
      { value: 'window', label: 'Six-bay review window' },
      { value: 'assembly', label: 'Lower curtain wall study' }, { value: 'full', label: 'Full facade' },
    ] },
    number('tolerance', 'Modelling tolerance (mm)', 1, 0.001),
    { key: 'dimensions', label: 'Dimensions', type: 'group', controls: Object.entries(defaults).map(([key, value]) =>
      number(key, dimensionsLabel(key) + (['interiorCount', 'excludedCourse'].includes(key) ? '' : ' (mm)'), value)) },
  ];
  async function run({ cad: geometry, input, config }) {
    const { grid, target, tolerance, scope } = config;
    const dimensions = Object.fromEntries(Object.keys(defaults).map(key => [key, config[key]]));
    const { cad, own } = await geometry.engine('smlib');
    const available = records(input[grid], grid).filter(record => scope === 'full' || record.reviewWindow ||
      (scope === 'assembly' && record['facade-area'] === 'bot' && record.assemblyWindow));
    const result = jobs(available, dimensions, tolerance).flatMap(({ sources, suffix, properties, parts }) => cad.scope(() => {
      const source = sources[0];
      const id = [type, source.id, suffix].filter(value => value !== undefined).join('-');
      const base = {
        'facade-area': source['facade-area'], u: source.u, v: source.v, ...dimensions, ...properties,
        derivedFrom: sources.map(({ id }) => ref(grid, id)), sourceFile: 'src/details/' + file,
        color, layer: label, reviewCategory: label, lowerAssembly: source['facade-area'] === 'bot',
      };
      try {
        return parts(cad).map(({ shape, suffix, ...part }) => {
          const key = suffix === undefined || suffix === '' ? id : id + '-' + suffix;
          return { id: key, name: key, type, ...base, ...part, shape };
        });
      } catch (error) {
        return [{ id, name: id, type: 'diagnostic', ...base, diagnostic: error.message }];
      }
    }));
    try { return { [target]: rows(result, own) }; }
    catch (error) {
      for (const item of result) if (item.shape) own(item.shape);
      throw error;
    }
  }
  return { controls, run };
}

export function memberCompute(settings) {
  return detailCompute({
    ...settings,
    jobs: (records, dimensions, tolerance) => records.filter(settings.match).map(edge => ({
      sources: [edge],
      parts: cad => [{ shape: settings.build(cad, edgeFrame(edge, tolerance), dimensions, tolerance) }],
    })),
  });
}

export function finCompute(profile, defaults, color) {
  const detail = detailCompute({
    ...profile, defaults, color,
    jobs: (records, dimensions, tolerance) => profile.runs(records, dimensions, tolerance).map(({ sources, nodes, slot, error }) => ({
      sources, suffix: slot, properties: {
        finAssemblyId: [profile.type, sources[0].id, slot].filter(value => value !== undefined).join('-'),
        ...(slot ? { slot, fraction: slot / (dimensions.interiorCount + 1) } : {}),
      },
      parts(cad) {
        if (error) throw error;
        const elevation = profile.profile(nodes, dimensions, tolerance);
        const measurements = measureProfile(elevation);
        return buildFinPanels(cad, elevation, dimensions.width, tolerance)
          .map(({ band, section, region, piece, ...part }, index) => ({
            ...part, band, section, suffix: [band, section, region, piece].join('-'),
            projection: elevation.projection, ...(index === 0 && measurements),
          }));
      },
    })),
  });
  const studyTarget = { ...model('studyTarget', 'Full-facade fin study', 'write'), required: false };
  return {
    controls: [...detail.controls, studyTarget],
    async run(context) {
      const result = await detail.run(context);
      const { config, input } = context;
      if (!config.studyTarget) return result;
      const { cad, own } = await context.cad.engine('smlib');
      const { grid, studyTarget, tolerance } = config;
      const dimensions = Object.fromEntries(Object.keys(defaults).map(key => [key, config[key]]));
      const output = cad.scope(() => {
        const parts = profile.runs(records(input[grid], grid), dimensions, tolerance).flatMap(({ sources, nodes, slot, error }) => {
          const id = [profile.type, sources[0].id, slot].filter(value => value !== undefined).join('-');
          const base = { type: profile.type, derivedFrom: sources.map(({ id }) => ref(grid, id)), color,
            finish: { color, opacity: 1 },
            family: profile.label, depthBottom: dimensions.depthBottom, depthTop: dimensions.depthTop };
          try {
            if (error) throw error;
            const elevation = profile.profile(nodes, dimensions, tolerance);
            const metrics = measureProfile(elevation);
            const faces = nominalFinFaces(cad, elevation);
            return faces.map((shape, index) => ({
              id: id + '-' + index, shape, ...base, ...(index === 0 && metrics),
            }));
          } catch (failure) {
            return [{ id, ...base, diagnostic: failure.message }];
          }
        });
        return rows(parts, own);
      });
      const old = input[studyTarget];
      result[studyTarget] = { schema: { ...old.schema, ...output.schema },
        elements: [...old.elements.filter(({ values }) => values.type !== profile.type), ...output.elements] };
      return result;
    },
  };
}
