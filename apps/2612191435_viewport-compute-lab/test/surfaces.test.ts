import assert from 'node:assert/strict';
import {test} from 'node:test';
import {point,line,rail,plane,loft,multiSectionLoft,sample,onLoft,surfaceDefinition,evaluateSurface,surfacePartials,tessellateSurface,definedSurface} from '../portable-project/core.ts';
import {evaluateSurfaceAt,move,rotate,scale,orient,vector,vectorLine} from '../portable-project/commands.ts';
const near=(a:number[],b:number[])=>a.forEach((n,i)=>assert(Math.abs(n-b[i])<1e-8,JSON.stringify([a,b])));
test('ordered loft preserves exact sections, normalized derivatives and transformations',()=>{
 const a=point(0,0,0),b=point(4,0,0),c=point(0,0,2),d=point(2,1,2),e=point(4,0,2),f=point(0,1,4),g=point(4,1,4);
 const sections=[line(a,b),rail(c,d,e),line(f,g)],s=multiSectionLoft(sections,[0,.3,1]),def=surfaceDefinition(s);
 for(const [i,v] of [0,.3,1].entries())for(const u of [0,.17,.5,.8,1])near(onLoft(s,u,v),sample(sections[i],u));
 assert.match(surfacePartials(def,.5,.3).diagnostics.join(' '),/one-sided.*station/);
 assert.throws(()=>multiSectionLoft(sections,[0,.8,.4]),/increase/);assert.throws(()=>multiSectionLoft(sections,[0,1]),/count/);
 const reversed=loft(sections[0],line(g,f));near(onLoft(reversed,0,1),g.p);
 const xy=plane(a,'XY',4,2),hit=evaluateSurfaceAt(xy,.75,.75);near(hit.point.p,[1,.5,0]);near(hit.normal!.p,[0,0,1]);near(hit.frame!.frame.z,[0,0,1]);
 const ruled=loft(line(a,b),line(c,e)),q=evaluateSurfaceAt(ruled,.5,.5);near(q.normal!.p,[0,-1,0]);near(sample(vectorLine(q.point,q.normal!,2),1),[2,-2,1]);
 const singular=evaluateSurfaceAt(loft(line(a,b),line(a,b)),.5,.5);assert.equal(singular.normal,undefined);assert.match(singular.diagnostics.join(' '),/Singular/);
 const curved=evaluateSurfaceAt(s,.5,.16);const delta=1e-5,raw=evaluateSurface(def,.5+delta,.16),raw2=evaluateSurface(def,.5-delta,.16),du=surfacePartials(def,.5,.16).u!;near(raw.map((x,i)=>(x-raw2[i])/(2*delta)),du);
 assert(curved.normal);assert(tessellateSurface(def,{uSegments:8,vSegments:3}).length!==tessellateSurface(def).length);near(onLoft(definedSurface(def,{uSegments:5,vSegments:4}),.3,.6),onLoft(s,.3,.6));
 near(onLoft(move(s,vector(1,2,3)),.3,.6),onLoft(s,.3,.6).map((n,i)=>n+[1,2,3][i]));assert.equal(surfaceDefinition(rotate(s,xy,90)).type,'loft');
 near(onLoft(scale(s,a,2),.3,.6),onLoft(s,.3,.6).map(n=>n*2));
 const target=plane(point(0,0,8),'XZ',4,2);near(onLoft(orient(s,xy,target),0,0),[0,0,8]);
});

import {coonsPatch,fourCornerPatch,closedExtrusion,polyline,circle,arc,dot,cross,sub,length} from '../portable-project/core.ts';
import {extrudeOpenCurve,extrudeClosedProfile} from '../portable-project/commands.ts';
test('oriented Coons boundaries, constructive extrusion and honest concave cap triangles',()=>{
 const a=point(0,0,0),b=point(4,0,0),c=point(4,3,1),d=point(0,3,0);
 const bottom=rail(a,point(2,-.4,.5),b),right=line(b,c),top=rail(d,point(2,3,2),c),left=line(a,d);
 const s=coonsPatch(bottom,right,top,left);
 for(const t of [0,.17,.5,.9,1]){near(onLoft(s,t,0),sample(bottom,t));near(onLoft(s,t,1),sample(top,t));near(onLoft(s,0,t),sample(left,t));near(onLoft(s,1,t),sample(right,t))}
 const edited=coonsPatch(rail(a,point(2,-.4,1),b),right,top,left);assert.notDeepEqual(onLoft(s,.5,.4),onLoft(edited,.5,.4));
 assert.throws(()=>coonsPatch(bottom,line(c,b),top,left),/bottom-right/);
 const simple=fourCornerPatch(a,b,c,d);near(onLoft(simple,.5,.5),[2,1.5,.25]);assert(evaluateSurfaceAt(s,.5,.5).normal);
 const open=extrudeOpenCurve(bottom,vector(0,0,2));for(const t of [0,.4,1])near(onLoft(open,t,1),sample(bottom,t).map((x,i)=>x+(i===2?2:0)));
 assert.throws(()=>extrudeOpenCurve(line(a,b),vector(2,0,0)),/parallel/);
 const rect=polyline([a,b,point(4,3,0),d],'closed'),prism=extrudeClosedProfile(rect,vector(0,0,2));assert.equal(prism.profileAreaM2,12);assert.equal(prism.volumeM3,24);
 assert.equal(prism.startCap.geometry!.length,2);assert(prism.startCap.geometry!.every(p=>p.type==='triangle'&&p.points.length===3));
 near(prism.startCap.properties!.normal as number[],[0,0,-1]);near(prism.endCap.properties!.normal as number[],[0,0,1]);near(evaluateSurfaceAt(prism.side,.1,.5).normal!.p,[0,-1,0]);
 const below=extrudeClosedProfile(rect,vector(0,0,-2));assert(below.sideReversed);near(below.startCap.properties!.normal as number[],[0,0,1]);assert.equal(below.volumeM3,24);
 const concave=polyline([a,b,point(4,3,0),point(2,1,0),d],'closed'),shell=closedExtrusion(concave,[0,0,3]);assert.equal(shell.profileAreaM2,8);assert.equal(shell.volumeM3,24);
 const area=shell.startCap.geometry!.reduce((sum,g)=>sum+length(cross(sub(g.points[1],g.points[0]),sub(g.points[2],g.points[0])))/2,0);assert.equal(area,8);
 const bow=polyline([a,point(4,3,0),b,d],'closed');assert.throws(()=>extrudeClosedProfile(bow,vector(0,0,1)),/self-crosses/);
 assert.throws(()=>extrudeClosedProfile(polyline([a,b,c,d],'closed'),vector(0,0,1)),/non-planar/);
 assert.throws(()=>extrudeClosedProfile(rect,vector(2,0,0)),/normal/);
 const disk=extrudeClosedProfile(circle(plane(a,'XY',2,2),1),vector(0,0,2));assert(Math.abs(disk.volumeM3-2*Math.PI)<1e-10);
 const moved=move(open,vector(1,2,3));near(onLoft(moved,.3,.7),onLoft(open,.3,.7).map((x,i)=>x+[1,2,3][i]));assert.equal(surfaceDefinition(moved).type,'extrusion');
});

import {guideGrid,subdivide,panelize,makePanels,gradientField,summarizePanels,evaluateCellCenter,measureSurfaceArea} from '../portable-project/commands.ts';
test('evaluated UV grid normals, independent area and explicit keyed vs resampled assignments',()=>{
 const a=point(0,0,0),b=point(4,0,0),c=point(0,0,4),d=point(4,0,4),control=point(2,2,5);
 const s=loft(line(a,b),rail(c,control,d)),coarse=definedSurface(surfaceDefinition(s),{uSegments:2,vSegments:1});
 const cell=subdivide(s,1,1).members[0],coarseCell=subdivide(coarse,1,1).members[0];
 near(cell.surfacePoint!,[2,.5,2.25]);assert.notDeepEqual(cell.normal,cell.faceNormal);near(cell.normal,evaluateSurfaceAt(s,.5,.5).normal!.p);
 assert.deepEqual(cell.properties,coarseCell.properties);near(cell.normal,coarseCell.normal);assert(Number(cell.properties.surfaceAreaApproxM2)>Number(cell.properties.faceAreaM2));
 near(evaluateCellCenter(cell).normal.p,cell.normal);near(evaluateCellCenter(cell).frame.frame.z,cell.normal);
 assert.equal(measureSurfaceArea(plane(a,'XY',4,3)).areaM2,12);
 const bays=Object.fromEntries(Array.from({length:13},(_,i)=>['b'+i,{at:i/12}])),divs={d0:{at:0},d1:{at:.5},d2:{at:1}};
 const grid=guideGrid(s,bays,divs),key='F/b0/b1/d0/d1',overrides={[key]:350},field=gradientField(.1,.3);
 assert.equal(grid.members.length,24);assert.equal(makePanels(grid,200,overrides).members!.find(m=>m.id===key)!.properties.depthMm,350);
 const changed=guideGrid(loft(line(a,b),rail(c,point(2,3,5),d)),bays,divs);
 assert.notDeepEqual(changed.members[0].normal,grid.members[0].normal);assert.notDeepEqual(panelize(changed,field).members![0].geometry,panelize(grid,field).members![0].geometry);
 const reduced={...bays};delete reduced.b1;const next=guideGrid(s,reduced,divs);
 assert.equal(next.members.length,22);assert.deepEqual(makePanels(next,200,overrides).properties!.unresolved,[key]);assert.equal(panelize(next,field).members!.length,22);
 assert.notEqual(panelize(next,field).members![0].properties.fieldValue,panelize(grid,field).members![0].properties.fieldValue);
 assert.equal(summarizePanels(makePanels(grid,200,{}),250).properties!.totalDepthMm,4800);
 assert.equal(summarizePanels(panelize(grid,field),250).properties!.count,24);
});
