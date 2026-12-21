import { hasTag } from './fin-guides.js';
import { atHeight, gridQuad, mix, quadFace } from './detail-surfaces.js';
import { edgeFrame } from './member.js';
import { buildTransom } from './transoms.js';
import { detailCompute } from './compute.js';

export const { controls, run } = detailCompute({
  type: 'facade-fao', label: 'Facade FAO', file: 'fao-module-facade.js', color: '#a4718b',
  defaults: { firstHeight: 1149, centreSpacing: 1000, inset: 125, depth: 100, height: 100, endSetback: 100 },
  jobs: (records, dimensions, tolerance) => faoCells(records, 'bot').map(cell => ({
    sources: [cell],
    parts: cad => facadeFaoParts(cell, dimensions, tolerance).map(({ build, role, slot, ...values }) => ({
      ...values, role, slot, suffix: [role, slot].join('-'), shape: build(cad),
    })),
  })),
});

export function faoCells(records, area) {
  return records.filter((record) =>
    record.type === 'grid cell' && record['facade-area'] === area && hasTag(record, 'glazing_fao'));
}

export function facadeFaoParts(cell, { firstHeight, centreSpacing, ...transom }, tolerance) {
  const [bl, br, tr, tl] = gridQuad(cell);
  const [nbl, nbr, ntr, ntl] = cell.cornerNormals;
  const first = Math.min(bl[2], br[2]) + firstHeight;
  const cuts = [first, first + centreSpacing].filter((height) =>
    height > Math.max(bl[2], br[2]) + tolerance && height < Math.min(tl[2], tr[2]) - tolerance);
  if (!cuts.length) throw new Error('The FAO transom setout does not fit across the grid cell.');

  const guides = cuts.map((height) => {
    const endpoints = [atHeight(bl, tl, height), atHeight(br, tr, height)];
    const endpointNormals = [mix(nbl, ntl, (height - bl[2]) / (tl[2] - bl[2])),
      mix(nbr, ntr, (height - br[2]) / (tr[2] - br[2]))];
    return { endpoints, endpointNormals };
  });
  const rows = [[bl, br], ...guides.map(({ endpoints }) => endpoints), [tl, tr]];
  const parts = rows.slice(1).map(([left, right], index) => ({
    role: 'glazing-band',
    slot: index + 1,
    build: (cad) => quadFace(cad, [...rows[index], right, left]),
  }));
  for (const [index, guide] of guides.entries()) {
    parts.push({
      role: 'transom',
      slot: index + 1,
      elevation: cuts[index],
      build: (cad) => buildTransom(cad, edgeFrame(guide, tolerance), transom, tolerance),
    });
  }
  return parts;
}
