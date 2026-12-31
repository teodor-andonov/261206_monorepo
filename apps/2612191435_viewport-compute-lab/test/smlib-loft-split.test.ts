import assert from 'node:assert/strict';
import test from 'node:test';
import {r} from './rhino-fixture.mjs';
import {nativeLoftStudy,nativeSplitStudy} from '../portable-project/smlib-qualification.ts';
import {export3dm} from '../portable-project/rhino-export.ts';
const number=(p:Record<string,unknown>|undefined,k:string)=>Number(p?.[k]);
const near=(a:number,b:number,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,JSON.stringify({a,b,eps}));
test('ordered smooth loft, ruled seams, nonuniform spacing and reversed input',()=>{
 const smooth=nativeLoftStudy(),ruled=nativeLoftStudy('ruled'),fine=nativeLoftStudy('smooth',3,'aligned','fine');
 assert.equal(smooth.properties?.faceCount,1);assert.equal(ruled.properties?.faceCount,2);
 assert.ok(number(smooth.properties,'sectionResidual')<1e-8);assert.ok(number(ruled.properties,'sectionResidual')<1e-8);
 assert.ok(number(smooth.properties,'normalGapRadians')<.0001);assert.ok(number(ruled.properties,'normalGapRadians')>.4);
 assert.ok(number(smooth.properties,'triangleCount')<number(fine.properties,'triangleCount'));near(number(smooth.properties,'area'),number(fine.properties,'area'));
 for(const v of [smooth,ruled,fine])assert.ok(v.geometry?.filter(p=>p.type==='triangle').every(p=>p.showEdges===false&&p.points.every(q=>q.every(Number.isFinite))));
 const nonuniform=nativeLoftStudy('smooth',2);assert.ok(number(nonuniform.properties,'sectionResidual')<1e-8);
 const reverse=nativeLoftStudy('smooth',3,'reverse-raw'),fixed=nativeLoftStudy('smooth',3,'reverse-corrected');
 assert.equal((reverse.properties?.sectionStart as number[])[0],6);assert.equal((fixed.properties?.sectionStart as number[])[0],0);
 assert.equal(reverse.kind,'native-loft-study');assert.equal(fixed.kind,'native-face-study');near(number(fixed.properties,'area'),number(smooth.properties,'area'));
 const out=export3dm(r,{smooth,ruled,reverse},{occurrences:['smooth','ruled','reverse'].map(binding=>({binding,path:[]})),units:'meters',fidelity:'native-only'});
 assert.equal(out.report.objects.find(x=>x.address.binding==='smooth')?.quality,'native-exact');assert.equal(out.report.objects.filter(x=>x.quality==='rejected').length,2);
 const doc=r.File3dm.fromByteArray(out.bytes);try{const surface=doc.objects().get(0).geometry();assert.ok(surface instanceof r.NurbsSurface);near(surface.pointAt(.5,.5)[2],1.5);surface.delete()}finally{doc.delete()}
});
test('trimmed canopy intersection and native split preserve area, loops and orientation across STEP',()=>{
 const v=nativeSplitStudy(.1),fine=nativeSplitStudy(.1,'fine'),reverse=nativeSplitStudy(.1,'coarse',true);
 for(const result of [v,fine,reverse]){
  assert.equal(result.properties?.status,'split');assert.equal(result.properties?.cutCount,2);assert.equal(result.properties?.cellCount,2);assert.equal(result.members?.length,2);
  (result.properties?.ends as number[]).forEach((x,i)=>near(x,[0,.06,.09,.15][i]));(result.properties?.lengths as number[]).forEach(x=>near(x,.06));near(number(result.properties,'sourceArea'),number(result.properties,'area'));near(number(result.properties,'area'),number(result.properties,'roundTripArea'));
  assert.equal(result.properties?.roundTripCount,2);assert.deepEqual(result.properties?.loopCounts,[1,1]);assert.ok(number(result.properties,'normalDot')>.999999);
  near(number(result.properties,'boundaryResidual'),0,1e-7);
  for(const m of result.members??[])assert.ok(m.geometry.filter(p=>p.type==='triangle').every(p=>p.showEdges===false));
 }
 assert.equal(nativeSplitStudy(.3).properties?.cutCount,0);
 assert.equal(nativeSplitStudy(0).properties?.status,'No supported interior split');
 const out=export3dm(r,{v},{occurrences:[{binding:'v',path:[]}],units:'meters',fidelity:'native-only'});assert.ok(out.report.objects.every(x=>x.quality==='rejected'));
});
