import assert from 'node:assert/strict';
import test from 'node:test';
import { viewModelStatus } from '../src/tools/project/views.js';

test('view status only reports missing or retained results the view uses', () => {
  const states = new Map([['grid', { status: 'ready', records: [{}] }],
    ['details', { status: 'stale', records: [{}] }]]);
  const runtime = { model: id => states.get(id) };
  assert.equal(viewModelStatus({ models: ['grid', 'reference'] }, null, runtime).message, 'Missing results: reference');
  assert.equal(viewModelStatus({ models: ['grid', 'details'] }, null, runtime).message, 'Retained results: details (stale)');
});

import { createCanvasComposition, elementTree, orderedElements, visibleOnCanvas } from '../src/app/canvas-composition.js';
import { canvasModelIds } from '../src/tools/project/canvases.js';

const rect = {x:0,y:0,width:20,height:10};
const camera={projection:'orthographic',position:[0,0,1],target:[0,0,0],verticalSize:10};
const view=(id,models,zIndex=0)=>({id,name:id,scene:{$ref:'scene:s'},camera,rect,models,zIndex});
const element=(id,zIndex,extra={})=>({id,name:id,type:'rectangle',...rect,zIndex,...extra});
const record=(modelId,id)=>({modelId,id,parts:[]});
const project={models:['a','b','unused'].map(id=>({descriptor:{id}}))};
function fixture(){
  return {id:'sheet',bounds:{width:100,height:100},scenes:[{id:'s',rules:[]}],
    views:[view('v1',['b','a'],2),view('v2',['a'],2),view('v3',[],0)],
    elements:[element('same',2,{type:'group',children:[element('child1',2),element('child2',1),element('child3',2)]}),element('under',-1)]};
}
test('composition resolves deterministic equal-z order, ownership, nested order and per-View scope',()=>{
  const canvas=fixture();
  const a=record('a','a'),b=record('b','b'),unused=record('unused','u'),local=record('canvas:sheet','local');
  const generated=[element('same',undefined),element('low',-2),element('high',3)];
  const compose=createCanvasComposition();
  const screen=compose(project,canvas,[a,unused,b],generated,[local]);
  const exported=createCanvasComposition()(project,canvas,[b,a],generated,[local]);
  assert.deepEqual(screen,exported);
  assert.deepEqual(screen.layers.map(l=>l.key),['generated/low','authored/under','view/v3','view/v1','view/v2','authored/same','generated/same','generated/high']);
  assert.deepEqual(screen.layers.map(l=>l.order),[0,1,2,3,4,5,6,7]);
  assert.deepEqual(screen.views.find(v=>v.id==='v1').presentation.records,[b,a]);
  assert.deepEqual(screen.views.find(v=>v.id==='v3').presentation.records,[]);
  const group=screen.elements.find(l=>l.key==='authored/same').source;
  assert.deepEqual(orderedElements(group.children).map(e=>e.id),['child2','child1','child3']);
  assert.deepEqual([...elementTree([group])].map(e=>e.id),['same','child1','child2','child3']);
  assert.deepEqual(canvasModelIds(canvas,project),['b','a']);
  // Camera and layout changes reuse appearance; a changed scoped record does not.
  const edited={...canvas,views:canvas.views.map(v=>({...v,camera:{...v.camera,verticalSize:12},rect:{...v.rect,x:1}}))};
  const later=compose(project,edited,[b,a,record('unused','changed')],generated,[local]);
  assert.equal(later.views.find(v=>v.id==='v1').presentation,screen.views.find(v=>v.id==='v1').presentation);
  const changed=compose(project,edited,[b,{...a,color:'#00ff00'}],generated,[local]);
  assert.notEqual(changed.views.find(v=>v.id==='v1').presentation,later.views.find(v=>v.id==='v1').presentation);
});
test('default View scope includes local generated records and excludes other Canvas results; extent and clipping are shared',()=>{
  const canvas={...fixture(),bounds:null,views:[view('all',undefined),view('explicit',['canvas:sheet'])],
    elements:[element('outside',0,{x:-5,y:-6})]};
  const a=record('a','a'),local=record('canvas:sheet','local');
  const result=createCanvasComposition()(project,canvas,[a,record('canvas:other','other')],[],[local]);
  assert.deepEqual(result.views[0].presentation.records,[a,local]);
  assert.deepEqual(result.views[1].presentation.records,[local]);
  assert.deepEqual(result.extent,{x:-5,y:-6,width:25,height:16});
  assert(visibleOnCanvas(rect,result.extent));
  assert(!visibleOnCanvas({...rect,x:20},result.extent));
  assert.deepEqual(canvasModelIds(canvas,project),['a','b','unused']);
});
