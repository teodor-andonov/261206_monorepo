import test from "node:test";
import assert from "node:assert/strict";
import {createModel,fixture} from "../model.mjs";
test("selection toggle and range",()=>{const m=createModel(fixture);m.select("slab",{toggle:true});assert.deepEqual(m.get().selection,["wall","slab"]);m.select("core",{range:true});assert.deepEqual(m.get().selection,["slab","core"]);m.clear();assert.deepEqual(m.get().selection,[]);});
test("edit and undo/redo",()=>{const m=createModel(fixture);assert.equal(m.edit("wall","width",125),true);assert.equal(m.get().objects[0].width,125);m.undo();assert.equal(m.get().objects[0].width,100);m.redo();assert.equal(m.get().objects[0].width,125);assert.equal(m.edit("wall","width",-1),false);});
test("reorder, history, independent reset",()=>{const a=createModel(fixture),b=createModel(fixture);a.reorder("core","wall");assert.equal(a.get().objects[0].id,"core");assert.equal(b.get().objects[0].id,"wall");a.undo();assert.deepEqual(a.get().objects,fixture.objects);a.reset();assert.deepEqual(a.get(),fixture);});

test("move to end is a single undoable operation",()=>{const m=createModel(fixture);m.reorder("wall",null);assert.deepEqual(m.get().objects.map(o=>o.id),["slab","core","wall"]);m.undo();assert.deepEqual(m.get().objects,fixture.objects);assert.equal(m.canUndo(),false);});

test("external selection binding filters invalid and duplicate ids",()=>{const m=createModel(fixture);m.setSelection(["slab","core","slab","missing"]);assert.deepEqual(m.get().selection,["slab","core"]);assert.equal(m.canUndo(),false);});
