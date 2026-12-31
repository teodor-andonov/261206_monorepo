import * as cad from '@classcad/smlibwasm';
import {definedCurve,installCurveEngine,mul,type Point,type V} from './core.ts';
import type {NativeCurveStudy} from './native-study.ts';

const mm=1000;
const scaled=(p:V)=>mul(p,mm);
const metres=(p:cad.Vector)=>mul(p.toArray() as V,1/mm);
const edgeOf=(def:NativeCurveStudy)=>cad.Edge.fromNurbs({...def,points:def.points.map(scaled)});

// SMLib edge fractions run along arc length. Keep all native handles inside scope.
installCurveEngine({
 sample:(def,t)=>cad.scope(()=>metres(edgeOf(def).pointAt(t))),
 derivative:(def,t)=>cad.scope(()=>{const e=edgeOf(def);return mul(metres(e.tangentAt(t)),e.length)}),
 length:def=>cad.scope(()=>edgeOf(def).length/mm)
});

export function nurbsCurve(controls:Point[],degree=2,knots:number[]=[],weights:number[]=[]){
 const count=controls.length;
 if(![2,3].includes(degree)||count<=degree||count>64)throw Error('Use degree 2 or 3 and degree + 1 to 64 controls');
 const points=controls.map(({p})=>{
  if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))throw Error('Finite control points required');
  return [...p] as V;
 });
 if(points.some((p,i)=>i&&p.every((x,j)=>x===points[i-1][j]))||points[0].every((x,j)=>x===points.at(-1)![j]))throw Error('Use distinct adjacent controls and open endpoints');
 if(!Array.isArray(weights)||weights.length&&(weights.length!==count||weights.some(w=>!Number.isFinite(w)||w<=0)))throw Error('Provide one positive weight per control or []');
 if(!Array.isArray(knots))throw Error('Expected a full knot array');
 if(!knots.length)knots=Array.from({length:count+degree+1},(_,i)=>Math.min(1,Math.max(0,(i-degree)/(count-degree))));
 if(knots.length!==count+degree+1||knots.some((x,i)=>!Number.isFinite(x)||(i<=degree?x!==knots[0]:i>count?x!==knots[count]:x<=knots[i-1])))throw Error('Use full clamped knots with strictly increasing interior values');
 return definedCurve({type:'nurbs-curve',points,degree,knots:[...knots],weights:weights.length?[...weights]:null},'NURBS control points');
}
