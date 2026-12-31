import type {V,Value} from './core.ts';
// Plain metre-based interchange for the opt-in SMLib qualification.
// Full knots, Euclidean control positions, separate positive weights.
export type NativeCurveStudy={type:'nurbs-curve';degree:number;knots:number[];points:V[];weights:number[]|null};
export type NativeSurfaceStudy={type:'nurbs-surface';degrees:[number,number];knots:[number[],number[]];points:V[][];weights:number[][]|null};
export type NativeStudy=NativeCurveStudy|NativeSurfaceStudy;
export type NativeStudyValue=Value&{nativeStudy:NativeStudy};
type Native=any;
const dispose=(x:Native)=>x?.delete?.();
function fullKnots(list:Native,degree:number):number[]{
 try{const knots=Array.from({length:list.count},(_,i)=>Number(list.get(i)));
 if(!knots.length||knots[0]!==knots[degree-1]||knots.at(-1)!==knots.at(-degree))throw Error('Only clamped NURBS qualified');
 return [knots[0],...knots,knots.at(-1)!]}finally{dispose(list)}
}
function control(raw:number[],factor:number):{p:V;w:number}{
 const w=raw[3];if(!Number.isFinite(w)||w<=0)throw Error('Unsupported control weight');
 return {p:raw.slice(0,3).map(c=>c/w*factor) as V,w};
}
export function readRhinoStudy(r:Native,g:Native,factor:number):NativeStudy|undefined{
 if(g instanceof r.NurbsCurve){
  const list=g.points();try{const poles=Array.from({length:list.count},(_,i)=>control(list.get(i),factor));return {type:'nurbs-curve',degree:g.degree,knots:fullKnots(g.knots(),g.degree),points:poles.map(a=>a.p),weights:g.isRational?poles.map(a=>a.w):null}}finally{dispose(list)}
 }
 if(g instanceof r.NurbsSurface){
  const list=g.points();try{const poles=Array.from({length:list.countU},(_,i)=>Array.from({length:list.countV},(_,j)=>control(list.get(i,j),factor)));return {type:'nurbs-surface',degrees:[g.orderU-1,g.orderV-1],knots:[fullKnots(g.knotsU(),g.orderU-1),fullKnots(g.knotsV(),g.orderV-1)],points:poles.map(row=>row.map(a=>a.p)),weights:g.isRational?poles.map(row=>row.map(a=>a.w)):null}}finally{dispose(list)}
 }
}
export function writeRhinoStudy(r:Native,study:NativeStudy,scale:number):Native{
 const setKnots=(list:Native,values:number[])=>{try{if(list.count!==values.length-2)throw Error('Invalid knot count');values.slice(1,-1).forEach((v,i)=>list.set(i,v))}finally{dispose(list)}};
 const hp=(p:V,w:number)=>[...p.map(c=>c*scale*w),w];
 let g:Native;
 try{
 if(study.type==='nurbs-curve'){
  g=new r.NurbsCurve(3,!!study.weights,study.degree+1,study.points.length);setKnots(g.knots(),study.knots);
  const list=g.points();try{study.points.forEach((p,i)=>list.set(i,hp(p,study.weights?.[i]??1)))}finally{dispose(list)}
 }else{
  g=r.NurbsSurface.create(3,!!study.weights,study.degrees[0]+1,study.degrees[1]+1,study.points.length,study.points[0].length);if(!g)throw Error('Rhino surface construction failed');
  setKnots(g.knotsU(),study.knots[0]);setKnots(g.knotsV(),study.knots[1]);
  const list=g.points();try{study.points.forEach((row,i)=>row.forEach((p,j)=>list.set(i,j,hp(p,study.weights?.[i]?.[j]??1))))}finally{dispose(list)}
 }
 if(!g.isValid)throw Error('Rhino rejected native NURBS');return g;
 }catch(e){dispose(g);throw e}
}
