import {propertyGroups} from "./property-names.js";
import {installQueryPanel} from "./query-panel.js";
import * as T from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {USDLoader} from "three/addons/loaders/USDLoader.js";
import {detect} from "./format.js";
import {QUALITY} from "./quality.js";
import {captureMaterials,applyAppearance,disposeAppearance,materialInfo,DISPLAY_MODES} from "./appearance.js";
import {installResizers} from "./sidebars.js";
import {installBimGuide} from "./bim-guide.js";
import {buildEntityModel} from "./entity-adapters.js";
import {isLink,isGeometry,inherited,commonProperties} from "./entities.js";
import {configFor} from "./conversion.js";
import {icon,commandButton} from "./commands.js";
import {installMappingPanel} from "./mapping-panel.js";
import {autoMapping,demoMapping,mergeDiscovered,compileMapping} from "./mapping.js";
import {planOpenings,cutWallPreview} from "./wall.js";
import {prepareMeshes} from "./maya/subdivide.js";
import {applyLayerMode,layerCatalog,layerColor,objectLayerKey} from "./maya/layers.js";
import {exportMesh3dm} from "./maya/rhino-export.js";
import {initIFC,readIFC,inspectIFC} from "./ifc-viewer.js";
import {makeSchedule} from "./schedule.js";
const $=id=>document.getElementById(id), viewport=$("viewport"), tree=$("tree"), details=$("details");
const renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));viewport.prepend(renderer.domElement);
const scene=new T.Scene(), camera=new T.PerspectiveCamera(45,1,.001,1e8);
camera.position.set(5,4,6);const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
scene.add(new T.HemisphereLight(0xffffff,0x777777,2.3));const light=new T.DirectionalLight(0xffffff,2.4);light.position.set(5,8,3);scene.add(light);
const rim=new T.DirectionalLight(0xffffff,.8);rim.position.set(-5,2,-5);scene.add(rim);
const root=new T.Group(),documents=[];
let grid,selected=null,wire=false,gridVisible=true,worker=null,collapsed=new Set(),busy=false,quality="normal",sceneSphere=null,displayMode="material",nextDocumentId=0;
scene.add(root);
const css=k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim();
const color=k=>new T.Color(css(k));
const status=s=>$("status").textContent=s;
const renderable=o=>o.isMesh||o.isLine||o.isPoints;
const nodeChildren=o=>o.userData.document?.mode==="brep"?[...(o.children[0]?.children||[]),...o.children.filter(c=>c.userData.entityMetadata)]:o.children.filter(c=>!c.userData.previewEdge);
const name=o=>o.name||o.type;
const kind=o=>o.userData.kind||(o.isMesh?"Mesh":o.isPoints?"Points":o.isLine?"Curve":o.isGroup?"Group":o.type);
const fmt=n=>Number.isFinite(n)?Number(n.toPrecision(6)).toLocaleString("en-GB",{maximumFractionDigits:9}):"—";
function dispose(o){const geometries=new Set(),materials=new Set(),textures=new Set();o.traverse(x=>{if(x.geometry)geometries.add(x.geometry);disposeAppearance(x,materials,textures);});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}
function fileOf(o){for(let p=o;p&&p!==root;p=p.parent)if(p.userData.document)return p.userData.document;return null;}
function updateEmpty(){const empty=$("empty");empty.hidden=documents.length>0||busy; $("fileName").textContent=documents.length===1?documents[0].name:documents.length+" files";}
function updateTheme(){scene.background=color("--view");if(grid&&sceneSphere)rebuildGrid(new T.Box3().setFromObject(root));refreshMaterials();}
window.addEventListener("testlab:themechange",updateTheme);
new MutationObserver(updateTheme).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
function material(){return new T.MeshStandardMaterial({color:color("--mesh"),roughness:.78,metalness:0,side:T.DoubleSide});}
function isSelected(o){for(let p=o;p;p=p.parent)if(p===selected||selectedSet.has(p))return true;return false;}
function refreshMaterials(){if(wire)root.traverse(o=>{if(!o.isMesh||!o.geometry||o.children.some(c=>c.userData.previewEdge)||o.parent?.children.some(c=>c.userData.previewEdge))return;const edge=new T.LineSegments(new T.EdgesGeometry(o.geometry,20),new T.LineBasicMaterial({color:color("--grid-major")}));edge.userData.previewEdge=true;edge.name="Boundary and crease edges";o.add(edge);});root.traverse(o=>{if(!renderable(o)||!o.material)return;if(o.userData.previewEdge){o.material.color.copy(color(isSelected(o)?"--accent":"--grid-major"));o.visible=wire;return;}const doc=fileOf(o);applyAppearance(o,{mode:displayMode,selected:isSelected(o),accent:color("--accent"),clay:color("--mesh"),wire:false,seed:(doc?.id||0)+":"+childPath(o,doc?.group).join("/")});});$("viewLabel").textContent="Perspective · "+DISPLAY_MODES[displayMode];}
function rebuildGrid(box){if(grid){scene.remove(grid);dispose(grid);}const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3()),extent=Math.max(size.x,size.y,size.z,1e-6),step=10**Math.floor(Math.log10(extent)),span=step*10;grid=new T.GridHelper(span,20,color("--grid-major"),color("--grid"));grid.position.set(center.x,box.min.y-extent*.02,center.z);grid.renderOrder=-100;grid.material.depthWrite=false;grid.visible=gridVisible;scene.add(grid);}
function fit(target=root){target.updateWorldMatrix(true,true);const box=new T.Box3().setFromObject(target);if(box.isEmpty())return;const s=box.getBoundingSphere(new T.Sphere()),r=Math.max(s.radius,(sceneSphere?.radius||1)*.002,1e-5),fov=camera.fov*Math.PI/180,half=Math.min(fov/2,Math.atan(Math.tan(fov/2)*camera.aspect)),distance=r/Math.sin(half)*1.2,dir=camera.position.clone().sub(controls.target).normalize();if(!dir.lengthSq())dir.set(1,.8,1).normalize();camera.position.copy(s.center).addScaledVector(dir,distance);controls.target.copy(s.center);controls.update();if(target===root)updateBounds();updateClip();}
function updateBounds(){const box=new T.Box3().setFromObject(root);if(box.isEmpty()){sceneSphere=null;if(grid){scene.remove(grid);dispose(grid);grid=null;}return;}sceneSphere=box.getBoundingSphere(new T.Sphere());rebuildGrid(box);}
function updateClip(){if(!sceneSphere)return;const r=Math.max(sceneSphere.radius,1e-8),d=sceneSphere.center.clone().sub(camera.position).dot(camera.getWorldDirection(new T.Vector3())),near=Math.max(r*.0005,d-r*1.5,1e-10),far=Math.max(near*2,d+r*8);if(camera.near!==near||camera.far!==far){camera.near=near;camera.far=far;camera.updateProjectionMatrix();}}
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(viewport);installResizers(document.querySelector("main"));resize();updateTheme();
renderer.setAnimationLoop(()=>{controls.update();updateClip();renderer.render(scene,camera);updateDemoLabels();});
function el(tag,cls,txt){const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x;}
let history=[],historyIndex=-1,selectedSet=new Set();
function entityOf(o){for(let p=o;p&&p!==root;p=p.parent)if(p.userData.entityId)return {doc:fileOf(p),id:p.userData.entityId,node:p};return null;}
function select(o,add=false,record=true){selected=o;const e=entityOf(o);if(!add)selectedSet.clear();if(e){if(add&&selectedSet.has(e.node)){selectedSet.delete(e.node);selected=[...selectedSet].at(-1)||null;}else selectedSet.add(e.node);if(record){const last=history[historyIndex];if(last?.doc!==e.doc||last?.id!==e.id){history=history.slice(0,historyIndex+1);history.push({doc:e.doc,id:e.id});historyIndex=history.length-1;}}}refreshMaterials();renderTree();inspect();refreshControls();}
function navigate(delta){let i=historyIndex+delta;while(i>=0&&i<history.length){const e=history[i];if(documents.includes(e.doc)&&e.doc.entities?.nodes.has(e.id)){historyIndex=i;select(e.doc.entities.nodes.get(e.id),false,false);return;}i+=delta;}}
function refreshModel(doc){const model=buildEntityModel(doc);doc.entities=model;let metadata=doc.group.children.find(o=>o.userData.entityMetadata);if(!metadata){metadata=new T.Group();metadata.name="Related entities";metadata.userData={entityMetadata:true,kind:"Group"};doc.group.add(metadata);}metadata.clear();for(const [id,p] of Object.entries(model.entities)){if(model.nodes.has(id))continue;const n=new T.Group();n.name=p.name||id;n.userData={entityId:id,kind:p.kind,metadataOnly:true};metadata.add(n);model.nodes.set(id,n);}if(!metadata.children.length)doc.group.remove(metadata);}
function refreshControls(){if(!$("mapping-panel").hidden&&!mappingPanel.dialog.open)mappingPanel.sync();refreshToolbars();}

function visible(o){for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;}
function renderTree(){if(documents.some(d=>d.queryFilter)||$("entity-group")&&$("entity-group").value!=="scene"){renderEntityTree();return;}const q=$("search").value.trim().toLowerCase(),frag=document.createDocumentFragment();
 const matches=o=>!q||name(o).toLowerCase().includes(q)||kind(o).toLowerCase().includes(q)||(!o.userData.brepBody&&nodeChildren(o).some(matches));
 function add(o,depth){if(!matches(o))return;const children=o.userData.brepBody||o.userData.record||o.userData.ifcId!==undefined&&o.children.every(c=>c.userData.ifcBody)?[]:nodeChildren(o),row=el("div","tree-row"+(o===selected||selectedSet.has(o)?" selected":""));row.style.paddingLeft=(5+depth*13)+"px";row.setAttribute("role","treeitem");row.setAttribute("aria-selected",String(o===selected));if(children.length)row.setAttribute("aria-expanded",String(!collapsed.has(o)||!!q));
 const arrow=el("button","arrow",children.length?(collapsed.has(o)&&!q?"▸":"▾"):"·");arrow.disabled=!children.length;arrow.title="Expand / collapse";arrow.onclick=()=>{if(collapsed.has(o))collapsed.delete(o);else collapsed.add(o);renderTree();};
 const label=el("button","name",(o.userData.brepBody?"◇ ":o.isMesh?"△ ":"□ ")+name(o));label.title=name(o);label.onclick=e=>select(o,e.ctrlKey||e.metaKey);label.ondblclick=()=>fit(o);
 const type=el("span","type",kind(o));const eye=el("button","visibility",o.visible?"◉":"○");eye.title=o.visible?"Hide":"Show";eye.setAttribute("aria-label",eye.title+" "+name(o));eye.onclick=()=>{o.visible=!o.visible;renderTree();inspect();};
 row.append(arrow,label,type,eye);frag.append(row);if(!collapsed.has(o)||q)children.forEach(c=>add(c,depth+1));}
 root.children.forEach(o=>add(o,0));tree.replaceChildren(frag);}
function renderEntityTree(){const q=$("search").value.toLowerCase(),group=$("entity-group").value,frag=document.createDocumentFragment();for(const doc of documents){if(!doc.entities)continue;const header=el("div","entity-group-heading",doc.name);header.onclick=()=>select(doc.group);frag.append(header);const buckets=new Map();for(const [id,p] of Object.entries(doc.entities.entities)){if(id==="document"||doc.queryFilter&&!doc.queryFilter.has(id))continue;const grouping=doc.queryFilter&&doc.queryPlan?.operations?.find(o=>o.op==="group")?.key||group,v=p[grouping],key=grouping==="all"||grouping==="scene"?"All":isLink(v)?doc.entities.entities[v.$ref]?.name||v.$ref:String(v??"Unassigned");if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push([id,p]);}for(const [groupName,entries] of buckets){const matches=entries.filter(([id,p])=>!q||String(p.name).toLowerCase().includes(q)||String(p.kind).includes(q)||groupName.toLowerCase().includes(q));if(!matches.length)continue;frag.append(el("div","entity-group-heading",groupName+" ("+matches.length+")"));for(const [id,p] of matches){const n=doc.entities.nodes.get(id),row=el("div","tree-row"+(selected===n||selectedSet.has(n)?" selected":"")),label=el("button","name",p.name||id);label.title=p.name||id;label.onclick=e=>select(n,e.ctrlKey||e.metaKey);label.ondblclick=()=>fit(n);row.style.paddingLeft="13px";row.append(label,el("span","type",p.kind));if(!n.userData.metadataOnly){const eye=el("button","visibility",n.visible?"◉":"○");eye.onclick=()=>{n.visible=!n.visible;renderTree();};row.append(eye);}frag.append(row);}}}tree.replaceChildren(frag);}
function inspect(){details.replaceChildren();const e=entityOf(selected);if(!e?.doc?.entities){details.append(el("p",null,"Select an entity to inspect it."));return;}const m=e.doc.entities,bag=m.entities[e.id];if(!bag)return;const chosen=[...selectedSet].map(entityOf).filter(x=>x?.doc===e.doc);const props=chosen.length>1?commonProperties(m,chosen.map(x=>x.id)):bag;details.append(el("h3",null,chosen.length>1?chosen.length+" entities":bag.name||e.id));const dl=el("dl"),q=($("property-search")?.value||"").toLowerCase();
function value(v){if(isLink(v)){const b=el("button","entity-link",m.entities[v.$ref]?.name||v.$ref);b.disabled=!m.nodes.has(v.$ref);b.onclick=()=>select(m.nodes.get(v.$ref));return b;}if(isGeometry(v))return el("span",null,"Geometry payload");if(v&&typeof v==="object"){if(v.$mixed)return el("span",null,"Mixed");const d=el("details"),s=el("summary",null,Array.isArray(v)?v.length+" items":Object.keys(v).length+" fields");d.append(s);for(const [k,x] of Object.entries(v)){const row=el("div");row.append(document.createTextNode(k+": "),value(x));d.append(row);}return d;}return el("span",null,String(v??"—"));}
function add(k,v,parent=dl,full=k){if(q&&!full.toLowerCase().includes(q)&&!(typeof v==="string"&&v.toLowerCase().includes(q)))return;const dd=el("dd");dd.append(value(v));const dt=el("dt",null,k);dt.title=full;parent.append(dt,dd);}
function appendGroups(props,container){const filtered=Object.fromEntries(Object.entries(props).filter(([k,v])=>!q||k.toLowerCase().includes(q)||typeof v==="string"&&v.toLowerCase().includes(q)));function walk(g,parent){const list=el("dl");for(const x of g.values)add(x.name,x.value,list,x.key);if(list.children.length)parent.append(list);for(const [name,sub] of g.children){const d=el("details","property-group");d.open=true;d.append(el("summary",null,name));walk(sub,d);parent.append(d);}}walk(propertyGroups(filtered),container);}
appendGroups(props,details);if(chosen.length<=1){const inheritedProps=inherited(m,e.id);if(Object.keys(inheritedProps).length){const section=el("details"),list=el("dl");section.append(el("summary",null,"Inherited properties"));appendGroups(inheritedProps,section);details.append(section);}const reverse=m.reverse.get(e.id)||[];if(reverse.length){const section=el("details");section.append(el("summary",null,"Referenced by ("+reverse.length+")"));for(const r of reverse){const line=el("div");line.append(value({$ref:r.entity}),document.createTextNode(" · "+r.property));section.append(line);}details.append(section);}}}
$("property-search").oninput=inspect;$("entity-group").onchange=renderTree;
function summarize(){let count=0,triangles=0;root.traverse(o=>{if(o.isMesh){count++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position?.count||0)/3;}});$("stats").textContent=documents.length+" files · "+count+" meshes · "+fmt(triangles)+" triangles · "+quality;}
function finish(message,frame=false){busy=false;selectedSet=new Set([...selectedSet].filter(o=>fileOf(o)));updateEmpty();refreshMaterials();renderTree();inspect();summarize();updateBounds();if(frame)fit();status(message);refreshControls();}
function addBody(target,body){const g=new T.Group();g.name=body.name;g.userData={brepBody:true,kind:body.kind,faces:body.faces,edges:body.edges,volume:body.volume,tolerance:body.tolerance};const geo=new T.BufferGeometry();geo.setAttribute("position",new T.BufferAttribute(body.corners,3));if(body.normals)geo.setAttribute("normal",new T.BufferAttribute(body.normals,3));else geo.computeVertexNormals();const mesh=new T.Mesh(geo,material());if(body.color?.length>=3){mesh.material.color.setRGB(body.color[0],body.color[1],body.color[2],T.SRGBColorSpace);if(body.color.length>3&&body.color[3]<1){mesh.material.opacity=body.color[3];mesh.material.transparent=true;}}captureMaterials(mesh,body.color?"BRep body color":"Viewer default");g.add(mesh);
 const edgeGeo=new T.BufferGeometry();edgeGeo.setAttribute("position",new T.BufferAttribute(body.lines,3));const edge=new T.LineSegments(edgeGeo,new T.LineBasicMaterial({color:color("--grid-major")}));edge.userData.previewEdge=true;edge.visible=wire;g.add(edge);target.add(g);}
function buildBrep(doc,demo=false){
 return new Promise((resolve,reject)=>{
  const target=new T.Group();target.rotation.x=-Math.PI/2;
  let timer,done=false;
  function close(error){if(done)return;done=true;clearTimeout(timer);worker?.terminate();worker=null;if(error){dispose(target);reject(error);}else resolve(target);}
  function arm(ms){clearTimeout(timer);timer=setTimeout(()=>close(new Error("BRep worker timed out")),ms);}
  try{worker=new Worker(new URL("./brep.worker.js",import.meta.url),{type:"module"});arm(45000);}
  catch(e){close(e);return;}
  worker.onmessage=({data:m})=>{try{
   if(m.type==="ready"){arm(180000);status("Reconstructing "+doc.name+"…");worker.postMessage({demo,text:doc.text,quality});}
   else if(m.type==="source"){const bytes=new TextEncoder().encode(m.text).buffer;Object.assign(doc,detect(bytes),{bytes});}
   else if(m.type==="body"){arm(180000);addBody(target,m.body);status(doc.name+" · tessellating "+m.done+" / "+m.total);}
   else if(m.type==="done"){doc.quality=quality;close();}
   else if(m.type==="error")close(new Error(m.message));
  }catch(e){close(e);}};
  worker.onerror=e=>close(new Error(e.message||"BRep worker failed"));
  worker.onmessageerror=()=>close(new Error("Invalid worker response"));
 });
}
function buildMesh(doc){
 const manager=new T.LoadingManager();manager.setURLModifier(url=>/^(blob:|data:)/.test(url)?url:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=");
 const model=new USDLoader(manager).parse(doc.bytes);let count=0;
 model.traverse(o=>{if(!renderable(o))return;count++;if(!o.material)o.material=o.isMesh?material():o.isPoints?new T.PointsMaterial({color:color("--mesh"),size:.01}):new T.LineBasicMaterial({color:color("--mesh")});captureMaterials(o,"USD loader");});
 if(!count){dispose(model);throw new Error("No supported render geometry. Binary or packaged BRep-only stages require conversion to USDA.");}model.name=model.name||"Stage";return model;
}
function childPath(o,ancestor){const path=[];for(let p=o;p&&p!==ancestor;p=p.parent){if(!p.parent)return null;path.unshift(p.parent.children.indexOf(p));}return path;}
function atPath(o,path){return path?.reduce((p,i)=>p?.children[i],o)||null;}
async function replacePreview(doc,mode,demo=false){
 const model=mode==="brep"?await buildBrep(doc,demo):buildMesh(doc);
 const old=doc.group.children[0];const path=old&&fileOf(selected)===doc&&selected!==doc.group?childPath(selected,old):null;
 if(old){old.traverse(o=>{const n=doc.mode===mode?atPath(model,childPath(o,old)):null;if(n&&!o.userData.previewEdge)n.visible=o.visible;if(collapsed.delete(o)&&n)collapsed.add(n);});doc.group.remove(old);dispose(old);}
 // Every file has a stable explorer root, with an internal axis/scale group.
 // SMLib uses millimetres; Three USDLoader outputs metres.
 if(mode==="brep")model.scale.setScalar(.001);
 doc.group.add(model);doc.previousMode=doc.mode;doc.mode=mode;
 if(path)selected=old&&doc.previousMode===mode?(atPath(model,path)||doc.group):doc.group;if(doc.entities)refreshModel(doc);
}
function rhinoTask(task,payload={}){return new Promise((resolve,reject)=>{const w=new Worker(new URL("./rhino.worker.js",import.meta.url),{type:"module"});let done=false;const end=(err,result)=>{if(done)return;done=true;clearTimeout(timer);w.terminate();err?reject(err):resolve(result);};const timer=setTimeout(()=>end(Error("Rhino processing timed out")),180000);w.onerror=e=>end(Error(e.message||"Rhino worker failed"));w.onmessageerror=()=>end(Error("Rhino worker returned unreadable data"));w.onmessage=({data})=>{if(data.stage)status(data.stage);else if(data.error)end(Error(data.error));else if(Object.hasOwn(data,"result"))end(null,data.result);};try{const bytes=payload.bytes?new Uint8Array(payload.bytes instanceof ArrayBuffer?payload.bytes:payload.bytes.buffer,payload.bytes.byteOffset||0,payload.bytes.byteLength).slice().buffer:null;w.postMessage({...payload,task,bytes},bytes?[bytes]:[]);}catch(e){end(e);}});}
async function openFiles(files,demo=false,mappingPreset=null){
 if(busy||(!files.length&&!demo))return;
 busy=true;updateEmpty();const errors=[];let added=0;
 for(const file of demo?[{name:"BRep demo.usda"}]:files){
  const doc={id:++nextDocumentId,name:file.name,group:new T.Group()};
  doc.group.name=doc.name;doc.group.userData={document:doc,kind:"File"};
  try{status("Reading "+doc.name+"…");
   if(!demo&&/\.ifc$/i.test(file.name)){doc.bytes=await file.arrayBuffer();doc.ifc=await readIFC(await initIFC(),new Uint8Array(doc.bytes),{capture:captureMaterials});doc.mode="ifc";doc.format="IFC";doc.group.add(doc.ifc.model);}
   else if(!demo&&/\.3dm$/i.test(file.name)){doc.bytes=await file.arrayBuffer();const parsed=await rhinoTask("read",{bytes:doc.bytes});doc.rhino=parsed.rhino;doc.normalizedBytes=parsed.normalizedBytes;doc.mode="rhino";doc.format="3DM";doc.mapping=mappingPreset?mergeDiscovered(mappingPreset,doc.rhino.records):autoMapping(doc.rhino.records);doc.group.add(buildRhino(doc));}
   else if(!demo&&/\.(ma|mb)$/i.test(file.name)){doc.file=file;doc.settings={axis:"auto",smooth:"maya",layers:"material",groups:true,visibleOnly:false};doc.parsed=await parseMaya(doc);doc.mode="maya";doc.format="Maya";doc.group.add(buildMaya(doc));}
   else {if(!demo){const bytes=await file.arrayBuffer();Object.assign(doc,detect(bytes),{bytes});}await replacePreview(doc,demo||doc.brep?"brep":"mesh",demo);}
   documents.push(doc);root.add(doc.group);refreshModel(doc);addDemoLabels(doc);added++;if(doc.mode==="ifc"&&!doc.ifc.rendered)errors.push(doc.name+": IFC metadata loaded; this geometry could not be tessellated by the viewer");if(doc.mode==="rhino"&&doc.rhino.warnings.length)errors.push(doc.name+": "+doc.rhino.warnings.length+" object(s) without complete mesh data (see Inspector)");if(doc.mode==="maya"&&doc.baked.warnings.length)errors.push(doc.name+": "+doc.baked.warnings.length+" notice(s) (see Inspector)");renderTree();summarize();
  }catch(e){dispose(doc.group);errors.push(doc.name+": "+e.message);console.error(e);}
 }
 finish(errors.length?added+" loaded; "+errors.join(" · "):added+" file(s) loaded",added>0);if(added&&documents.length===1)select(documents[0].group);
 if(errors.length)status(errors.join(" · "));
}
async function setQuality(next){if(busy||quality===next)return;quality=next;busy=true;const errors=[];for(const doc of documents.filter(d=>d.mode==="brep")){try{await replacePreview(doc,"brep");}catch(e){errors.push(doc.name+": "+e.message);}}
 finish(errors.length?errors.join(" · "):"Tessellation: "+quality+" · BRep previews updated");}
async function changeMode(mode){const doc=fileOf(selected)||(documents.length===1?documents[0]:null);if(!doc||busy||!["brep","mesh"].includes(doc.mode))return;busy=true;try{await replacePreview(doc,mode);finish(mode==="brep"?"Exact BRep preview":"Authored USD mesh preview");}catch(e){finish("Preview failed: "+e.message);}}
function closeDocument(){const doc=fileOf(selected);if(!doc||busy)return;removeDemoLabels(doc);root.remove(doc.group);dispose(doc.group);if(doc.ifc)doc.ifc.api.CloseModel(doc.ifc.id);documents.splice(documents.indexOf(doc),1);doc.group.traverse(o=>collapsed.delete(o));selected=null;finish("Closed "+doc.name);}
function clearScene(){if(busy)return;for(const doc of documents){removeDemoLabels(doc);root.remove(doc.group);dispose(doc.group);if(doc.ifc)doc.ifc.api.CloseModel(doc.ifc.id);}documents.length=0;collapsed.clear();selected=null;selectedSet.clear();history=[];historyIndex=-1;finish("Ready");}
function setDisplayMode(mode){displayMode=mode;refreshMaterials();inspect();refreshToolbars();status("View mode: "+DISPLAY_MODES[mode]);}
function toggleWire(){wire=!wire;refreshMaterials();refreshToolbars();status(wire?"Wire / CAD edges on":"Wire / CAD edges off");}
function toggleGrid(){gridVisible=!gridVisible;if(grid)grid.visible=gridVisible;refreshToolbars();status(gridVisible?"Grid visible":"Grid hidden");}
function demo(){openFiles([],true);}
$("file").onchange=e=>{const files=Array.from(e.target.files);e.target.value="";openFiles(files);};$("search").oninput=renderTree;
let down;renderer.domElement.addEventListener("pointerdown",e=>{down=[e.clientX,e.clientY];});renderer.domElement.addEventListener("pointerup",e=>{if(!down||e.button!==0||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;const b=renderer.domElement.getBoundingClientRect(),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1),camera);const worldPerPixel=2*Math.max(camera.position.distanceTo(controls.target),1e-6)*Math.tan(camera.fov*Math.PI/360)/Math.max(1,b.height);ray.params.Line.threshold=worldPerPixel*6;ray.params.Points.threshold=worldPerPixel*8;const candidates=[];root.traverse(o=>{if(renderable(o)&&visible(o)&&!o.userData.previewEdge)candidates.push(o);});const hit=ray.intersectObjects(candidates,false)[0]?.object;select(hit?.parent?.userData.brepBody||hit?.parent?.userData.record||hit?.userData.ifcBody?hit.parent:hit||null,e.ctrlKey||e.metaKey);});
window.addEventListener("dragover",e=>{if(e.dataTransfer.types.includes("Files")){e.preventDefault();document.body.classList.add("dragging");}});window.addEventListener("dragleave",e=>{if(!e.relatedTarget)document.body.classList.remove("dragging");});window.addEventListener("drop",e=>{e.preventDefault();document.body.classList.remove("dragging");openFiles(Array.from(e.dataTransfer.files));});
const activeDoc=()=>fileOf(selected)||(documents.length===1?documents[0]:null);
let demoLabelsVisible=true;
function addDemoLabels(doc){if(doc.mode!=="rhino")return;doc.labels=[];doc.group.updateWorldMatrix(true,true);doc.group.traverse(o=>{const r=o.userData.record,label=r?.userText?.demo_label;if(!label)return;const box=new T.Box3().setFromObject(o);if(box.isEmpty())return;const p=box.getCenter(new T.Vector3());p.y=0;p.z=box.max.z+.38;const node=el("div","demo-ground-label",label);viewport.append(node);doc.labels.push({node,p,object:o});});}
function updateDemoLabels(){for(const doc of documents)for(const label of doc.labels||[]){const v=label.p.clone().project(camera),show=demoLabelsVisible&&visible(label.object)&&v.z>=-1&&v.z<=1&&Math.abs(v.x)<=1.1&&Math.abs(v.y)<=1.1;label.node.hidden=!show;if(show){label.node.style.left=((v.x+1)*50)+"%";label.node.style.top=((1-v.y)*50)+"%";}}}
function removeDemoLabels(doc){for(const l of doc.labels||[])l.node.remove();doc.labels=[];}
function exportSchedule(){const doc=activeDoc();if(doc?.mode!=="rhino"||busy)return;try{save(doc.name.replace(/\.[^.]+$/,"")+".schedule.csv",makeSchedule(doc.rhino.records,doc.mapping),"text/csv;charset=utf-8");status("Exported mapped object schedule (CSV)");}catch(e){status("Schedule export blocked: "+e.message);}}

function save(name,data,type="application/octet-stream"){const u=URL.createObjectURL(new Blob([data],{type}));const a=el("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);}
function meshObject(positions,indices,rgb){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();const m=material();if(rgb)m.color.setRGB(rgb.r/255,rgb.g/255,rgb.b/255,T.SRGBColorSpace);return new T.Mesh(g,m);}
function buildRhino(doc){let cut=new Map();try{const mappings=doc.rhino.records.map(compileMapping(doc.mapping));const openings=planOpenings(doc.rhino.records,mappings);for(const [i,o] of openings.hosts)cut.set(doc.rhino.records[i].id,cutWallPreview(o[0].wall,o));}catch(e){console.warn("Opening preview:",e.message);}const model=new T.Group();model.name="Objects";model.rotation.x=-Math.PI/2;const layers=new Map();for(const r of doc.rhino.records){let l=layers.get(r.layer);if(!l){l=new T.Group();l.name=r.layer||"Default";l.userData.kind="Layer";model.add(l);layers.set(r.layer,l);}const group=new T.Group();group.name=r.name||r.id;group.userData={record:r,kind:r.geometry};l.add(group);const cutMesh=cut.get(r.id);if(r.previewIndices?.length||r.indices.length||cutMesh){const m=meshObject(cutMesh?.positions||r.previewPositions||r.positions,cutMesh?.indices||r.previewIndices||r.indices,r.color);if(cutMesh)group.userData.openingPreview=true;captureMaterials(m,"Rhino object color");m.name="Surface";group.add(m);}if(cutMesh){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(cutMesh.positions,3));g.setIndex(cutMesh.indices);const edges=new T.EdgesGeometry(g,20);g.dispose();const line=new T.LineSegments(edges,new T.LineBasicMaterial({color:color("--grid-major")}));line.userData.previewEdge=true;line.visible=wire;group.add(line);}else if(r.lines.length){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(r.lines,3));const x=new T.LineSegments(g,new T.LineBasicMaterial({color:color("--mesh")}));x.name="Edges / curve";if(r.indices.length||r.previewIndices?.length){x.userData.previewEdge=true;x.visible=wire;}captureMaterials(x,"Rhino curve");group.add(x);}if(r.points.length){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(r.points,3));const p=new T.Points(g,new T.PointsMaterial({color:color("--mesh"),size:5,sizeAttenuation:false}));p.name="Point";captureMaterials(p,"Rhino point");group.add(p);}}return model;}
function parseMaya(doc){return new Promise((resolve,reject)=>{const w=new Worker(new URL("./maya/import.worker.js",import.meta.url),{type:"module"});const end=(err,value)=>{clearTimeout(timer);w.terminate();err?reject(err):resolve(value);};const timer=setTimeout(()=>end(Error("Maya import timed out")),180000);w.onerror=e=>end(Error(e.message||"Maya worker failed"));w.onmessage=({data})=>{if(data.stage)status(doc.name+" · "+data.stage);else if(data.error)end(Error(data.error));else if(data.parsed)end(null,data.parsed);};w.postMessage({file:doc.file,axis:doc.settings.axis});});}
const mayaUnits={mm:.001,millimeter:.001,millimeters:.001,cm:.01,centimeter:.01,centimeters:.01,m:1,meter:1,meters:1,km:1000,in:.0254,inch:.0254,ft:.3048,foot:.3048,yd:.9144};
function buildMaya(doc){doc.baked=applyLayerMode(prepareMeshes(doc.parsed,doc.settings.smooth),doc.settings.layers);const model=new T.Group();model.name="Layers";model.rotation.x=-Math.PI/2;const factor=mayaUnits[doc.baked.unit];if(!factor)throw Error("Unsupported Maya units: "+doc.baked.unit);model.scale.setScalar(factor);const layers=new Map();for(const item of layerCatalog(doc.baked.objects,doc.baked.displayLayers)){const group=new T.Group();group.name=item.name;group.userData.kind="Layer";group.visible=item.visible;model.add(group);layers.set(item.id,group);}doc.baked.objects.forEach((o,i)=>{const indices=[];for(const f of o.faces)for(let j=1;j<f.length-1;j++)indices.push(f[0],f[j],f[j+1]);const m=meshObject(o.vertices.flat(),indices,o.materialColor||o.layerColor||layerColor(objectLayerKey(o)));m.name=o.name;m.userData.mayaIndex=i;m.material.metalness=o.materialProperties?.metallic??0;m.material.roughness=o.materialProperties?.roughness??.82;m.material.opacity=o.materialProperties?.opacity??1;m.material.transparent=m.material.opacity<1;m.material.name=o.materialName||"";captureMaterials(m,"Maya shader");layers.get(objectLayerKey(o)).add(m);});return model;}
async function rebuildMaya(doc,reparse){if(busy)return;busy=true;try{if(reparse)doc.parsed=await parseMaya(doc);const model=buildMaya(doc),old=doc.group.children[0];if(old){doc.group.remove(old);dispose(old);old.traverse(o=>collapsed.delete(o));}doc.group.add(model);selected=doc.group;refreshModel(doc);finish("Maya preview updated",true);}catch(e){finish("Maya preview failed: "+e.message);}}
function appendMayaSettings(doc,details){details.append(el("hr"),el("h3",null,"Maya conversion"));const options=[["Subdivision","smooth",[["maya","As Maya"],["0","Original"],["1","Low"],["2","Medium"],["3","High"]]],["Source up axis","axis",[["auto","Auto"],["y","Y"],["z","Z"]]],["Rhino layers","layers",[["material","Materials"],["display","Maya display layers"]]]];for(const [title,key,items] of options){const label=el("label","conversion-setting",title),s=el("select");s.setAttribute("aria-label",title);for(const [v,t] of items){const op=el("option",null,t);op.value=v;s.append(op);}s.value=doc.settings[key];s.disabled=busy;s.onchange=()=>{doc.settings[key]=s.value;rebuildMaya(doc,key==="axis");};label.append(s);details.append(label);}for(const [title,key] of [["Preserve Maya groups","groups"],["Only export visible","visibleOnly"]]){const label=el("label","conversion-setting",title),input=el("input");input.type="checkbox";input.checked=doc.settings[key];input.onchange=()=>doc.settings[key]=input.checked;label.append(input);details.append(label);}if(doc.baked.warnings.length){const d=el("details"),s=el("summary",null,doc.baked.warnings.length+" notices");d.append(s);for(const warning of doc.baked.warnings)d.append(el("p",null,warning));details.append(d);}}
async function exportMaya(){const doc=activeDoc();if(busy||doc?.mode!=="maya")return;const ids=new Set();doc.group.traverse(o=>{if(o.userData.mayaIndex!==undefined&&visible(o))ids.add(o.userData.mayaIndex);});const objects=doc.settings.visibleOnly?doc.baked.objects.filter((_,i)=>ids.has(i)):doc.baked.objects;if(!objects.length){status("No Maya meshes to export");return;}busy=true;let cancel=el("button",null,"Cancel export"),c=new AbortController();cancel.onclick=()=>c.abort();document.querySelector("header").append(cancel);try{const result=await exportMesh3dm({...doc.baked,objects,exportGroups:doc.settings.groups},{signal:c.signal,onProgress:(n,total)=>status("Writing Maya mesh "+n+" / "+total)});save(doc.name.replace(/\.[^.]+$/,"")+".3dm",result.bytes);finish("Exported "+result.exported+" meshes · "+result.skipped.length+" skipped");if(result.skipped.length)doc.baked.warnings.push(...result.skipped);}catch(e){finish(e.message);}finally{cancel.remove();}}
async function exportIFC(mode="native",representationTest=false,configuration=null,validateOnly=false){const doc=activeDoc();if(busy||doc?.mode!=="rhino")return;busy=true;refreshToolbars();try{const result=await rhinoTask("ifc",{bytes:doc.normalizedBytes||doc.bytes,records:doc.rhino.records,name:doc.name,mode,mapping:doc.mapping,representationTest,configuration});if(!validateOnly)save(doc.name.replace(/\.[^.]+$/,"")+(representationTest?"-revit-test":mode==="mesh"?"-mesh":"")+".ifc",result.text,"application/step");status((validateOnly?"Validation passed · ":"")+"IFC 4.3 · "+result.count+" objects · "+(mode==="mesh"?result.triangles+" triangles":result.swept+" swept walls · "+result.primitives+" analytic solids · "+result.breps+" planar B-reps · "+result.advanced+" NURBS bodies · "+result.curves+" curve objects · "+result.points+" point objects · "+result.polygons+" mesh polygons"+(result.splitQuads?" · "+result.splitQuads+" non-planar quads split":"")));}catch(e){status("IFC export blocked: "+e.message);}finally{busy=false;inspect();refreshToolbars();}}
async function exportRecords(){const doc=activeDoc();if(doc?.mode!=="rhino"||busy)return;busy=true;try{const data=await rhinoTask("archive",{bytes:doc.bytes});save(doc.name.replace(/\.[^.]+$/,"")+".objects.json",JSON.stringify(data,null,2),"application/json");status("Rhino object archives exported");}catch(e){status(e.message);}finally{busy=false;}}
const bimGuide=installBimGuide();
const mappingPanel=installMappingPanel({getDoc:activeDoc,onChange:()=>{},save,openReference:()=>bimGuide.showModal(),onExport:exportConfigured,onValidate:(doc,c)=>{if(doc.mode==="rhino"&&c.format==="ifc")exportIFC("native",false,c,true);},renderMaya:appendMayaSettings});
async function exportConfigured(doc,c){if(busy||doc!==activeDoc())return;if(doc.mode==="rhino"&&c.format==="3dm"){save(doc.name,doc.bytes);status("Exported original 3DM bytes");return;}if(doc.mode==="maya")return exportMaya();return exportIFC("native",false,c);}
const resizeConversion=$("resize-conversion");let startResize=null;resizeConversion.onpointerdown=e=>{startResize={y:e.clientY,h:$("mapping-panel").offsetHeight};resizeConversion.setPointerCapture(e.pointerId);};resizeConversion.onpointermove=e=>{if(startResize)$("mapping-panel").style.setProperty("--conversion-height",Math.max(145,Math.min(innerHeight*.72,startResize.h+startResize.y-e.clientY))+"px");};resizeConversion.onpointerup=resizeConversion.onpointercancel=()=>startResize=null;
async function loadIFCDemo(download=false){if(busy)return;busy=true;try{status("Generating Rhino geometry and BIM test model…");const b=await rhinoTask("demo");if(download){save("cad-ifc-demo.3dm",b);save("cad-ifc-demo.mapping.json",JSON.stringify(demoMapping(),null,2),"application/json");status("Demo 3DM and mapping preset exported");}else{busy=false;await openFiles([new File([b],"cad-ifc-demo.3dm")],false,demoMapping());const d=documents.findLast(d=>d.name==="cad-ifc-demo.3dm"&&d.mode==="rhino");if(d){d.mapping=mergeDiscovered(demoMapping(),d.rhino.records);select(d.group);status("Demo loaded · mapping preset applied");mappingPanel.open();}}}catch(e){status("Demo failed: "+e.message);}finally{busy=false;inspect();}}
const canConvert=()=>!busy&&["rhino","maya"].includes(activeDoc()?.mode),canMap=()=>!busy&&activeDoc()?.mode==="rhino",C=(id,title,label,icon,category,run,enabled=()=>true,key="",checked)=>({id,title,label,icon,category,run,enabled,key,checked});
function resetQuery(doc){if(!doc)return;delete doc.queryFilter;if(doc.queryVisibility){for(const [node,visible] of doc.queryVisibility)node.visible=visible;delete doc.queryVisibility;}refreshMaterials();renderTree();inspect();refreshToolbars();}
const queryPanel=installQueryPanel({getDocs:()=>documents,getDoc:()=>activeDoc(),save,onFilter:(doc,ids)=>{doc.queryFilter=new Set(ids);if($("entity-group").value==="scene")$("entity-group").value="all";renderTree();refreshToolbars();},onSelect:(doc,ids)=>{const nodes=ids.map(id=>doc.entities.nodes.get(id)).filter(Boolean);select(nodes[0]||null);for(const n of nodes)selectedSet.add(n);refreshMaterials();renderTree();inspect();},onIsolate:(doc,ids)=>{if(doc.queryVisibility)for(const [node,visible] of doc.queryVisibility)node.visible=visible;const keep=new Set();for(const id of ids){const n=doc.entities.nodes.get(id);if(!n||n.userData.metadataOnly)continue;n.traverse(x=>keep.add(x));for(let p=n;p&&p!==root;p=p.parent)keep.add(p);}doc.queryVisibility=new Map();doc.group.traverse(n=>{if(n===doc.group||n.userData.metadataOnly||n.userData.entityMetadata)return;doc.queryVisibility.set(n,n.visible);n.visible=keep.has(n);});refreshMaterials();renderTree();inspect();refreshToolbars();},onReset:resetQuery});
const commands=[
 C("query","Entity query","Query","search","general",queryPanel.open,()=>!busy&&documents.length>0),
 C("reset-query","Reset query filters and isolation","Reset query","close","general",()=>documents.forEach(resetQuery),()=>documents.some(d=>d.queryFilter||d.queryVisibility)),
 C("open","Open CAD files","Open","folder","general",()=>$("file").click(),()=>!busy,"Ctrl+O"),
 C("close","Close selected file","Close","close","general",closeDocument,()=>!busy&&!!fileOf(selected),"Delete"),
 C("demo","Load Rhino IFC geometry & BIM demo","BIM demo","boxes","general",()=>loadIFCDemo(false),()=>!busy),
 C("demo-download","Download Rhino IFC demo and mapping preset","Demo files","download","general",()=>loadIFCDemo(true),()=>!busy),
 C("mesh-demo","Load Rhino test geometry","Mesh demo","cube","general",async()=>{try{const b=await rhinoTask("mesh-demo");await openFiles([new File([b],"mesh-box.3dm")]);}catch(e){status(e.message);}},()=>!busy),
 C("brep-demo","Load mesh-free BRep demo","B-rep demo","cube","general",demo,()=>!busy),
 C("clear","Clear scene","Clear","trash","general",clearScene,()=>!busy&&documents.length>0),
 C("panel","Convert / Export","Convert","panel","general",mappingPanel.commands.toggle,()=>true),
 C("palette","Commands","Commands","search","general",()=>showCommands(),()=>true,"Ctrl+K"),
 C("frame","Frame","Frame","scan","viewport",()=>{const nodes=[...selectedSet];if(nodes.length<=1)fit(selected||root);else{const bounds=new T.Box3();for(const n of nodes)bounds.union(new T.Box3().setFromObject(n));if(!bounds.isEmpty()){const s=bounds.getBoundingSphere(new T.Sphere()),r=Math.max(s.radius,.00001),half=Math.min(camera.fov*Math.PI/360,Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)),dir=camera.position.clone().sub(controls.target).normalize();if(!dir.lengthSq())dir.set(1,1,1).normalize();camera.position.copy(s.center).addScaledVector(dir,r/Math.sin(half)*1.2);controls.target.copy(s.center);controls.update();updateClip();}}},()=>true,"F"),
 C("wire","Toggle wire / CAD edges","Edges","wire","viewport",toggleWire,()=>true,"W",()=>wire),
 C("grid","Toggle grid","Grid","grid","viewport",toggleGrid,()=>true,"G",()=>gridVisible),
 C("labels","Toggle demo labels","Labels","tag","viewport",()=>{demoLabelsVisible=!demoLabelsVisible;updateDemoLabels();refreshToolbars();},()=>true,"",()=>demoLabelsVisible),
 ...Object.entries(DISPLAY_MODES).map(([mode,label],i)=>C("view-"+mode,"View: "+label,({"clay":"Clay","white":"Clay","material":"Material","random":"Random"}[mode]||label),"cube","viewport",()=>setDisplayMode(mode),()=>true,String(i+4),()=>displayMode===mode)),
 ...Object.keys(QUALITY).map((q,i)=>C("quality-"+q,"Tessellation: "+q[0].toUpperCase()+q.slice(1),q[0].toUpperCase()+q.slice(1),"settings","viewport",()=>setQuality(q),()=>!busy,String(i+1),()=>quality===q)),
 C("brep","Preview exact BReps","B-reps","cube","viewport",()=>changeMode("brep"),()=>!busy&&activeDoc()?.brep),
 C("usdmesh","Preview authored USD meshes","USD meshes","wire","viewport",()=>changeMode("mesh"),()=>!busy&&["brep","mesh"].includes(activeDoc()?.mode)),
 C("show","Show all objects","Show all","eye","viewport",()=>{root.traverse(o=>{if(!o.userData.previewEdge)o.visible=true;});renderTree();inspect();}),
 C("unselect","Clear selection","Deselect","close","viewport",()=>select(null),()=>true,"Esc"),
 C("back","Back","Back","arrowLeft","inspector",()=>navigate(-1),()=>historyIndex>0),
 C("forward","Forward","Forward","arrowRight","inspector",()=>navigate(1),()=>historyIndex<history.length-1),
 C("mapping","Map parameters","Mapping","table","conversion",mappingPanel.commands.mapping,canMap),
 C("geometry","Geometry settings","Geometry","settings","conversion",mappingPanel.commands.geometry,canConvert),
 C("auto","Auto map","Auto map","check","conversion",mappingPanel.commands.auto,canMap),
 C("constant","Add constant","Constant","plus","conversion",mappingPanel.commands.add,canMap),
 C("bulk","Map selected as custom properties","Map selected","link","conversion",mappingPanel.commands.bulk,canMap),
 C("unmap","Clear selected mappings","Unmap","close","conversion",mappingPanel.commands.clear,canMap),
 C("load","Load configuration","Load config","upload","conversion",mappingPanel.commands.load,canMap),
 C("save","Save configuration","Save config","save","conversion",mappingPanel.commands.save,canMap),
 C("revit","Revit class mapping","Revit mapping","table","conversion",mappingPanel.commands.revit,canMap),
 C("reference","IFC mapping","IFC guide","info","general",()=>bimGuide.showModal()),
 C("validate","Validate mappings","Validate","check","conversion",mappingPanel.commands.validate,canConvert),
 C("export","Export","Export","download","conversion",()=>{mappingPanel.open();mappingPanel.commands.export();},canConvert),
 C("schedule","Export mapped object schedule (CSV)","Schedule","table","conversion",exportSchedule,canMap),
 C("archive","Download Rhino object archives / user text","Archives","file","conversion",exportRecords,canMap)
];
const toolbarIds={general:"general-tools",viewport:"viewport-tools",inspector:"inspector-tools",conversion:"conversion-tools"};
const commandButtons=new Map();for(const c of commands){const b=commandButton(c);commandButtons.set(c.id,b);$(toolbarIds[c.category]).append(b);}
function refreshToolbars(){for(const c of commands){const b=commandButtons.get(c.id);b.disabled=!!c.enabled&&!c.enabled();if(c.checked)b.setAttribute("aria-pressed",String(c.checked()));}}
refreshToolbars();
const palette=$("palette"),commandSearch=$("commandSearch");
let activeIndex=0;
function renderCommands(){const q=commandSearch.value.toLowerCase();activeIndex=0;$("commandList").replaceChildren(...commands.filter(c=>(c.title+" "+c.key).toLowerCase().includes(q)&&(!c.enabled||c.enabled())).map(c=>{const b=el("button","command");b.append(icon(c.icon),el("span",null,(c.checked?.()?"✓ ":"")+c.title),el("kbd",null,c.key));b.onclick=()=>{palette.close();c.run();};return b;}));highlightCommand();}
function highlightCommand(){const buttons=[...$("commandList").querySelectorAll("button")];buttons.forEach((b,i)=>b.classList.toggle("active",i===activeIndex));buttons[activeIndex]?.scrollIntoView({block:"nearest"});}
function showCommands(){commandSearch.value="";renderCommands();if(!palette.open)palette.showModal();commandSearch.focus();}
$("commands").onclick=showCommands;commandSearch.oninput=renderCommands;commandSearch.onkeydown=e=>{const buttons=[...$("commandList").querySelectorAll("button")];if(e.key==="Enter"){e.preventDefault();buttons[activeIndex]?.click();}else if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();activeIndex=Math.max(0,Math.min(buttons.length-1,activeIndex+(e.key==="ArrowDown"?1:-1)));highlightCommand();}};
document.addEventListener("keydown",e=>{
 if(mappingPanel.dialog.open||bimGuide.open||$("revit-map-editor").open||queryPanel.dialog.open)return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if(palette.open)palette.close();else showCommands();return;}
 if(palette.open||bimGuide.open||mappingPanel.dialog.open||(!e.ctrlKey&&!e.metaKey&&e.target.matches?.("input,select,textarea,[contenteditable]")))return;
 const key=e.key.toLowerCase(),combo=(e.ctrlKey||e.metaKey?"ctrl+":e.shiftKey?"shift+":"")+(key==="escape"?"esc":key);
 const command=commands.find(c=>c.key.toLowerCase()===combo&&(!c.enabled||c.enabled()));
 if(command){e.preventDefault();command.run();refreshToolbars();}
});
