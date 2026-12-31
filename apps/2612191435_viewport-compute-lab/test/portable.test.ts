import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,cpSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {evaluate,type Files} from '../src/portable-eval.ts';
const root=new URL('../portable-project/',import.meta.url);
const files=Object.fromEntries(['core.ts','commands.ts','project.ts','run.ts','package.json','README.md'].map(n=>[n,readFileSync(new URL(n,root),'utf8').replace(/\r\n/g,'\n')])) as Files;
test('ordinary module evaluates the same way outside the Lab and in its evaluator',()=>{
 const directory=mkdtempSync(join(tmpdir(),'compute-project-'));
 try{cpSync(root,directory,{recursive:true});const child=spawnSync(process.execPath,['run.ts'],{cwd:directory,encoding:'utf8',maxBuffer:64*1024*1024});assert.equal(child.status,0,child.stderr);
 const external=JSON.parse(child.stdout),internal=evaluate(files).values;assert.deepEqual(external,JSON.parse(JSON.stringify(internal)));
 assert.deepEqual(internal.panels.members!.map(m=>[m.id,m.properties.depthMm]),[['left/middle',200],['middle/right',200]]);
 assert.equal(internal.upper.kind,'curve');assert.equal(internal.lower.kind,'curve');assert.equal(internal.skin.kind,'surface');
 assert.equal(internal.analysis.properties!.totalDepthMm,400);
 }finally{rmSync(directory,{recursive:true,force:true})}
});
test('recipe and descriptors are independent and project code can add functions',()=>{
 const edited={...files,'project.ts':files['project.ts'].replace('...panelCommands','').replace('makePanels(cells,200,{})','makePanels(cells,200,{"middle/right":350})')+'\nfunction double(n:number){return n*2}\nexport const extra=point(double(2),0,0);'};
 const r=evaluate(edited);assert(!r.commands.some(c=>c.name==='makePanels'));assert.deepEqual(r.values.panels.members!.map(m=>m.properties.depthMm),[200,350]);assert.equal(r.values.analysis.properties!.totalDepthMm,550);assert.equal(r.values.extra.properties!.x,4);
});


import {definitions,editArgument,appendCommand} from '../src/portable-source.ts';
// The compact demo inlines placement planes; void openings are covered without adding demo rows.
const commandExamples={...files,'project.ts':files['project.ts']+'\nexport const samplePlane=wallPlane(bay,2,0);\nexport const voidType=openingType("Void","void",.5,.5);\nexport const sampleVoid=opening("V-01",samplePlane,voidType);\n'};
test('every declared command has an executable spatial example; no hardcoded operation table',()=>{
 const model=evaluate(commandExamples),defs=[...definitions(commandExamples['project.ts']).values()];
 for(const c of model.commands){const example=defs.find(d=>d.command===c.name);assert(example,c.name);assert(model.values[example!.name],c.name)}
 assert(model.values.assembly.members!.some(m=>m.kind==='fin'&&m.geometry.length));
 assert(model.values.assembly.members!.some(m=>m.kind==='mullion'));
 assert(model.values.assembly.members!.some(m=>m.kind==='transom'));
 assert(model.values.assembly.members!.some(m=>m.kind==='cap'));
 const moved=evaluate({...files,'project.ts':editArgument(files['project.ts'],'B',1,'-1.5')});
 assert.notDeepEqual(moved.values.panels.members![1].geometry,model.values.panels.members![1].geometry);
 assert.notDeepEqual(moved.values.analysis.properties!.rows,model.values.analysis.properties!.rows);
});
test('every command can append a fresh invocation with example inputs',()=>{
 const model=evaluate(commandExamples),defs=[...definitions(commandExamples['project.ts']).values()];
 for(const c of model.commands){
  const d=defs.find(d=>d.command===c.name)!;
  const code=appendCommand(commandExamples['project.ts'],'testCommand',c.name,d.args.map(a=>a.text));
  assert(evaluate({...files,'project.ts':code}).values.testCommand,c.name)
 }
});

test('named camera and computed view colors stay independent of generated geometry',()=>{
 const a=evaluate(files),b=evaluate({...files,'project.ts':editArgument(files['project.ts'],'frontCamera',0,'"axon"')});
 assert.deepEqual(a.values.panels,b.values.panels);
 for(const name of ['depthView','facadeAnalysis']){
  assert.equal((a.values[name].properties!.camera as any).properties.preset,'front');
  assert.equal((b.values[name].properties!.camera as any).properties.preset,'axon');
 }
 const changed=evaluate({...files,'project.ts':editArgument(files['project.ts'],'analysis',1,'100')});
 assert.deepEqual(changed.values.panels,a.values.panels);
 assert.notDeepEqual(changed.values.depthView.properties!.colors,a.values.depthView.properties!.colors);
});

import {syncDirection,validateProject,safeProjectPath} from '../src/project-folder.ts';
test('folder sync chooses a direction from two explicit baselines; paths remain local',()=>{
 const base={app:{'project.ts':'a'},disk:{'project.ts':'a','other.md':'keep'}};
 assert.equal(syncDirection(base.app,base.disk,base),'none');
 assert.equal(syncDirection({'project.ts':'b'},base.disk,base),'push');
 assert.equal(syncDirection(base.app,{'project.ts':'c','other.md':'keep'},base),'pull');
 assert.equal(syncDirection({'project.ts':'b'},{'project.ts':'c','other.md':'keep'},base),'choose');
 assert(!safeProjectPath('../other.ts'));assert(!safeProjectPath('node_modules/x.ts'));assert(safeProjectPath('lib/extra.ts'));
 assert.throws(()=>validateProject({'project.ts':'x','../other.ts':'y'}));
 const nested={...files,'project.ts':"import {more} from './lib/extra.ts';\n"+files['project.ts']+"\nexport const extraPoint=more();",'lib/extra.ts':"import {point} from '../core.ts';export const more=()=>point(1,2,3);"};
 assert.equal(evaluate(nested).values.extraPoint.properties!.z,3);
 assert.throws(()=>evaluate({'project.ts':"import {point} from '../core.ts';export const p=point(0,0,0);"}),/escapes project/);
});

import {point,line,plane,planeFromPoints,intersection,loft} from '../portable-project/core.ts';
import {move,rotate,scale,orient,transform,vector} from '../portable-project/commands.ts';
test('right handed frames and additive transforms preserve computational coordinates',()=>{
 const origin=point(0,0,0),P=point(2,0,0),f=plane(origin,'XY',10,10);
 const rotated=rotate([P],f,90)[0];
 const near=(a:number[],b:number[])=>a.forEach((n,i)=>assert(Math.abs(n-b[i])<1e-8));
 near(rotated.p,[0,2,0]);near(P.p,[2,0,0]);near((scale(P,origin,2) as typeof P).p,[4,0,0]);
 near(move([P],vector(0,0,3))[0].p,[2,0,3]);
 const q=planeFromPoints(point(0,0,5),point(0,1,5),point(0,0,6),10,10);
 near((orient(P,f,q) as typeof P).p,[0,2,5]);
 near((transform(P,f,[1,2,3],[0,0,90],2) as typeof P).p,[1,6,3]);
 const rail=line(origin,P);const moved=move(rail,vector(0,0,3)) as typeof rail;
 near(moved.points[0],[0,0,3]);near(loft(rail,moved).upper.points[1],[2,0,3]);
 const vertical=plane(origin,'XZ',10,10);const tilted=rotate(vertical,f,45) as typeof vertical;
 const cut=intersection(f,tilted);assert(Math.abs(cut.points[0][0]-cut.points[0][1])<1e-8);
 assert.equal(move([origin,P],vector(1,0,0)).length,2);
});


test('field colors and depth change with the attractor input and guide keys stay stable',()=>{
 const a=evaluate(files),b=evaluate({...files,'project.ts':editArgument(files['project.ts'],'attractor',0,'2')});
 assert.notDeepEqual(a.values.fieldPanels.members!.map(m=>m.properties.color),b.values.fieldPanels.members!.map(m=>m.properties.color));
 assert.notDeepEqual(a.values.fieldPanels.members!.map(m=>m.properties.depthMm),b.values.fieldPanels.members!.map(m=>m.properties.depthMm));
 assert(new Set(a.values.gradientPanels.members!.map(m=>m.properties.color)).size>1);
 assert.deepEqual(a.values.facadeGrid.members!.map(m=>m.id),evaluate({...files,'project.ts':files['project.ts'].replace('b1: {at:0.083333','b1: {at:0.09')}).values.facadeGrid.members!.map(m=>m.id));
});


import {memberAt,memberEntries,isMemberSelection,selectionEntries,pathKey} from '../portable-project/core.ts';
import {pickMembers,filterMembers,memberSchedule} from '../portable-project/commands.ts';
import {viewMarks} from '../src/portable-page.ts';
test('nested members are addressed by explicit paths and queries share existing occurrences',()=>{
 const e=evaluate(files),root=e.values.nestedPanels;
 assert.equal(memberEntries(root).length,3);
 const sel=pickMembers(root,[['Module A','middle/right']]);
 const member=memberAt(root,['Module A','middle/right'])!;
 assert.equal(selectionEntries(sel)[0].member,member);
 assert.equal(selectionEntries(filterMembers(root,'kind','panel')).length,2);
 assert.equal(memberSchedule(sel).properties!.count,1);
 const missing=pickMembers(root,[['Module A','deleted']]);assert.deepEqual(missing.properties!.unresolved,[['Module A','deleted']]);
 const moved=move(sel,vector(0,0,2));
 assert.notEqual(moved.members![0].geometry,member.geometry);
 assert.equal(moved.members![0].source,pathKey(['Module A','middle/right']));
 const v=viewMarks(e,{objects:['nestedPanels'],camera:'axon',colors:{}});
 const aliases=viewMarks(e,{objects:['nestedPanels','chosenPanel','panelSelection'],camera:'axon',colors:{}});
 assert.deepEqual(aliases,v);assert(v.some(m=>m.pick.member===pathKey(['Module A','middle/right'])));
 const changed=evaluate({...files,'project.ts':editArgument(files['project.ts'],'cells',1,'[{"id":"left","at":0},{"id":"right","at":1}]')});
 assert(isMemberSelection(changed.values.chosenPanel));assert.deepEqual(changed.values.chosenPanel.properties!.unresolved,[['Module A','middle/right']]);
});


test('24 adaptive modules contain panels frames and fixing occurrences, and update their downstream views and schedules',()=>{
 const a=evaluate(files),assembly=a.values.assembly,modules=a.values.modules;
 assert.equal(modules.members!.length,24);
 assert.equal(a.values.facadeSchedule.properties!.count,21);
 const module=memberAt(assembly,['F/b6/b7/d0/d1'])!,panel=memberAt(assembly,['F/b6/b7/d0/d1','panel'])!;
 assert.equal(module.properties.depthMm,150);assert.equal(panel.properties.depthMm,150);
 assert(memberAt(assembly,['F/b6/b7/d0/d1','frame','left','fixing1'])?.geometry.length);
 assert.equal(memberAt(modules,['F/b6/b7/d0/d1','panel']),panel);
 assert.equal(a.values.copiedModule.members!.length,1);
 const original=memberAt(assembly,['F/b0/b1/d0/d1','panel'])!,copy=a.values.copiedModule.members![0].members!.find(m=>m.id==='panel')!;
 assert(Math.abs(copy.geometry[0].points[0][0]-original.geometry[0].points[0][0]-11)<1e-8);
 const changed=evaluate({...files,'project.ts':editArgument(files['project.ts'],'facadeAttractor',0,'15')});
 assert.deepEqual(changed.values.modules.members!.map(m=>m.id),modules.members!.map(m=>m.id));
 assert.notDeepEqual(changed.values.facadeSchedule.properties!.rows,a.values.facadeSchedule.properties!.rows);
 assert.notDeepEqual(changed.values.facadeDepthView.properties!.colors,a.values.facadeDepthView.properties!.colors);
 const removed=evaluate({...files,'project.ts':files['project.ts'].replace('  b1: {at:0.083333, primary:false},\n','')});
 assert.equal(removed.values.modules.members!.length,22);
 assert.deepEqual(removed.values.pickedModule.properties!.unresolved,[['F/b0/b1/d0/d1']]);
 assert.equal(removed.values.copiedModule.members!.length,0);
});


import {dataReferences} from '../src/data-references.ts';
test('ordinary structured outputs expose exact nested typed source expressions',()=>{
 const e=evaluate(files),refs=dataReferences(e.values);
 assert.equal(refs.resolve('movedCurves[0]')?.value.kind,'curve');
 assert.equal(refs.resolve('division.surface1.edges["U/b0/d0/b0/d1"]')?.value.kind,'curve');
 assert.equal(refs.resolve('division.surface1.cells["F/b0/b1/d0/d1"]')?.value.kind,'cell');
 assert.equal(refs.resolve('memberAt(assembly, ["F/b6/b7/d0/d1","frame","left","fixing1"])!')?.value.kind,'fixing');
 const original=e.values.movedLoft.geometry;
 const changed=evaluate({...files,'project.ts':editArgument(files['project.ts'],'trVector',0,'3')});
 assert.notDeepEqual(changed.values.movedLoft.geometry,original);
 const a=definitions('export const x=loft(movedCurves[0], division.surface1.edges["U/b0/d0/b0/d1"]);').get('x')!;
 assert(a.args.every(x=>x.editable&&x.ref));
 assert.equal(move([point(0,0,0)],vector(0,0,1)).length,1);
 assert.equal(refs.resolve('division.surface1.edges["removed"]'),undefined);
 const lit=evaluate({...files,'project.ts':files['project.ts']+'\nexport const literal={a:[1,2],b:4};'});
 assert.equal(dataReferences(lit.values).resolve('literal.a[1]')?.value.properties?.value,2);
});

test('source-owned nested visibility applies to actual referenced data without changing geometry',()=>{
 const e=evaluate(files),root=memberAt(e.values.assembly,['F/b0/b1/d0/d1','panel'])!;
 const ref='memberAt(assembly, ["F/b0/b1/d0/d1","panel"])!';
 const marks=viewMarks(e,{objects:['assembly'],camera:'axon',colors:{}}),hidden=viewMarks({...e,visibility:{'':{hide:[ref]}}},{objects:['assembly'],camera:'axon',colors:{}});
 assert(marks.some(m=>m.pick.member===pathKey(['F/b0/b1/d0/d1','panel'])));
 assert(!hidden.some(m=>m.pick.member===pathKey(['F/b0/b1/d0/d1','panel'])));
 assert.deepEqual(root,memberAt(e.values.assembly,['F/b0/b1/d0/d1','panel']));
 const only=viewMarks({...e,visibility:{'':{show:[ref]}}},{objects:[],camera:'axon',colors:{}});
 assert(only.length>0&&only.every(m=>m.pick.member===pathKey(['F/b0/b1/d0/d1','panel'])));
});

import {computeGraph,graphLayout} from '../src/compute-graph.ts';
test('graph derives actual named calls and output ports, not a second model',()=>{
 const e=evaluate(files),graph=computeGraph(files['project.ts'],e),byName=new Map(graph.map(n=>[n.name,n]));
 assert.deepEqual(byName.get('movedLoft')!.inputs.map(i=>i.refs.map(r=>r.expression)),[['movedCurves[0]'],['movedCurves[1]']]);
 assert.deepEqual(byName.get('movedCurves')!.outputs.map(r=>r.expression),['movedCurves']);
 assert(byName.get('depthView')!.partial);
 assert(!graph.some(n=>n.name.includes('F/b0/')));
 const layout=graphLayout(graph);
 assert.deepEqual(layout.nodes.map(n=>[n.name,n.x,n.y]),graphLayout(graph).nodes.map(n=>[n.name,n.x,n.y]));
 const positions=new Map(layout.nodes.map(n=>[n.name,n]));
 for(const edge of layout.edges)assert(positions.get(edge.owner)!.y<positions.get(edge.to)!.y);
 assert(layout.edges.some(e=>e.from==='movedCurves[0]'&&e.to==='movedLoft'));
 const changed=editArgument(files['project.ts'],'movedLoft',0,'lower'),b=evaluate({...files,'project.ts':changed});
 assert.equal(computeGraph(changed,b).find(n=>n.name==='movedLoft')!.inputs[0].refs[0].expression,'lower');
 const scope=computeGraph(files['project.ts'],e,'02 Curves and collections');assert(scope.some(n=>n.name==='trVector')&&scope.some(n=>n.name==='division'));
 const large=files['project.ts']+'\nexport const big=Array.from({length:6000},(_,i)=>i);';
 const largeGraph=computeGraph(large,evaluate({...files,'project.ts':large}));
 assert.equal(largeGraph.length,graph.length+1);assert(largeGraph.find(n=>n.name==='big')!.partial);
 assert(largeGraph.find(n=>n.name==='big')!.outputs.length===1);
});

import {upstreamFocus,selectionBlue,derivedGreen,contextGray,editableOrange,downstreamPink} from '../src/focus-model.ts';
test('Focus follows known upstream calls, retains target and deduplicates shared primitives',()=>{
 const e=evaluate(files),settings={objects:e.display,camera:'axon',colors:{}},normal=viewMarks(e,settings);
 const plan=upstreamFocus(files['project.ts'],e,{name:'assembly'},n=>n==='facadeAttractor'||n.startsWith('low')?'handles':'derived');
 for(const name of ['modules','framingParts','pickedFins','ruleFins','cap','guideSurface','facadeDepth','facadeAttractor','lowA','bays','divisions'])assert(plan.roles.has(name),name);
 assert.equal(plan.roles.get('copiedModule'),'downstream');
 assert.equal(plan.roles.get('facadeAttractor'),'handles');
 assert.equal(new Set(normal.map(m=>m.sourcePrimitive)).size,normal.length);
 const picked=upstreamFocus(files['project.ts'],e,{name:'pickedModule'},()=> 'derived');
 assert(picked.targetOccurrences.every(m=>m.name==='assembly'));
 const nested=upstreamFocus(files['project.ts'],e,{name:'assembly',member:pathKey(['F/b6/b7/d0/d1','panel'])},()=> 'derived');
 assert.deepEqual(nested.targetOccurrences,[nested.target]);
 const raw=files['project.ts']+'\nexport const big=Array.from({length:6000},(_,i)=>point(i%100,0,Math.floor(i/100)));',more=evaluate({...files,'project.ts':raw});
 const p=upstreamFocus(raw,more,{name:'big',member:pathKey(['5999'])},()=> 'derived');assert(p.partial);
 assert.deepEqual(p.targetOccurrences,[p.target]);
});

import {isRowRecord,rowRecordFromValue} from '../src/record-table.ts';
test('ordinary guide records replace constructors; generic scalar tables preserve stable keys',()=>{
 const e=evaluate(files);assert.equal(e.values.bays.kind,'record');assert.equal(e.values.divisions.kind,'record');assert(!e.values.b0);
 assert(isRowRecord(rowRecordFromValue(e.values.bays)));assert(!isRowRecord({row:{value:[1]}}));
 assert.equal(e.values.facadeGrid.members!.length,24);assert.throws(()=>evaluate({...files,'project.ts':files['project.ts'].replace('b1: {at:0.083333','b1: {at:0')}),/distinct guide positions/);
 const reordered=files['project.ts'].replace('  b0: {at:0, primary:true},\n  b1: {at:0.083333, primary:false},','  b1: {at:0.083333, primary:false},\n  b0: {at:0, primary:true},');
 assert.deepEqual(evaluate({...files,'project.ts':reordered}).values.facadeGrid.members!.map(m=>m.id),e.values.facadeGrid.members!.map(m=>m.id));
});

test('command icon metadata is portable and every built-in descriptor declares an icon',()=>{const e=evaluate(files);assert(e.commands.length>30);assert(e.commands.every(c=>typeof c.icon==='string'&&c.icon.length>0));const changed=evaluate({...files,'commands.ts':files['commands.ts'].replace("name:'point',icon:'CircleDot'","name:'point',icon:'Ruler'")});assert.equal(changed.commands.find(c=>c.name==='point')?.icon,'Ruler')});

import {dataReferences as occurrenceReferences,resolveOccurrence,pickKey as occurrenceKey} from '../src/data-references.ts';
test('shared geometry retains exact addresses independently of saved view order',()=>{
 const text=files['project.ts']+'\nexport const occurrenceA=point(40,0,0);\nexport const occurrenceB=occurrenceA;\nexport const occurrenceArray=[occurrenceA];';
 const e=evaluate({...files,'project.ts':text}),index=occurrenceReferences(e.values);
 const settings={objects:['occurrenceB','occurrenceA','occurrenceArray'],camera:'axon',colors:{}};
 const marks=viewMarks(e,settings),reverse=viewMarks(e,{...settings,objects:[...settings.objects].reverse()});
 assert.deepEqual(marks,reverse);assert.equal(marks.length,1);
 const m=marks[0],addresses=m.occurrences!;
 assert.deepEqual(addresses.map(p=>index.pick(p)?.expression),['occurrenceA','occurrenceB','occurrenceArray[0]']);
 assert.equal(index.occurrences.get(m.sourcePrimitive!)?.length,3);
 assert.equal(resolveOccurrence(addresses,[])?.name,'occurrenceA');
 assert.equal(resolveOccurrence(addresses,[{name:'occurrenceB'}])?.name,'occurrenceB');
 assert.equal(resolveOccurrence(addresses,[{name:'occurrenceB'}],p=>p.name!=='occurrenceB')?.name,'occurrenceA');
 const nested=addresses[2];assert.equal(occurrenceKey(resolveOccurrence(addresses,[nested])!),occurrenceKey(nested));
 const hidden=viewMarks(e,{...settings,objects:['occurrenceB']});
 assert.equal(hidden.length,1);assert.deepEqual(hidden[0].occurrences,[{name:'occurrenceB'}]);assert.equal(hidden[0].provenance?.length,3);
});

import {connectedSource,panelScope,memberOverrideScope,writableInput} from '../src/edit-scope.ts';
test('edit scope only exposes an explicit writable member override; partial dependencies remain unknown',()=>{
 const e=evaluate(files),source=files['project.ts'],defs=definitions(source),cmd=e.commands.find(c=>c.name==='makePanels');
 const member=e.values.panels.members![0];
 assert.equal(memberOverrideScope(cmd,defs.get('panels'),member,[member.id])?.property,'depthMm');
 assert.equal(memberOverrideScope(cmd,defs.get('panels'),member,['nested',member.id]),undefined);
 const opaque=definitions(source.replace('makePanels(cells,200,{})','makePanels(cells,200,Object.create(null))'));
 assert.equal(memberOverrideScope(cmd,opaque.get('panels'),member,[member.id]),undefined);
 const text=source+'\nexport const conditional = line(true ? A : B, B);\n',evaluated=evaluate({...files,'project.ts':text});
 const graph=computeGraph(text,evaluated),conditional=graph.find(n=>n.name==='conditional')!;
 assert(conditional.partial);assert.deepEqual(conditional.inputs.flatMap(i=>i.refs.map(r=>r.expression)),['B']);
 assert.equal(writableInput(conditional.inputs[0].port!,definitions(text).get('conditional')!.args[0]),false);
 const focus=upstreamFocus(text,evaluated,{name:'conditional'},()=> 'derived');assert(focus.partial);assert.deepEqual(focus.unresolved,[{name:'conditional',index:0}]);assert(!focus.roles.has('A'));
 const local=evaluate({...files,'project.ts':source.replace('makePanels(cells,200,{})','makePanels(cells,200,{"middle/right":350})')});
 assert.deepEqual(local.values.panels.members![0].geometry,e.values.panels.members![0].geometry);assert.notDeepEqual(local.values.panels.members![1].geometry,e.values.panels.members![1].geometry);
 const shared=evaluate({...files,'project.ts':source.replace('B = point(0,-0.7,0)','B = point(0,-1.9,0)')});
 for(let i=0;i<2;i++)assert.notDeepEqual(shared.values.panels.members![i].geometry,e.values.panels.members![i].geometry);
});

test('projection and dependency caches are revision-scoped, bounded and preserve visibility',()=>{
 const e=evaluate(files),text=files['project.ts'];
 assert.equal(dataReferences(e.values),dataReferences(e.values));
 assert.equal(definitions(text),definitions(text));
 assert.equal(computeGraph(text,e),computeGraph(text,e));
 const opts={objects:['panels'],camera:'axon',colors:{},temporary:true};
 const a=viewMarks(e,opts);assert(a.length);assert.equal(viewMarks(e,opts),a);
 assert.deepEqual(viewMarks(e,{...opts,objects:[]}),[]);
 const recolored=viewMarks(e,{...opts,colors:{panels:0xff0000}});assert.notEqual(recolored,a);assert.notEqual(recolored[0].primitive.color,a[0].primitive.color);
 for(let i=0;i<14;i++)viewMarks(e,{...opts,colors:{panels:i}});
 assert.notEqual(viewMarks(e,opts),a,'visibility cache is bounded');
 const changed=evaluate({...files,'project.ts':text.replace('makePanels(cells,200,{})','makePanels(cells,350,{})')});
 assert.notEqual(dataReferences(changed.values),dataReferences(e.values));
 assert.notEqual(viewMarks(changed,opts),a);assert.notEqual(computeGraph(text,changed),computeGraph(text,e));
});

import {interactionAppearance} from '../src/focus-colors.ts';
test('interaction tint retains material and translucent opacity without affecting geometry',()=>{
 const base=0x99aabb;
 assert.deepEqual(interactionAppearance(base,1,undefined,false),{color:base,opacity:1});
 for(const role of ['handles','derived','downstream','context'] as const){const a=interactionAppearance(base,1,role,false);assert(a.opacity>0&&a.opacity<1);assert.notEqual(a.color,base)}
 const selected=interactionAppearance(base,1,'target',true,.18,true);assert(selected.opacity<1&&selected.color!==selectionBlue&&selected.color!==base);
 assert.equal(interactionAppearance(base,.09,'derived',false).opacity,.09);assert.equal(interactionAppearance(base,1,'context',false,.35).opacity,.35);
});

test('panel edits require an exact selection route to one writable generator',()=>{
 const source=files['project.ts'],e=evaluate(files),defs=definitions(source),path=['F/b6/b7/d0/d1','panel'];
 for(const name of ['assembly','glazedOnly','modules']){
  const scope=panelScope(e,defs,name,path);
  assert.equal(scope?.name,'modules');assert.equal(scope?.depth,150);assert(scope?.local)
 }
 const opaque=definitions(source.replace('{"F/b6/b7/d0/d1":150}','calculatedOverrides'));
 assert.match(panelScope(e,opaque,'assembly',path)?.reason??'',/literal/);
 const ambiguous=definitions(source.replace('assemble([modules,','assemble([modules,modules,'));
 assert.match(panelScope(e,ambiguous,'assembly',path)?.reason??'',/trace/);
 const copy=structuredClone(e.values.assembly);
 assert(!panelScope({...e,values:{...e.values,assembly:copy}},defs,'assembly',path)?.override)
});

test('direct reference edits preserve declaration order, types and other uses',()=>{
 const text=files['project.ts'],model=evaluate(files);
 const edit=(ref:string,vector?:string)=>connectedSource(text,model,'movedLoft',0,ref,vector?{name:'move1',vector}:undefined);
 assert.equal(edit('lower'),text.replace('loft(movedCurves[0],','loft(lower,'));
 assert.equal(edit('movedCurves[0]','east'),text.replace('export const movedLoft=loft(movedCurves[0],','export const move1 = move(movedCurves[0], east);\nexport const movedLoft=loft(move1,'));
 assert.throws(()=>edit('P1'),/compatible/);
 assert.throws(()=>edit('movedCurves[0]','P1'),/vector/);
 assert.throws(()=>edit('scaled'),/before/);
 assert.throws(()=>connectedSource(text,model,'reverseArc',0,'reverseArc'),/cycle/);
 const expr=text.replace('loft(movedCurves[0],','loft(true ? lower : upper,');
 assert.throws(()=>connectedSource(expr,model,'movedLoft',0,'upper'),/computed/);
});

import {assemble,guideGrid,makePanels} from '../portable-project/commands.ts';
import {collectValues} from '../portable-project/core.ts';
test('domain kinds preserve data addresses and assemblies reject ambiguous paths',()=>{
 const bay={kind:'bay',properties:{finish:'glass'},depth:5},refs=dataReferences(collectValues({bay,list:[bay],keyed:{'0':bay},simple:{kind:'bay',depth:5}}));
 assert.equal(refs.resolve('simple.depth')?.value.properties?.value,5);
 assert.equal(refs.resolve('bay.kind')?.value.properties?.value,'bay');
 assert.equal(refs.resolve('list[0].properties.finish')?.value.properties?.value,'glass');
 for(const expr of ['bay.depth','list[0].depth','keyed["0"].depth'])assert.equal(refs.resolve(expr)?.value.properties?.value,5);
 const part=(i:number)=>({kind:'collection',members:[{id:'A',kind:'panel',properties:{i},geometry:[]}]});
 assert.throws(()=>assemble([part(1),part(2)]),/A.*parts\[0\].*parts\[1\]/);
 assert.equal(evaluate(files).values.assembly.members?.length,99);
});
test('guide changes keep overrides unresolved until the exact key returns',()=>{
 const surface=loft(line(point(0,0,0),point(3,0,0)),line(point(0,0,3),point(3,0,3)));
 const a={at:0},b={at:1},key='F/a/b/a/b';
 const build=(guides:Record<string,{at:number}>)=>makePanels(guideGrid(surface,guides,{a,b}),200,{[key]:350});
 for(const panels of [build({a,c:b}),build({a,b,m:{at:.5}})]){
 assert.deepEqual(panels.properties?.unresolved,[key]);
  assert(panels.members?.every(x=>x.properties.depthMm===200));
 }
 assert.equal(build({b,a}).members?.[0].properties.depthMm,350);
});
