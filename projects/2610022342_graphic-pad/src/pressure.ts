import type { Point } from './document';
import { smoothPath } from './preferences';
export function simulatedPressure(distance:number, milliseconds:number, previous=.6) { const target=Math.max(.18,Math.min(.9,.85-distance/Math.max(1,milliseconds)*.35));return previous*.65+target*.35; }
export function pressureOutline(points:Point[], pressures:number[], width:number, smoothing:number) {
  if(points.length<2)return points.length?`M${points[0].x} ${points[0].y}`:'';
  const left:Point[]=[],right:Point[]=[];
  points.forEach((p,i)=>{const before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)],dx=after.x-before.x,dy=after.y-before.y,length=Math.hypot(dx,dy)||1,r=Math.max(.15,width*(.2+.8*(pressures[i]??.6))/2);left.push({x:p.x-dy/length*r,y:p.y+dx/length*r});right.push({x:p.x+dy/length*r,y:p.y-dx/length*r});});
  const startRadius=Math.hypot(left[0].x-right[0].x,left[0].y-right[0].y)/2,endRadius=Math.hypot(left.at(-1)!.x-right.at(-1)!.x,left.at(-1)!.y-right.at(-1)!.y)/2;
  const reversed=[...right].reverse();
  return `${smoothPath(left,smoothing)} A${endRadius} ${endRadius} 0 0 0 ${reversed[0].x} ${reversed[0].y} ${smoothPath(reversed,smoothing).replace(/^M[^CL]+/,'')} A${startRadius} ${startRadius} 0 0 0 ${left[0].x} ${left[0].y}Z`;
}
