import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,replace,spliceSource,addDeclaration} from '../src/model.ts';
import {studySeed} from '../src/study-seed.ts';
import {type StudyGrid,guidePosition,nearGuide,onLoft} from '../src/study.ts';
const grid=(text:string)=>parse(text).entries.get('facadeGrid')!.value as StudyGrid;
test('addressable topology shares edges and references authored boundaries',()=>{
  const g=grid(studySeed);
  assert.equal(g.faces.length,36);assert.equal(g.edges.length,87);assert.equal(g.vertices.length,52);
  assert.equal(g.edges.filter(e=>e.faces.length===2).length,57);
  const [first,second]=g.faces;
  assert.equal(first.edges.filter(e=>second.edges.includes(e)).length,1);
  const changed=grid(studySeed.replace('bayGuide(0.5, 1)','bayGuide(0.51, 1)'));
  assert.deepEqual(changed.faces.map(f=>f.id),g.faces.map(f=>f.id));
  assert.notDeepEqual(changed.vertices.map(v=>v.point),g.vertices.map(v=>v.point));
});
test('rewiring and inserting affect only dependent construction',()=>{
  const m=parse(studySeed),divisions=m.entries.get('divisions')!,bays=m.entries.get('bays')!;
  const changed=grid(spliceSource(studySeed,[replace(divisions.args[1],'alternate')]));
  assert.equal(changed.faces.length,36);
  assert(changed.faces.some(f=>f.id.includes('/alternate/')));
  assert(!changed.faces.some(f=>f.id.includes('/d1/')));
  const {edit,name}=addDeclaration(m,'bayGuide',['0.53','1'],bays),at=bays.args.at(-1)!.to;
  const inserted=grid(spliceSource(studySeed,[edit,{from:at,to:at,insert:', '+name}]));
  assert.equal(inserted.faces.length,39);
  assert(inserted.faces.some(f=>f.id==='F/b0/b1/d0/d1'));
  assert(!inserted.faces.some(f=>f.id==='F/b6/b7/d0/d1'));
});
test('guide motion projects back onto the editable positional value',()=>{
  const g=grid(studySeed),guide=g.bays[4],p=guidePosition(g.loft,{...guide,at:.354});
  assert(Math.abs(nearGuide(g.loft,guide,p)-.354)<.0001);
});

import {type V,plus,minus,scale,length} from '../src/geometry.ts';
const dist=(a:V,b:V)=>length(minus(a,b));
const centroid=(vs:V[])=>scale(vs.reduce(plus,[0,0,0]),1/vs.length);
import type {Parts,MemberSet} from '../src/study-assembly.ts';
test('panel classifications, edge picks and rules remain distinct',()=>{
  const src=studySeed
    .replace(/opaqueFaces\([^)]*\)/,'opaqueFaces(facadeGrid, "F/b1/b2/d0/d1", "F/b6/b7/d0/d1")')
    .replace(/pickEdges\([^)]*\)/,'pickEdges(facadeGrid, "U/b1/d0/b1/d1")');
  const m=parse(src),evalPart=(n:string)=>m.entries.get(n)!.value as Parts;
  assert.equal(evalPart('glazingParts').pieces.filter(p=>p.role==='opaque').length,2);
  assert.equal(new Set(evalPart('framingParts').pieces.map(p=>p.source)).size,87);
  assert.equal(evalPart('ruleFins').pieces.length,15);
  const pick=evalPart('pickedFins').pieces[0],cap=evalPart('cap').pieces[0];
  const changed=parse(src.replace('const finDepth = .35','const finDepth = .42'));
  assert.notDeepEqual((changed.entries.get('pickedFins')!.value as Parts).pieces[0].quads,pick.quads);
  assert.deepEqual((changed.entries.get('cap')!.value as Parts).pieces[0],cap);
  const bays=m.entries.get('bays')!,at=bays.args.at(-1)!.to;
  const g=addDeclaration(m,'bayGuide',['0.53','1'],bays);
  const after=parse(spliceSource(src,[g.edit,{from:at,to:at,insert:', '+g.name}]));
  assert.deepEqual((after.entries.get('opaque')!.value as MemberSet).missing,['F/b6/b7/d0/d1']);
  assert.deepEqual((after.entries.get('pickedFins')!.value as Parts).pieces[0],pick);
  assert.equal((after.entries.get('ruleFins')!.value as Parts).pieces.length,18);
  assert.notDeepEqual((after.entries.get('cap')!.value as Parts).pieces[0].quads,cap.quads);
  const lowered=parse(src.replace('const d3 = divisionGuide(1)','const d3 = divisionGuide(.9)'));
  assert.notDeepEqual((lowered.entries.get('cap')!.value as Parts).pieces[0].quads,cap.quads);
});

import {cornerFlatness,type Assessment,type ReviewPage} from '../src/study-review.ts';
test('four-corner least-squares flatness separates measurement and cutoff',()=>{
  assert.equal(cornerFlatness([[0,0,0],[1,0,0],[1,1,0],[0,1,0]]),0);
  assert.equal(cornerFlatness([[0,0,0],[1,0,0],[2,0,0],[3,0,0]]),null);
  const m=cornerFlatness([[-1,-1,.1],[1,-1,-.1],[1,1,.1],[-1,1,-.1]]);
  assert(m!==null&&Math.abs(m-100)<1e-9);
  const info=(s:string)=>parse(s).entries.get('assessment')!.value as Assessment;
  const base=info(studySeed);
  const cutoff=info(studySeed.replace('assessFlatness(measurements, 24)','assessFlatness(measurements, 1000)'));
  assert(base.flagged.size>0);assert.equal(cutoff.flagged.size,0);
  assert.deepEqual(cutoff.flatness.measurements,base.flatness.measurements);
  assert.notDeepEqual(info(studySeed.replace('4.4, 2.45','4.85, 2.45')).flatness.measurements,base.flatness.measurements);
});
test('placements and view settings do not change model results',()=>{
  const get=(s:string)=>parse(s).entries.get('sheet')!.value as ReviewPage;
  const a=get(studySeed);
  const b=get(studySeed.replace('axon, .025,','axon, .035,').replace('"axon", "material", 1','"axon", "material", 0'));
  assert.notEqual(a.placements[0].value.x,b.placements[0].value.x);
  assert.equal(a.placements[0].value.view.camera,b.placements[0].value.view.camera);
  assert.notEqual(a.placements[0].value.view.members,b.placements[0].value.view.members);
  assert.deepEqual(a.placements[0].value.view.assembly,b.placements[0].value.view.assembly);
  assert.deepEqual(a.assessment.flatness.measurements,b.assessment.flatness.measurements);
});

test('opened assembly has fins, shared mullion joints, fitted transoms and a seated top cap',()=>{
  const m=parse(studySeed),g=grid(studySeed);
  const parts=(n:string)=>(m.entries.get(n)!.value as Parts).pieces;
  assert.equal(parts('ruleFins').length,15);
  assert.equal(parts('pickedFins').length,3);
  const f=parts('ruleFins').find(p=>p.source==='U/b0/d0/b0/d1')!;
  assert.equal(f.quads.length,6);
  assert(Math.abs(dist(f.quads[0][1],f.quads[0][2])-.35)<1e-10);
  assert(Math.abs(f.quads[0][1][0]-f.quads[0][2][0])>.04,'fin follows local surface normal, not global Z');
  const frame=parts('framingParts');
  const a=frame.find(p=>p.source==='U/b0/d0/b0/d1')!, b=frame.find(p=>p.source==='U/b0/d1/b0/d2')!;
  assert.deepEqual(a.quads.at(-1),b.quads[0],'mullion sides meet at the shared station');
  const transom=frame.find(p=>p.source==='W/b0/d0/b1/d0')!, edge=g.edges.find(e=>e.id===transom.source)!;
  assert(dist(centroid(transom.quads[0]),centroid(transom.quads.at(-1)!))<dist(edge.a.point,edge.b.point)-.05);
  const [cap]=parts('cap');
  assert.equal(cap.quads.length,4*(g.bays.length-1)+2);
  for(let i=0;i<g.bays.length;i++){
    const station=i===0?cap.quads[0]:cap.quads.slice(1+(i-1)*4,1+i*4).map(q=>q[1]);
    assert(dist(centroid(station),onLoft(g.loft,g.bays[i].at,g.divisions.at(-1)!.at))<.04);
  }
});
