import type {StudyValue} from './study.ts';
export type V = [number, number, number];
export const plus = (a: V, b: V): V => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const minus = (a: V, b: V): V => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const scale = (a: V, s: number): V => [a[0]*s,a[1]*s,a[2]*s];
export const dot = (a: V, b: V) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const length = (a: V) => Math.hypot(...a);
export const unit = (a: V) => scale(a, 1/(length(a)||1));
export const axis = (i: number): V => [+(i===0),+(i===1),+(i===2)];
export type Point = {kind:'point', p:V};
export type Vector = {kind:'vector', p:V};
export type Line = {kind:'line', a:V, b:V};
export type Plane = {kind:'plane', p:V, normal:number, u:number, v:number, width:number, height:number};
export type Surface = {kind:'surface', width:number, height:number, bow:number};
export type Quad = [V,V,V,V];
export type Cell = {row:number,col:number,u:number,v:number,corners:Quad,center:V,normal:V};
export type Grid = {kind:'grid',cells:Cell[], columns:number, rows:number};
export type Field = {kind:'field', mode:'gradient'|'distance', near:number, far:number, point?:V, radius?:number};
export type Panel = Cell & {depth:number};
export type Panels = {kind:'panels', items:Panel[],columns:number,rows:number};
export type Value = number|string|Point|Vector|Line|Plane|Surface|Grid|Field|Panels|StudyValue;
export type Kind = 'number'|'string'|Exclude<Value,number|string>['kind'];
export function kind(v:Value):Kind {return typeof v==='object'?v.kind:typeof v==='number'?'number':'string';}
export const line = (a:V,b:V):Line => ({kind:'line',a,b});
export const planeCorners = (p:Plane):Quad => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) =>
  plus(p.p,plus(scale(axis(p.u),u*p.width/2),scale(axis(p.v),v*p.height/2)))) as Quad;

export function intersect(a:Plane,b:Plane):Line {
  if(a.normal===b.normal)throw Error('The planes need different orientations.');
  const k=3-a.normal-b.normal;
  function span(p:Plane,i:number):[number,number] {
    const radius=(i===p.u?p.width:p.height)/2;
    return [p.p[i]-radius,p.p[i]+radius];
  }
  const [lowA,highA]=span(a,k),[lowB,highB]=span(b,k);
  const [amin,amax]=span(a,b.normal),[bmin,bmax]=span(b,a.normal);
  const lo=Math.max(lowA,lowB),hi=Math.min(highA,highB);
  if(lo>=hi || b.p[b.normal]<amin || b.p[b.normal]>amax || a.p[a.normal]<bmin || a.p[a.normal]>bmax)
    throw Error('The bounded planes have no intersection segment.');
  const start:V=[0,0,0]; start[a.normal]=a.p[a.normal];start[b.normal]=b.p[b.normal]; start[k]=lo;
  const end:V=[...start];end[k]=hi;
  return line(start,end);
}

export function surfacePoint(s:Surface,u:number,v:number):V {
  return [s.width*(u-0.5),s.height*v,s.bow*Math.sin(Math.PI*u)];
}
export function subdivide(s:Surface,columns:number,rows:number):Grid {
  if(!Number.isInteger(columns)||!Number.isInteger(rows)||columns<1||rows<1||columns>40||rows>24)
    throw Error('Use whole numbers: 1–40 columns and 1–24 rows.');
  const cells:Cell[]=[];
  for(let row=0;row<rows;row++) for(let col=0;col<columns;col++){
    const x=col/columns,y=row/rows,x1=(col+1)/columns,y1=(row+1)/rows;
    const u=(x+x1)/2,v=(y+y1)/2;
    const corners:Quad=[surfacePoint(s,x,y),surfacePoint(s,x1,y),surfacePoint(s,x1,y1),surfacePoint(s,x,y1)];
    cells.push({row,col,u,v,corners,center:surfacePoint(s,u,v),normal:unit([-s.bow*Math.PI*Math.cos(Math.PI*u),0,s.width])});
  }
  return {kind:'grid',cells,columns,rows};
}
export function evaluatePanels(grid:Grid,field:Field|number):Panels {
  return {kind:'panels',columns:grid.columns,rows:grid.rows,items:grid.cells.map(c=>{
    const depth=typeof field==='number'?field:field.near+(field.far-field.near)*
      (field.mode==='gradient'?c.u:Math.min(1,length(minus(c.center,field.point!))/field.radius!));
    return {...c,depth};
  })};
}
