import { add, scale, subtract, unit, up } from './member.js';
import { atHeight, gridQuad, shellBetweenProfiles } from './detail-surfaces.js';

export function cappingCells(records) {
  const cells = records.filter((record) =>
    record.type === 'grid cell' && record['facade-area'] === 'bot' && Number.isFinite(record.v));
  // A trimmed cell can start between course lines. Use the course containing its lower boundary.
  const course = Math.max(...cells.map(({ v }) => Math.floor(v)));
  return cells.filter(({ v, corners }) => Math.floor(v) === course && corners);
}

export function cappingProfiles(cell, { outwardOffset, headRise, bottomDrop, topInset, endStrip, rearDrop }) {
  const corners = gridQuad(cell);
  if (cell.cornerNormals?.length !== 4) throw new Error('The capping panel needs four grid normals.');
  const offset = corners.map((point, index) => add(point, scale(unit(cell.cornerNormals[index]), outwardOffset)));
  return [[0, 3], [1, 2]].map(([lower, upper]) => {
    const bottom = corners[upper][2] - bottomDrop;
    const head = corners[upper][2] + headRise;
    const base = atHeight(corners[lower], corners[upper], bottom);
    const faceBottom = atHeight(offset[lower], offset[upper], bottom);
    const faceHead = atHeight(offset[lower], offset[upper], head);
    const headDatum = atHeight(corners[lower], corners[upper], head);
    const inward = unit(subtract(headDatum, faceHead));
    const inset = add(headDatum, scale(inward, topInset));
    const rear = add(inset, scale(inward, endStrip));
    return [base, faceBottom, faceHead, headDatum, inset, rear, subtract(rear, scale(up, rearDrop))];
  });
}

export function buildCappingPanel(cad, cell, dimensions, tolerance) {
  return shellBetweenProfiles(cad, ...cappingProfiles(cell, dimensions), tolerance);
}
