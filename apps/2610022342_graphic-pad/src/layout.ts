import { type Box, type Point } from './document';
export type Alignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export function alignDeltas(boxes: Box[], target: Box, alignment: Alignment): Point[] {
  return boxes.map(b => ({
    x: alignment === 'left' ? target.x - b.x : alignment === 'center' ? target.x + target.width/2 - b.x - b.width/2 : alignment === 'right' ? target.x + target.width - b.x - b.width : 0,
    y: alignment === 'top' ? target.y - b.y : alignment === 'middle' ? target.y + target.height/2 - b.y - b.height/2 : alignment === 'bottom' ? target.y + target.height - b.y - b.height : 0,
  }));
}
export function distributeDeltas(boxes: Box[], axis: 'x' | 'y', target: Box): Point[] {
  const deltas = boxes.map(() => ({ x: 0, y: 0 })); if(boxes.length < 3) return deltas;
  const dimension = axis === 'x' ? 'width' : 'height';
  const order=boxes.map((b,i)=>({b,i})).sort((a,b)=>a.b[axis]-b.b[axis]);
  const gap=(target[dimension]-boxes.reduce((n,b)=>n+b[dimension],0))/(boxes.length-1);
  let position=target[axis];for(const {b,i} of order){deltas[i][axis]=position-b[axis];position+=b[dimension]+gap;}
  return deltas;
}
export const framePresets: Record<string, [number, number]> = {
  'Screen 16:9': [1280,720], 'Square': [1080,1080], 'Portrait': [1080,1350],
  'A4 at 96 dpi': [794,1123], 'A3 at 96 dpi': [1123,1587],
};
