import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validate} from '../src/model.mjs';
import {renderBlocks,collectPages} from '../src/render.mjs';
import {centredPoint,pointFromPointer} from '../src/image-position.mjs';
import {createProjectHistory} from '../src/project-history.mjs';

const seed=JSON.parse(await readFile(new URL('../content/site.json',import.meta.url),'utf8'));
const image=(id='positioned')=>({id,type:'image',source:seed.assets[0].id,fit:'cover'});
test('V5 image position validates only finite percentage pairs on Image Items',()=>{
 for(const point of [{x:0,y:100},{x:50,y:50},{x:12.5,y:75}]){
  const d=structuredClone(seed),n=image();n.focalPoint=point;n.area={x1:1,y1:1,x2:2,y2:2};d.pages[0].composition.children.push(n);assert.doesNotThrow(()=>validate(d));
 }
 for(const point of [null,[],{x:50},{x:50,y:50,z:1},{x:'50',y:50},{x:-1,y:20},{x:101,y:20},{x:NaN,y:20},{x:50,y:Infinity}]){
  const d=structuredClone(seed),n=image();n.focalPoint=point;n.area={x1:1,y1:1,x2:2,y2:2};d.pages[0].composition.children.push(n);assert.throws(()=>validate(d),/focal point/);
 }
 const d=structuredClone(seed);d.pages[0].composition.focalPoint={x:50,y:50};assert.throws(()=>validate(d),/focal point/);
});
test('V5 focal point is instance-owned and uses shared rendering with bound images',()=>{
 const n={...image(),source:'{{cover}}',focalPoint:{x:15,y:80}},context={cover:seed.assets[0].id},before=structuredClone({n,context,seed});
 const html=renderBlocks([n],context,seed);assert.match(html,/object-position:15% 80%/);
 assert.match(renderBlocks([{...n,fit:'contain'}],context,seed),/b-image contain/);
 assert.doesNotMatch(renderBlocks([{...n,fit:'contain'}],context,seed),/object-position/);
 assert.doesNotMatch(renderBlocks([image()],null,seed),/object-position/);
 assert.deepEqual({n,context,seed},before);
 const d=structuredClone(seed),node=d.pages[0].composition.children[0].children[1].children.find(n=>n.type==='image');node.focalPoint={x:0,y:100};assert.match(collectPages(d).find(p=>p.route==='/').html,/object-position:0% 100%/);
});
test('V5 pointer focal point clamps to image boundaries and centre remains a safe default',()=>{
 const r={left:20,top:30,width:200,height:100};
 assert.deepEqual(pointFromPointer(r,{x:120,y:80}),centredPoint());
 assert.deepEqual(pointFromPointer(r,{x:-100,y:300}),{x:0,y:100});
 assert.deepEqual(pointFromPointer(r,{x:220,y:30}),{x:100,y:0});
});
test('V5 history descriptions follow undo/redo, no-ops, branching and bounded eviction',()=>{
 const h=createProjectHistory({value:0},()=>{}, {limit:2});
 h.accept({value:1},{label:'Edit text'});h.accept({value:2},{label:'Position image'});
 assert.equal(h.undoLabel(),'Position image');h.undo();assert.equal(h.redoLabel(),'Position image');assert.equal(h.undoLabel(),'Edit text');
 h.redo();assert.equal(h.undoLabel(),'Position image');assert.equal(h.accept({value:2},{label:'No change'}),false);assert.equal(h.undoLabel(),'Position image');
 h.undo();h.accept({value:3},{label:'Change grid'});assert.equal(h.redoLabel(),'');h.accept({value:4},{label:'Move object'});
 assert.equal(h.undo().value,3);assert.equal(h.undoLabel(),'Change grid');h.undo();assert.equal(h.canUndo(),false);
 h.reset({value:0});assert.equal(h.undoLabel(),'');assert.equal(h.redoLabel(),'');
});
