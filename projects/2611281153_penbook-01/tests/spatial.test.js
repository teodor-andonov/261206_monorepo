import test from 'node:test';
import assert from 'node:assert/strict';
import { board, sheet, note, pages } from './fixtures/spatial.js';
import { convertLayout, changeExtent } from '../src/index.js';
import { freeBounds, axisAllocation, resolveExtent, layoutVisuals } from '../src/layouts/render.js';
import { safeLink } from '../src/content/markdown.js';
import { safeSvgAttribute } from '../src/content/svg.js';
import { safeColor, safeBorder } from '../src/render/style.js';
import { presentationContext } from '../src/render/renderer.js';
import { zoomAt, screenToDocument, fitCamera, fixedPages } from '../src/views/navigation.js';

test("three content modules, registered layout/view visual hooks, resource sharing",()=>{
  const {engine,registry}=note();
  assert.deepEqual(registry.list("content").map(x=>x.id),["text","image","svg"]);
  assert.ok(registry.list("layout").every(x=>typeof x.visual.child==="function"));
  assert.ok(registry.list("view").every(x=>typeof x.visual.enter==="function"));
  assert.equal(engine.block("image").data.resourceId,engine.block("image-two").data.resourceId);
  assert.equal(engine.resourceCount,1);
});
test("resource MIME restrictions and transaction rollback",()=>{
  const {engine}=note(),before=engine.document;
  assert.throws(()=>engine.transact("bad",tx=>{
    tx.block("image").data.resourceId=tx.importResource(new Uint8Array([1]),"image/svg+xml");
  }),/unsupported raster/);
  assert.equal(engine.document,before);
});
test("independent extent/size resolution and unconstrained fill fallback",()=>{
  assert.deepEqual(axisAllocation({mode:"fill"},false),{css:"max-content",definite:false});
  assert.deepEqual(axisAllocation({mode:"fill"},true),{css:"100%",definite:true});
  assert.deepEqual(resolveExtent({mode:"fixed",value:200},{definite:false}),{css:"200px",definite:true});
  assert.deepEqual(resolveExtent({mode:"available"},{definite:false}),{css:"max-content",definite:false});
});
test("native flow and overlapping grid style semantics",()=>{
  const {engine}=sheet(),root=engine.document.root;
  const context={definite:{x:true,y:true}};
  const overlay=layoutVisuals.grid.child(engine.block("annotation"),root,context);
  assert.equal(overlay.styles.gridColumn,"1 / span 3");
  assert.equal(overlay.styles.gridRow,"1 / span 3");
  assert.equal(overlay.styles.zIndex,"10");
  assert.equal(overlay.styles.justifySelf,"stretch");
  assert.equal(layoutVisuals.grid.container(root,context).gridTemplateColumns,"repeat(3, minmax(0,1fr))");
  assert.equal(layoutVisuals.grid.container(root,{definite:{x:false,y:false}}).gridTemplateColumns,"repeat(3, minmax(0,1fr))");
});
test("free bounds include negative and rotated content and exclude invisible objects",()=>{
  assert.deepEqual(freeBounds([{x:-20,y:-10,width:80,height:30},{x:100,y:30,width:10,height:20},{x:-999,y:-999,width:1,height:1,visible:false}],{x:false,y:false},5),{x:-20,y:-10,width:140,height:70});
  const b=freeBounds([{x:0,y:0,width:100,height:20,rotation:90}],{x:false,y:false});
  assert.ok(b.x<=-20&&b.height>=100);
});
test("free-grid-flow-free restores stored coordinates, identities and payloads; undo works",()=>{
  const {engine}=board(),start=engine.document;
  const snapshot=()=>Object.fromEntries(engine.document.root.children.map(b=>[b.id,{data:b.data,free:b.placement.byLayout.freeform}]));
  const expected=snapshot();
  const warnings=engine.transact("Grid",tx=>convertLayout(tx,"root",{type:"grid",columns:2})).value;
  assert.ok(warnings.length);assert.equal(engine.document.root.extent.x.mode,"auto");
  engine.transact("Flow",tx=>convertLayout(tx,"root",{type:"flow",direction:"horizontal"}));
  engine.transact("Free",tx=>convertLayout(tx,"root",{type:"freeform"}));
  assert.deepEqual(snapshot(),expected);
  engine.undo();assert.equal(engine.document.root.layout.type,"flow");
  engine.undo();engine.undo();assert.equal(engine.document,start);
});
test("explicit extent conversion independent from view",()=>{
  const {engine}=sheet();engine.transact("Auto",tx=>changeExtent(tx,"root",{x:{mode:"fixed",value:600},y:{mode:"auto"}}));
  assert.equal(engine.document.root.layout.type,"grid");assert.equal(engine.document.root.extent.y.mode,"auto");
  engine.undo();assert.equal(engine.document.root.extent.y.value,360);
});
test("camera zoom is cursor anchored, fit and inverse coordinates; pages are ordinary containers",()=>{
  const c={scale:1,x:10,y:20},before=screenToDocument(c,110,120);
  assert.deepEqual(screenToDocument(zoomAt(c,2,110,120),110,120),before);
  const fit=fitCamera(800,600,400,200,0);assert.deepEqual(fit,{scale:2,x:0,y:100});
  const {engine}=pages();assert.deepEqual(fixedPages(engine.document.root).map(x=>x.id),["page-1","page-2"]);
});
test("safe link, CSS, and SVG attribute policy rejects active and remote values",()=>{
  assert.equal(safeLink("javascript:alert(1)"),null);
  assert.equal(safeLink("https://example.com"),"https://example.com");
  assert.equal(safeColor("url(https://example.com)"),"");
  assert.equal(safeBorder("1px solid url(x)"),"");
  assert.equal(safeSvgAttribute("onload","alert(1)"),null);
  assert.equal(safeSvgAttribute("href","https://example.com"),null);
  assert.equal(safeSvgAttribute("fill","url(#a)"),null);
  assert.equal(safeSvgAttribute("d","M0 0 L20 20 Z"),"M0 0 L20 20 Z");
  assert.equal(safeSvgAttribute("viewBox","0 0 -20 20"),null);
  assert.equal(safeSvgAttribute("viewBox","0 0 1e999 20"),null);
});

test("presentation context has no editing capability",()=>{
  const {engine}=note(),ctx=presentationContext(engine.context("heading"));
  assert.equal("commit" in ctx,false);
  assert.equal(ctx.data.markdown,engine.block("heading").data.markdown);
  assert.ok(Object.isFrozen(ctx));
});
