import test from 'node:test';
import assert from 'node:assert/strict';
import {point,mixedCurve,curveDefinition,evaluateCurve,curveDerivative,curveLength,length,sub,reverseCurve,isClosedCurve} from '../portable-project/core.ts';
const p=(x:number,y:number,z=0)=>point(x,y,z);
const near=(a:number,b:number,t=1e-8)=>assert(Math.abs(a-b)<t,`${a} vs ${b}`);
test('mixed corners preserve endpoints, circular geometry and sharp joins',()=>{
 const pts=[p(0,0),p(.1,0),p(.1,.1),p(0,.1)];
 const c=mixedCurve(pts,'closed',[.05,.05,.05,.05]),d=curveDefinition(c);
 assert.equal(d.type,'pieces');if(d.type!=='pieces')return;
 assert.equal(d.segments.length,4);assert(isClosedCurve(c));near(curveLength(d),Math.PI*.1);
 for(const seg of d.segments){assert.equal(seg.type,'arc');if(seg.type==='arc')near(length(sub(evaluateCurve(seg,.37),[.05,.05,0])),.05)}
 const open=mixedCurve(pts,'open',[0,'smooth',.025,0]),a=curveDefinition(open);
 near(length(sub(evaluateCurve(a,0),pts[0].p)),0);near(length(sub(evaluateCurve(a,1),pts[3].p)),0);
 assert(a.type==='pieces');assert(a.segments.some(s=>s.type==='arc'));assert(a.segments.some(s=>s.type==='bezier'));
 const reversed=curveDefinition(reverseCurve(open));near(length(sub(evaluateCurve(reversed,.23),evaluateCurve(a,.77))),0);
 const sharp=curveDefinition(mixedCurve(pts,'open'));assert(sharp.type==='polyline');assert.equal(curveDerivative(sharp,1/3),undefined);assert.equal(curveDefinition(mixedCurve([pts[0],pts[1]])).type,'line');
 assert.throws(()=>mixedCurve([pts[0],pts[0],pts[2]]));
});
