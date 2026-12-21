import { type Box, type Point, num } from './document';
export function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return { x, y, width: Math.max(...boxes.map(b => b.x + b.width)) - x, height: Math.max(...boxes.map(b => b.y + b.height)) - y };
}
export function matrixString(m: DOMMatrix) { return `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].map(num).join(' ')})`; }
function domMatrix(m: DOMMatrix) { return new DOMMatrix([m.a,m.b,m.c,m.d,m.e,m.f]); }
export function rootPoint(root: SVGSVGElement, p: Point): Point {
  const m = root.getScreenCTM(); if (!m) throw new Error('Canvas is not mounted.');
  const result = new DOMPoint(p.x, p.y).matrixTransform(m.inverse()); return {x:result.x,y:result.y};
}
export function screenPoint(root: SVGSVGElement, p: Point): Point {
  const result = new DOMPoint(p.x, p.y).matrixTransform(root.getScreenCTM()!); return {x:result.x,y:result.y};
}
export function boundsInRoot(root: SVGSVGElement, node: SVGGraphicsElement): Box {
  const box = node.localName==='svg'&&!node.hasAttribute('viewBox')?{x:0,y:0,width:Number(node.getAttribute('width')||0),height:Number(node.getAttribute('height')||0)}:node.getBBox({fill:true,stroke:false,markers:false,clipped:false}), matrix = domMatrix(root.getScreenCTM()!).inverse().multiply(domMatrix(node.getScreenCTM()!));
  const points = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix));
  return union(points.map(p => ({ x: p.x, y: p.y, width: 0, height: 0 })))!;
}
export function localTransform(node: SVGGraphicsElement) {
  const m = node.transform?.baseVal.consolidate()?.matrix;
  return m ? new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]) : new DOMMatrix();
}
export function parentMatrix(root: SVGSVGElement, node: SVGGraphicsElement): DOMMatrix {
  const parent = node.parentElement as unknown as SVGGraphicsElement;
  return domMatrix(root.getScreenCTM()!).inverse().multiply(domMatrix(parent.getScreenCTM()!));
}
export function applyRootTransform(node: SVGGraphicsElement, delta: DOMMatrix, original: DOMMatrix, parent: DOMMatrix) {
  node.setAttribute('transform', matrixString(parent.inverse().multiply(delta).multiply(parent).multiply(original)));
}
export function resizeNativeBox(root:SVGSVGElement,node:SVGGraphicsElement,box:Box):boolean {
  if(!['rect','image','ellipse'].includes(node.localName))return false;
  const matrix=parentMatrix(root,node).multiply(localTransform(node));
  if(Math.abs(matrix.b)>1e-7||Math.abs(matrix.c)>1e-7)return false;
  const a=new DOMPoint(box.x,box.y).matrixTransform(matrix.inverse()),b=new DOMPoint(box.x+box.width,box.y+box.height).matrixTransform(matrix.inverse());
  const local={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y)};
  const attrs=node.localName==='ellipse'?{cx:local.x+local.width/2,cy:local.y+local.height/2,rx:local.width/2,ry:local.height/2}:local;
  Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,num(value)));return true;
}
export function zoomAt(camera: { x: number; y: number; zoom: number }, point: Point, zoom: number) {
  zoom = Math.max(.03, Math.min(24, zoom));
  return { x: point.x - (point.x - camera.x) * zoom / camera.zoom, y: point.y - (point.y - camera.y) * zoom / camera.zoom, zoom };
}
