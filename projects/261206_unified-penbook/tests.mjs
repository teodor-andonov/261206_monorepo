import assert from "node:assert/strict";
import {demo,runTests,validate,copy,entity,kind,rawMembers,members,convertSelection,reorderPlacement,seedProperties,groupMembers,stressDoc} from "./model.mjs";
import {splitDocument,joinDocument,writeFolder,readFolder} from "./storage.mjs";
console.log(runTests());
const d=demo(),[note,gallery,actions,board,report]=d.navigation;
const old=copy(d.blocks),before=rawMembers(d,gallery).map(p=>p.target);
convertSelection(d,gallery,"manual");assert.deepEqual(rawMembers(d,gallery).map(p=>p.target),before);assert.deepEqual(d.blocks,old);assert.ok(rawMembers(d,gallery).every(p=>!p.generated));
const p=rawMembers(d,gallery)[0];reorderPlacement(d,gallery,p.id,1);assert.equal(rawMembers(d,gallery)[1].id,p.id);
convertSelection(d,gallery,"query");assert.equal(d.containers[gallery].selection.placements,undefined);
assert.deepEqual(seedProperties(d,actions),{category:"Action"});d.containers[actions].selection.query.filters.push({key:"tags",op:"contains",value:"test"});assert.deepEqual(seedProperties(d,actions),{category:"Action",tags:["test"]});
assert.equal(kind(d,"constructor"),null);assert.equal(entity(d,"__proto__"),undefined);
d.containers[report].columns=["status","tags"];d.containers[report].groupBy="category";d.containers[report].gridColumns=3;validate(d);
const bad=copy(d);bad.containers[report].columns=["missing"];assert.throws(()=>validate(bad),/Invalid columns/);
const split=splitDocument(d,"test-123");assert.ok(split.assets.length>0);assert.equal(split.manifest.storage,"adjacent");const dict=new Map(split.assets.map(x=>[x.path,x.base64]));assert.deepEqual(joinDocument(split.manifest,p=>dict.get(p)),d);
const broken=copy(split.manifest);Object.values(broken.resources)[0].path="../private";assert.throws(()=>joinDocument(broken,p=>dict.get(p)),/Unsafe/);assert.throws(()=>joinDocument(split.manifest,()=>undefined),/Missing/);
class Dir{constructor(){this.dirs=new Map();this.files=new Map();this.name="test"}async getDirectoryHandle(n,o={}){if(!this.dirs.has(n)){if(!o.create)throw Object.assign(Error("missing"),{name:"NotFoundError"});this.dirs.set(n,new Dir())}return this.dirs.get(n)}async getFileHandle(n,o={}){if(!this.files.has(n)){if(!o.create)throw Object.assign(Error("missing"),{name:"NotFoundError"});this.files.set(n,new Uint8Array())}const files=this.files;return {async getFile(){return new Blob([files.get(n)])},async createWritable(){let buffer;return {async write(data){buffer=data},async close(){files.set(n,buffer)},async abort(){}}}}}}
const dir=new Dir();await writeFolder(dir,d);assert.deepEqual(await readFolder(dir),d);d.title="Second save";await writeFolder(dir,d,{allowExisting:true});assert.deepEqual(await readFolder(dir),d);assert.equal(dir.dirs.get("resources").dirs.size,2);await assert.rejects(writeFolder(dir,d),/already contains/);await assert.rejects(writeFolder(dir,demo(),{allowExisting:true}),/already contains/);
for(const n of [1000,5000]){const t=performance.now(),s=stressDoc(n),ps=members(s,s.defaultContainer);assert.equal(ps.length,n/2);assert.equal([...groupMembers(s,ps,"status").values()].flat().length,n/2);assert.equal(Object.keys(validate(JSON.parse(JSON.stringify(s))).blocks).length,n);console.log("Scale "+n+": create, validate, query, group and JSON round trip "+Math.round(performance.now()-t)+"ms")}
console.log("Selection conversion, reorder, field seeding, grouping, schema validation, folder round-trip, path safety and scale tests passed.");
