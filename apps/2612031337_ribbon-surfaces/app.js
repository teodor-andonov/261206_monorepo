"use strict";
(()=>{
const K=RS,$=id=>document.getElementById(id),cases=K.cases,methods=K.METHODS;
const METRICS=[
 ["reference","Reference","%","RMS closest-point distance to independent dense reference mesh (radial distance for sphere/cylinder), divided by original boundary bounding-box diagonal."],
 ["cut","Cut","%","Symmetric sampled RMS distance between the original surface and independently rebuilt children."],
 ["normal","Seam normal","°","RMS tangent-plane angle between reconstructed children at between-knot seam samples. See coverage in tooltip."],
 ["near","Near seam","°","RMS angle at small offsets either side of seam; includes ordinary curvature as well as kinks."],
 ["repeat","Repeated cut","%","Symmetric distance between original surface and union after cutting the first child again."],
 ["extension","Extend","%","Original vertices to enlarged reconstructed surface. New ribbons are extracted outside the original boundary using its evaluator. Coverage reported separately."],
 ["adjacent","Join normal","°","Change a non-shared ribbon of one child by 18°; compare actual tangent planes along shared seam."],
 ["adjacentPos","Join position","%","RMS positional discrepancy at the shared edge of independently reconstructed adjacent patches."],
 ["join","Seam position","%","RMS positional discrepancy between child evaluators along sampled seam."],
 ["segment","Segment","%","Split every input edge into two ribbons, retaining samples and normals; measure symmetric surface distance."],
 ["boundary","Rim position","%","RMS difference at stored boundary knots, evaluated by the surface itself."],
 ["ribbon","Rim normal","°","RMS difference of evaluated normals from prescribed ribbon normals at stored boundary knots."],
 ["coord","Chart roundtrip","%","Encode sampled surface vertices as (edge,s,t), invert, and measure positional RMS. A shared discrete chart can roundtrip exactly without being an exact intrinsic coordinate system."],
 ["ambiguity","Chart overlaps","%","Percentage of tested vertices with more than one distinct inverse location."],
 ["missingChart","Chart misses","%","Percentage of tested vertices without an exact inverse in the sampled chart."],
 ["walk","Walk error","%","Triangle-interior arrival time compared with analytic great-circle, unwrapped cylinder or planar convex straight-line distance to the transported boundary location. Includes reconstruction and source interpolation error."],
 ["inset","Inset field","%","Triangle-interior distance field vs exact distance to projected boundary segments on flat convex domains. Other domains are not analytically verified."],
 ["valid","Mesh valid","","Finite nondegenerate triangle graph with projected-domain coverage checked. Not a general self-intersection certificate."]
];
const SHORT=["reference","cut","normal","extension","adjacent","segment","coord"];
const REQUIREMENTS=[
 ["R01","Boundary-defined","Implemented","Sparse interpolation points and paired ribbon handles define the input; samples are derived."],
 ["R02","Universal construction","Experimental","One generic Ribbon Implicit procedure; no preset recognition. Regularised Hermite RBF graph field and local Hermite fallback are explicitly identified."],
 ["R03","Analytic precision","Measured","Reference test on plane, sphere, cylinder and quadratic graph."],
 ["R04","Freeform geometry","Measured","Trimmed bicubic and non-polynomial curved-with-hole test references."],
 ["R05","Cutting invariance","Measured","Independent child reconstruction, repeated cut, seam positions and angles. Hole-intersecting cuts unsupported."],
 ["R06","Extension invariance","Partial","15% radial exterior continuation where available; compare original-region deviation and coverage. Extrapolation may fail or leave the original region uncovered."],
 ["R07","Segmentation invariance","Measured","Same ribbon samples, regrouped into twice as many edges."],
 ["R08","Continuity","Partial","Match shared ribbon while tilting another edge; compare seam positions/normals. G2 matching not implemented."],
 ["R09","Intrinsic coordinates","Experimental","Continuous normal geodesic rays; sampled Eikonal distance fields and medial stopping frontier."],
 ["R10","Differential evaluation","Partial","Point and tangent/normal probes, finite-difference principal curvature; derivatives near chart seams or the fallback are approximate."],
 ["R11","Arbitrary domains","Partial","12 test cases including holes, curved edges and concavity. A single graph projection is required."],
 ["R12","Lightweight representation","Implemented","Temporary meshes, charts and coefficients are rebuilt from ribbon data. No stored parent dependency."]
];

const subCache=new Map(),customs=new Map();let lastBoundary="sphere",lastSub="sphere",subCustom=null,componentMode="vertex",cageUndo=[];
const cache=new Map(),cuts=new Map(cases.map(c=>[c.id,c.cut??.43])),pointers=new Map();
let custom=null,domain="sphere",method="boundary",tab="surfaces",res=12,generation=0,job=0,active=null,worker=null,all=false,raf=0,probeTimer=0,probeId=0,probeResult=null,rays=[],pairDraft=null,handleHits=[],handleDrag=null,yaw=-.72,pitch=.42,zoom=1;
const isSub=()=>method==="subdivision",isBoundary=()=>method==="boundary",isEdit=()=>tab==="edit",isModel=()=>tab==="surfaces"||isEdit(),activeCases=()=>isSub()?AS.cases:cases;
const currentCase=()=>domain==="custom"?{id:"custom",name:isSub()?"Custom cage":"Custom surface"}:activeCases().find(c=>c.id===domain),currentMethod=()=>methods.find(m=>m.id===method),key=(d=domain,m=method)=>d+"|"+m,result=()=>cache.get(key())?.result;
const fmt=(v,unit="%")=>v==null||!Number.isFinite(v)?"—":unit===""?(v?"Valid":"Invalid"):Math.abs(v)<.005?(v===0?"0.00"+unit:"<0.01"+unit):v.toFixed(2)+unit;
const vec=p=>p?p.map(x=>Number(x).toFixed(3)).join(", "):"—";
function color(v,unit){
 if(!Number.isFinite(v))return "";if(unit==="")return v?"hsl(143 40% 45% / .2)":"hsl(4 60% 50% / .35)";
 const x=v,stops=unit==="°"?[[0,143,.32],[.1,143,.32],[.5,120,.22],[3,44,.26],[10,4,.36]]:[[0,143,.32],[.1,143,.32],[.5,120,.22],[2,44,.26],[5,4,.36]];let j=1;while(j<stops.length-1&&x>stops[j][0])j++;
 const a=stops[j-1],b=stops[j],t=Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0])));return "hsl("+(a[1]+(b[1]-a[1])*t).toFixed(1)+" 50% 48% / "+(a[2]+(b[2]-a[2])*t).toFixed(3)+")";
}
function option(select,value,label){const o=document.createElement("option");o.value=value;o.textContent=label;select.append(o);}
function text(tag,value,className){const e=document.createElement(tag);e.textContent=value;if(className)e.className=className;return e;}
function geometryNote(d=domain){
 const c=activeCases().find(x=>x.id===d),customCase=d==="custom",name=customCase?(isSub()?"Custom cage":"Custom surface"):c?.name||d;
 const parts=[];
 if(isSub()){
  let q;try{q=subResult(d);}catch(e){return {title:name,body:"C · Nonlinear subdivision\n\nConstruction failed: "+e.message};}
  parts.push("HOW IT WORKS\nImagine the control polygon as a wire framework. We start between the wires' corners, at segment or face centres. Each refinement adds new points and moves existing points using the same curvature-aware averaging rule. It looks at the directions as well as the positions, so a circle or sphere can emerge without drawing a fillet.");
  parts.push("THIS GEOMETRY\n"+q.inputCondition);
  if(q.curve)parts.push("The calculation uses planar segment normals. "+(q.closed?"The loop has no fixed endpoints.":"Only the two open ends stay fixed. The middle control points pull on the curve without being fixed surface samples.")+" Equal tangent arms can yield exact circular samples; unequal arms use exactly the same rule.");
  else parts.push("Face-centre normals come from the control faces, not an analytic target. Open cage edges get midpoint controls. The original vertices are not pinned to the result. The topology of a polygon mesh needs a different connection pattern from a curve, but both use the same nonlinear average.");
  if(!customCase&&["sphere","octahedron","cylinder","cylinder-cage","cube"].includes(d))parts.push("SPECIAL INPUT CONDITION\nThe regular cage has deliberately chosen proportions. For the sphere/octahedron the face planes touch the unit sphere; for the cylinder the side planes touch the unit cylinder. The cube is regular. These are benchmark input choices, not rules that switch the output to a primitive.");
  if(!customCase&&RS.cases.some(x=>x.id===d)&&!["sphere","cylinder"].includes(d))parts.push("SPECIAL INPUT CONDITION\nThis test uses a sparse, explicitly laid out control cage derived from the example domain; no pre-triangulated input mesh. It is not built by matching the boundary of the output. The bounded-region reference error checks both directions, including missing coverage.");
  parts.push("LIMITS\nThe average estimates one local radius and limits large corrections to 80% of the local point spread. It does not recognize spheres or cylinders. This is a finite refined mesh, not a proved smooth limit surface; arbitrary cages can deviate from the desired shape. Level "+$("subLevel").value+".");
  if(q.vertexError!=null)parts.push("MEASURED RESULT\nMaximum radial error of evaluated points: "+fmt(q.vertexError)+". Facet-centre or chord-midpoint error: "+fmt(q.facetError)+". Neither is a proof of exact smooth geometry.");
 }else{
  const item=cache.get(key(d)),q=item?.result,derived=!isBoundary();
  parts.push("HOW IT WORKS\n"+(derived?"Imagine stretching a sheet between the boundary curves. The direction of each neighbouring control polygon tells the sheet how to leave the edge at its ends. We interpolate those directions along the edge. These are automatic tangent hints, not extra editable ribbons.":"Imagine stretching a sheet inside a wire outline. The wire tells us where the sheet must meet its edge, but not how it must curve between the edges."));
  parts.push("FIRST TRY\nSearch for a simple equation matching the boundary samples"+(derived?" and the inferred tangent directions":"")+". A plane or quadric can emerge from the equation search. If there is no compatible unique solution, we try a smooth fitted sheet instead.");
  if(q){
   const k=q.kind,actual=q.degree?"Implicit polynomial, degree "+q.degree:k;
   let why=q.degree?(q.degree===1?"A flat mathematical sheet fits the constraints.":q.degree===2?"A single quadratic equation fits the constraints, such as a sphere, cylinder or saddle. The fitter does not use the name of the shape.":"A higher-degree equation fits the sampled constraints."):k==="Boundary thin-plate field"?"The equation search did not provide a usable solution. A smooth position-only sheet is fitted to the edge samples.":k==="Hermite RBF field"?"A simple equation did not fit. We use a flexible smooth field fitted to positions and automatic tangent directions.":k==="A2 position-only fallback"?"The automatic directions would make the surface unstable. They were dropped and the result uses a position-only fit. This is a failed A2 tangency test.":"The smooth global fit was rejected. Local Hermite edge blending is used instead; this is approximate and may have kinks.";
   parts.push("ACTUAL CONSTRUCTION\n"+actual+". "+why);
   const sizes=q.controls?.flat().map(e=>e.p.length)||[];
   parts.push("THIS GEOMETRY\n"+(customCase?"User-edited control polygons; no reference shape.":c?.type+". Preset boundaries are fitted from an independent mathematical example. Lines and compatible circular arcs are recovered exactly, more general curves are fitted with control polygons.")+(sizes.length?"\nControls per edge: "+sizes.join(", ")+".":""));
   const child=q.children||[];
   if(d===domain&&$("operation").value!=="original"){
    const op=$("operation").value;
    if(op==="reference")parts.push("CURRENT VIEW\nShowing the independent reference beside the reconstruction. The reference is not part of the solver.");
    else if(op==="cut"||op==="repeat"){const children=op==="cut"?child:q.repeated||[];parts.push("CURRENT VIEW\nThe cut is sampled from the original evaluator and independently refitted as new control curves. "+(children.length?children.map((x,i)=>"Piece "+(i+1)+": "+(x.degree?"polynomial "+x.degree:x.kind)).join("; "):q.notes?.[op]||"No reconstructed pieces.")+"\nNo parent equation or original tangent field is retained.");}
    else if(op==="extend")parts.push("CURRENT VIEW\nExtension samples a larger projected domain from the original evaluator and rebuilds from the extracted boundary. "+(q.extension?(q.extension.degree?"Polynomial "+q.extension.degree:q.extension.kind):q.notes?.extension||"No valid extension."));
   }
   parts.push("MEASURED RESULT\nReference RMS: "+fmt(q.tests.reference)+". Boundary RMS: "+fmt(q.tests.boundary)+". These are sampled checks, not mathematical guarantees.");
  }else parts.push("ACTUAL CONSTRUCTION\n"+(item?.error?"Failed: "+item.error:"Not computed yet. Select this example to calculate the actual method."));
  parts.push("CONDITIONS AND LIMITS\nThe same solver is used for every domain. The surface must be representable over one non-overlapping projected region. Three control points use an angle-derived rational weight; larger polygons use Bézier curves. "+(derived?"A2 needs reliable corner directions; whole-edge tangency is not guaranteed.":"No tangent constraints are imposed.")+" Boundary curves and medial fields are sampled for numerical fitting and display. Cutting is approximate.");
 }
 return {title:name+" · "+currentMethod().name,body:parts.join("\n\n")};
}
function showInfo(d=domain){const n=geometryNote(d);$("dialogTitle").textContent=n.title;$("dialogBody").textContent=n.body;$("dialog").showModal();}
function infoCell(d,name){const td=text("td",name),b=text("button","ⓘ","geometry-note");b.type="button";b.title="Construction and conditions for "+name;b.setAttribute("aria-label",b.title);b.onclick=e=>{e.stopPropagation();showInfo(d);};b.onkeydown=e=>e.stopPropagation();td.append(b);return td;}


function subSettings(){return [+$("subLevel").value,+$("armA").value,+$("armB").value,+$("subAngle").value,+$("stretch").value];}
function subResult(id=domain){const p=subSettings(),k=id+"|"+p.join("|");if(id==="custom"&&subCustom){if(!subCache.has(k))subCache.set(k,AS.evaluate(subCustom.template||"rectangle",...p,subCustom));return subCache.get(k);}if(!subCache.has(k)){if(subCache.size>40)subCache.clear();subCache.set(k,AS.evaluate(id,...p));}return subCache.get(k);}
function setTab(name){tab=name;for(const b of document.querySelectorAll("[data-tab]")){const on=b.dataset.tab===name;b.classList.toggle("selected",on);b.setAttribute("aria-pressed",String(on));}for(const id of ["surfaces","benchmarks","requirements"])$(id).hidden=id!==(name==="edit"?"surfaces":name);$("editHandles").checked=isEdit();if(isEdit())$("coordinatesOn").checked=false;refresh();if(isModel())updateInspector();}
function createWorker(){worker=new Worker("worker.js");const w=worker;w.onmessage=({data:d})=>{
 if(worker!==w||d.generation!==generation)return;
 if(d.type==="probe"){if(d.id===probeId&&d.key===key()){probeResult=d.result||null;rays=d.rays||[];$("probeStatus").textContent=d.error||(!d.result?"No valid chart at this location":d.result.mode+(d.result.clamped?" · clamped to frontier":""));updateProbe();requestDraw();}return;}
 if(!active||d.id!==active.id||d.key!==active.key)return;cache.set(d.key,{result:d.result,error:d.error});active=null;refresh();if(d.key===key())updateInspector();pump();
 };w.onerror=e=>{if(worker!==w)return;if(active)cache.set(active.key,{error:e.message||"Worker failed"});active=null;worker.terminate();worker=null;refresh();pump();};}
function pump(){if(isSub()){refresh();return;}if(active)return;const ds=[domain,...(all?cases.map(c=>c.id).filter(d=>d!==domain):[])];for(const d of ds){const k=key(d);if(cache.has(k))continue;if(!worker)createWorker();active={key:k,id:++job};worker.postMessage({type:"run",id:job,generation,key:k,domain:d,method,res,cut:cuts.get(d)??.43,edit:d==="custom"?{controls:custom}:null});refresh();return;}all=false;refresh();}
function invalidate(){generation++;if(worker){worker.terminate();worker=null;}active=null;cache.clear();all=false;resetProbe();pairDraft=null;refresh();pump();}
function resetProbe(){probeId++;probeResult=null;rays=[];clearTimeout(probeTimer);}
function updateDomainOptions(){const sel=$("domain");sel.replaceChildren();activeCases().forEach(c=>option(sel,c.id,c.name));if(isSub()?subCustom:custom)option(sel,"custom",isSub()?"Custom cage":"Custom surface");sel.value=domain;}
function select(d,m=method,go=false){
 const changed=m!==method;if(changed){if(isSub())lastSub=domain;else if(domain!=="custom")lastBoundary=domain;method=m;custom=customs.get(m)||null;all=false;d=activeCases().some(c=>c.id===d)?d:(isSub()?lastSub:lastBoundary);$("operation").value="original";$("coordinatesOn").checked=false;$("editHandles").checked=isEdit();$("ribbons").checked=false;}
 if(!activeCases().some(c=>c.id===d)&&!(d==="custom"&&(isSub()?subCustom:custom)))return;const change=d!==domain||changed;domain=d;if(isSub()&&d!=="custom")lastSub=d;else if(d!=="custom"&&!isSub())lastBoundary=d;$("method").value=m;updateDomainOptions();$("cut").value=cuts.get(d)??.43;$("cutValue").textContent=Math.round(100*(cuts.get(d)??.43))+"%";if(change){pairDraft=null;$("edge").dataset.domain="";$("pointIndex").dataset.edge="";resetProbe();zoom=1;}if(go)setTab("surfaces");refresh();updateInspector();pump();
}
function setCustom(controls){custom=K.boundaryControls(controls);customs.set(method,custom);domain="custom";updateDomainOptions();$("operation").value="original";$("editHandles").checked=isEdit();pairDraft=null;resetProbe();cache.delete(key("custom"));if(active?.key===key("custom")){invalidate();return;}refresh();updateInspector();pump();}
function note(r,id){if(!r)return "Not computed";if(r.error)return r.error;const n=r.result.notes||{};return n[id]||(["normal","join","near"].includes(id)?n.join:["adjacent","adjacentPos"].includes(id)?n.adjacent:null)||METRICS.find(x=>x[0]===id)?.[3]||"";}
function metricCell(row,r,id){const m=METRICS.find(x=>x[0]===id),v=r?.result?.tests?.[id],td=text("td",r?.error?"Error":fmt(v,m[2]),v==null?"empty":"");td.style.backgroundColor=color(v,m[2]);td.title=note(r,id);row.append(td);}
const sets={core:["reference","cut","normal","extension","ribbon","coord","walk"],geometry:["reference","cut","normal","near","repeat","extension","adjacent","adjacentPos","join","segment","boundary","ribbon","valid"],coordinates:["coord","ambiguity","missingChart","walk","inset"],all:METRICS.map(m=>m[0])};
function matrix(){if(isSub()){subMatrix();return;}const ids=(sets[$("metricSet").value]||sets.core).filter(id=>!isBoundary()||!["cut","normal","near","repeat","extension","adjacent","adjacentPos","join","ribbon"].includes(id)),head=document.createElement("thead"),hr=document.createElement("tr");hr.append(text("th","Domain"),text("th","Construction"));for(const id of ids){const m=METRICS.find(x=>x[0]===id),th=text("th",m[1]+(m[2]?" "+m[2]:""));th.title=m[3];hr.append(th);}head.append(hr);const body=document.createElement("tbody");for(const c of cases){const row=document.createElement("tr");row.className="selectable"+(c.id===domain?" selected":"");row.tabIndex=0;row.onclick=()=>select(c.id,method,true);row.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select(c.id,method,true);}};const r=cache.get(key(c.id));row.append(infoCell(c.id,c.name),text("td",r?.result?(r.result.degree?"Polynomial "+r.result.degree:r.result.kind):r?.error?"Error":"—"));ids.forEach(id=>metricCell(row,r,id));body.append(row);}$("matrix").replaceChildren(head,body);}
function refresh(){
 const sub=isSub(),boundary=isBoundary(),editing=isEdit();$("subEdit").hidden=!(sub&&editing);$("topologyTools").hidden=!(sub&&editing);$("boundaryEditNote").hidden=sub;$("editTools").hidden=!editing;$("newSurface").hidden=true;$("editHandles").checked=editing;$("editLabel").hidden=true;$("cutModel").disabled=sub;$("cutModel").title=sub?"Cutting subdivision cages is not implemented":"Preview a straight chart cut";$("createTemplate").disabled=false;$("keepLeft").hidden=$("keepRight").hidden=!editing||sub||$("operation").value!=="cut"||!(result()?.childControls?.length===2&&result()?.children?.length===2);const t=$("createTemplate"),choices=sub?AS.cases:cases;if(t.dataset.mode!==method){t.replaceChildren();choices.forEach(c=>option(t,c.id,c.name));t.value=choices.some(c=>c.id===domain)?domain:"rectangle";t.dataset.mode=method;}$("modeDescription").textContent=currentMethod().description;$("subControls").hidden=!sub;$("opLabel").hidden=sub;$("coordLabel").hidden=sub;$("editLabel").hidden=true;$("ribbonLabel").hidden=sub||boundary;$("resLabel").hidden=sub;$("newSurface").hidden=true;$("metricSetLabel").hidden=sub;$("benchmarkTitle").textContent=currentMethod().name+" · all domains";for(const o of $("operation").options)if(["cut","repeat","extend","join"].includes(o.value))o.hidden=o.disabled=sub||o.value==="join"||boundary&&o.value==="extend";if(boundary&&["extend","join"].includes($("operation").value))$("operation").value="original";if(sub){refreshSub();return;}
 const r=result(),count=cases.filter(c=>cache.has(key(c.id))).length,fail=cases.filter(c=>cache.get(key(c.id))?.error).length;$("status").textContent=count+" / "+cases.length+" domains"+(active?" · computing":"")+(fail?" · "+fail+" errors":"");$("computeAll").disabled=all&&!!active||count===cases.length&&!fail;$("resultTitle").textContent=currentCase().name;$("resultSummary").textContent=cache.get(key())?.error||(!r?"Computing…":(r.degree?"Implicit polynomial · degree "+r.degree:r.kind)+" · "+(r.elapsed/1000).toFixed(2)+" s");
 const coords=!editing&&$("coordinatesOn").checked,edit=editing;$("inspector").hidden=!(coords||edit);$("coordinatePanel").hidden=!coords;$("editPanel").hidden=!edit;$("cutLabel").hidden=!["cut","repeat","join"].includes($("operation").value);
 const box=$("modelScores");box.replaceChildren();for(const id of (boundary?["reference","boundary","cut","segment","coord","walk"]:["reference","cut","normal","extension","boundary","ribbon"])){const m=METRICS.find(x=>x[0]===id),v=r?.tests[id],item=text("div","","metric");item.append(text("span",m[1]),text("strong",fmt(v,m[2])));item.title=note(cache.get(key()),id);box.append(item);}if(tab==="benchmarks")matrix();requestDraw();}
function currentRibbon(){if(isSub()){const s=subResult();if(s.curve)return {edge:0,ribbon:{p:s.cage}};const comps=AS.components(s.cage,componentMode);return {edge:0,ribbon:{p:comps.map(c=>K.avg(c.ids.map(i=>s.cage.v[i])))}};}const r=result();if(!r)return null;const edge=Math.max(0,Math.min(r.controls.flat().length-1,+$("edge").value||0));return {edge,ribbon:r.controls.flat()[edge]};}
function syncEditor(){const c=currentRibbon();if(!c)return;const e=c.ribbon,sel=$("pointIndex"),n=e.p.length,mode=isSub()?componentMode:"point",tag=domain+":"+c.edge+":"+mode;if(sel.options.length!==n||sel.dataset.edge!==tag){sel.replaceChildren();for(let i=0;i<n;i++)option(sel,i,mode[0].toUpperCase()+mode.slice(1)+" "+(i+1)+(!isSub()&&(i===0||i===n-1)?" · corner":""));sel.value=Math.min(n-1,Math.max(0,+sel.value||0));sel.dataset.edge=tag;}
 const index=Math.max(0,Math.min(n-1,+sel.value||0)),editable=false;$("editorTitle").textContent=isSub()?"Cage editing":"Boundary control points";$("componentLabel").textContent=isSub()?componentMode[0].toUpperCase()+componentMode.slice(1):"Point";for(const id of ["qTitle","qxLabel","qyLabel","qzLabel","coincident"])$(id).hidden=!editable;$("cornerNote").textContent=isSub()?(subResult().curve?"Planar control polygon; XY editing only.":"The cage is the editable geometry; refinement is derived."):isBoundary()?"Positions only.":"Tangent directions are inferred from neighbouring control polygons.";$("removePoint").disabled=isSub()||n<=2;$("addPoint").disabled=isSub()||n>=17;if(isSub())syncTopology(index);if(pairDraft&&pairDraft.edge===c.edge&&pairDraft.index===index&&pairDraft.domain===domain&&pairDraft.componentMode===mode)return;pairDraft={domain,edge:c.edge,index,componentMode:mode,P:e.p[index].slice(),Q:(e.q?.[index]||e.p[index]).slice()};writePair();}
function syncTopology(index){const q=subResult(),curve=q.curve;$("topologyTools").hidden=curve||!isEdit();$("componentMode").disabled=curve;$("undoCage").disabled=!cageUndo.length;if(curve)return;const comp=AS.components(q.cage,componentMode)[index];$("pushNormal").disabled=!comp;$("extrudeComponent").disabled=!comp||componentMode==="vertex"||(componentMode==="edge"&&!comp.boundary);$("insertLoop").disabled=componentMode!=="edge";$("extrudeComponent").textContent=componentMode==="face"?"Extrude face":"Extrude edge";$("topologyNote").textContent=componentMode==="vertex"?"Move a single control vertex.":componentMode==="face"?"Push/pull moves the face; extrude adds side faces.":comp?.boundary?"Open edge: extrude outward or insert a quad-strip loop.":"Interior edge: push/pull or insert a loop through opposite quad edges.";}
function writePair(){if(!pairDraft)return;for(const [prefix,arr] of [["p",pairDraft.P],["q",pairDraft.Q]])for(const [i,a] of ["x","y","z"].entries())$(prefix+a).value=Number(arr[i].toPrecision(12));}
function readPair(which){if(!pairDraft)return;const p=["x","y","z"].map(a=>Number($("p"+a).value)),q=["x","y","z"].map(a=>Number($("q"+a).value));if(![...p,...q].every(Number.isFinite))return;if(which==="p"){pairDraft.Q=K.add(pairDraft.Q,K.sub(p,pairDraft.P));pairDraft.P=p;writePair();}else pairDraft.Q=q;}
function updateInspector(){if(!isModel())return;if(isSub()){if(isEdit()){if(subResult().curve)componentMode="vertex";$("componentMode").value=componentMode;if($("edge").options.length!==1){$("edge").replaceChildren();option($("edge"),0,"Control cage");}$("edge").value="0";syncEditor();}requestDraw();return;}const r=result();if(!r){$("probeData").replaceChildren();$("probeStatus").textContent="Computing…";return;}const E=r.controls.flat();let edge=Math.max(0,Math.min(E.length-1,+$("edge").value||0));if($("edge").options.length!==E.length||$("edge").dataset.domain!==domain){$("edge").replaceChildren();let i=0;r.controls.forEach((l,j)=>l.forEach(()=>{option($("edge"),i,(j?"Hole "+j+" · ":"")+"Edge "+(++i));}));$("edge").value=edge;$("edge").dataset.domain=domain;}
 if(isEdit())syncEditor();if(!$("coordinatesOn").checked){resetProbe();requestDraw();return;}const s=+$("s").value,t=+$("t").value,absolute=$("depthType").value==="distance"?Math.max(0,+$("distance").value||0):null;$("factorLabel").hidden=absolute!==null;$("distanceLabel").hidden=absolute===null;$("sValue").textContent=s.toFixed(2);$("tValue").textContent=t.toFixed(2);$("insetValue").textContent=(Math.max(...r.chart.distances)*(+$("inset").value)).toFixed(3);resetProbe();const token=probeId,k=key();$("probeStatus").textContent="Evaluating normal ray…";if(worker)probeTimer=setTimeout(()=>{if(token===probeId&&k===key()&&worker)worker.postMessage({type:"probe",id:token,generation,key:k,edge,s,t,absolute});},100);requestDraw();}
function updateProbe(){const r=probeResult,data=$("probeData");data.replaceChildren();if(!r)return;const n=v=>Number.isFinite(v)?v.toFixed(4):"—";for(const [name,value] of [["Position",vec(r.p)],["Normal",vec(r.n)],["Distance",n(r.distance)],["Medial reach",n(r.reach)],["s / t",n(r.s)+" / "+n(r.t)],["Path length",n(r.pathLength)],["Principal curvatures",r.curvature?n(r.curvature.k1)+" / "+n(r.curvature.k2):"—"]]){const d=document.createElement("div");d.append(text("span",name),text("strong",value));data.append(d);}}

function commitCage(cage,index=0){
 AS.validate(cage);
 const template=domain==="custom"?subCustom.template:domain;
 cageUndo.push({domain,custom:subCustom?JSON.parse(JSON.stringify(subCustom)):null,mode:componentMode,index:+$("pointIndex").value||0});if(cageUndo.length>30)cageUndo.shift();
 subCustom={template,v:cage.v.map(p=>p.slice()),faces:cage.faces.map(f=>f.slice())};domain="custom";subCache.clear();pairDraft=null;$("pointIndex").dataset.edge="";updateDomainOptions();refresh();updateInspector();
 const count=$("pointIndex").options.length;$("pointIndex").value=String(Math.max(0,Math.min(count-1,index)));pairDraft=null;syncEditor();requestDraw();
}
function editCage(action){try{
 const r=subResult();if(r.curve)throw Error("Topology tools require a polygon cage");
 const index=+$("pointIndex").value||0,amount=+$("editDistance").value,c=r.cage;
 if(action==="push"){commitCage(AS.pushPull(c,componentMode,index,amount),index);}
 else if(action==="extrude"){const q=componentMode==="edge"?AS.extrudeEdge(c,index,amount):AS.extrudeFace(c,index,amount);commitCage(q.cage,q.index);}
 else if(action==="loop"){const q=AS.insertLoop(c,index,+$("loopFraction").value);commitCage(q.cage,q.index);$("topologyNote").textContent="Inserted a loop across "+q.count+" quad faces.";}
 }catch(e){$("topologyNote").textContent=e.message;}
}
function undoCage(){const prev=cageUndo.pop();if(!prev)return;subCustom=prev.custom;domain=prev.domain;componentMode=prev.mode;subCache.clear();pairDraft=null;$("pointIndex").dataset.edge="";updateDomainOptions();refresh();updateInspector();$("pointIndex").value=String(prev.index);pairDraft=null;syncEditor();requestDraw();}

function init(){updateDomainOptions();methods.forEach(m=>option($("method"),m.id,m.name));$("method").value=method;for(const b of document.querySelectorAll("[data-tab]"))b.onclick=()=>setTab(b.dataset.tab);
 const req=$("requirementsTable"),thead=document.createElement("thead"),tr=document.createElement("tr");["ID","Requirement","State","Current implementation"].forEach(x=>tr.append(text("th",x)));thead.append(tr);const body=document.createElement("tbody");REQUIREMENTS.forEach(row=>{const t=document.createElement("tr");row.forEach(x=>t.append(text("td",x)));body.append(t);});req.append(thead,body);
 cases.forEach(c=>{const b=document.createElement("button");b.append(text("span",c.name),text("small",c.type));b.onclick=()=>select(c.id,method,true);$("domainList").append(b);});METRICS.forEach(m=>{const p=document.createElement("p");p.append(text("strong",m[1]+": "),document.createTextNode(m[3]));$("metricNotes").append(p);});
 $("domain").onchange=()=>select($("domain").value);$("method").onchange=()=>select(domain,$("method").value);$("res").onchange=()=>{res=+$("res").value;invalidate();};$("cut").oninput=()=>{$("cutValue").textContent=Math.round(+$("cut").value*100)+"%";};$("cut").onchange=()=>{cuts.set(domain,+$("cut").value);cache.delete(key());if(active?.key===key())invalidate();else pump();};
 $("computeAll").onclick=()=>{if(isSub()){AS.cases.forEach(c=>subResult(c.id));setTab("benchmarks");return;}all=true;for(const [k,r] of cache)if(r.error)cache.delete(k);pump();};$("metricSet").onchange=matrix;$("info").onclick=()=>showInfo();$("reset").onclick=()=>{yaw=-.72;pitch=.42;zoom=1;requestDraw();};
 $("newSurface").onclick=()=>setCustom(K.sourceControls(cases.find(c=>c.id==="rectangle")));
 $("createModel").onclick=()=>{const id=$("createTemplate").value;if(isSub()){cageUndo=[];componentMode="vertex";const s=AS.evaluate(id,0,1,1,90,1);subCustom=s.curve?{template:id,curve:true,p:s.cage.map(p=>p.slice()),closed:s.closed}:{template:id,v:s.cage.v.map(p=>p.slice()),faces:s.cage.faces.map(f=>f.slice())};subCache.clear();domain="custom";pairDraft=null;updateDomainOptions();refresh();updateInspector();}else{const c=cases.find(c=>c.id===id);if(c)setCustom(K.sourceControls(c));}};
 $("cutModel").onclick=()=>{if(isSub())return;$("operation").value="cut";refresh();};
 for(const [id,i] of [["keepLeft",0],["keepRight",1]])$(id).onclick=()=>{const r=result();if(r?.children?.length===2&&r.childControls?.[i])setCustom(r.childControls[i]);};
 $("revertEdit").onclick=()=>{if(isSub()){cageUndo=[];componentMode="vertex";subCustom=null;subCache.clear();select(lastSub,method);}else{customs.delete(method);custom=null;cache.delete(key("custom"));select(lastBoundary,method);}};

 for(const id of ["subLevel","armA","armB","subAngle","stretch"])$(id).oninput=()=>{refresh();};for(const id of ["cageOn","refinementOn"])$(id).onchange=requestDraw;$("resetSub").onclick=()=>{for(const [id,v] of [["subLevel",4],["armA",1],["armB",1],["subAngle",90],["stretch",1]])$(id).value=String(v);refresh();};
 $("operation").onchange=refresh;for(const id of ["wire","ribbons","normals","shading"])$(id).onchange=requestDraw;
 for(const id of ["coordinatesOn","editHandles","edge","depthType","s","t","distance"])$(id).oninput=()=>{refresh();updateInspector();};
 for(const id of ["contours","inset"])$(id).oninput=()=>{const r=result();if(r)$("insetValue").textContent=(Math.max(...r.chart.distances)*(+$("inset").value)).toFixed(3);requestDraw();};
 $("componentMode").onchange=()=>{componentMode=$("componentMode").value;pairDraft=null;$("pointIndex").dataset.edge="";syncEditor();requestDraw();};$("pushNormal").onclick=()=>editCage("push");$("extrudeComponent").onclick=()=>editCage("extrude");$("insertLoop").onclick=()=>editCage("loop");$("loopFraction").oninput=()=>{$("loopValue").textContent=Math.round(100*+$("loopFraction").value)+"%";};$("undoCage").onclick=undoCage;
 $("pointIndex").onchange=()=>{pairDraft=null;syncEditor();requestDraw();};for(const id of ["px","py","pz","qx","qy","qz"])$(id).oninput=()=>{readPair(id[0]);requestDraw();};$("coincident").onclick=()=>{if(pairDraft){pairDraft.Q=pairDraft.P.slice();writePair();requestDraw();}};
 $("applyPair").onclick=()=>{if(!pairDraft)return;try{if(isSub()){const s=subResult();if(s.curve){const p=s.cage.map(p=>p.slice());p[pairDraft.index]=[pairDraft.P[0],pairDraft.P[1],0];subCustom={template:domain==="custom"?subCustom.template:domain,curve:true,p,closed:s.closed};}else{const i=pairDraft.index,comp=AS.components(s.cage,componentMode)[i],center=K.avg(comp.ids.map(j=>s.cage.v[j]));commitCage(AS.moveComponent(s.cage,componentMode,i,K.sub(pairDraft.P,center)),i);return;}domain="custom";subCache.clear();pairDraft=null;updateDomainOptions();refresh();updateInspector();return;}if(!result())return;const {edge,index,P,Q}=pairDraft;setCustom(K.editBoundary(result().controls,edge,index,P));}catch(e){$("editStatus").textContent=e.message;}};
 for(const [id,delta] of [["addPoint",1],["removePoint",-1]])$(id).onclick=()=>{const c=currentRibbon();if(!c)return;try{setCustom(K.resizeBoundary(result().controls,c.edge,c.ribbon.p.length+delta));}catch(e){$("editStatus").textContent=e.message;}};
 const canvas=$("view");canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);if(isEdit()){const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,hit=handleHits.reduce((best,h)=>Math.hypot(h.x-x,h.y-y)<Math.min(12,best?Math.hypot(best.x-x,best.y-y):Infinity)?h:best,null);if(hit){if(hit.axis!=null){$("moveAxis").value=String(hit.axis);}if(hit.edge!=null&&String(hit.edge)!==$("edge").value)$("edge").value=hit.edge;syncEditor();$("pointIndex").value=hit.index;pairDraft=null;syncEditor();handleDrag={id:e.pointerId,kind:"P",x:e.clientX,y:e.clientY,scale:hit.scale,axis:hit.axis??($("moveAxis").value==="free"?null:+$("moveAxis").value),screen:hit.screen,flat:hit.flat};requestDraw();return;}}pointers.set(e.pointerId,[e.clientX,e.clientY]);});
 canvas.addEventListener("pointermove",e=>{if(handleDrag?.id===e.pointerId&&pairDraft){const h=handleDrag,dx=(e.clientX-h.x)/h.scale,dy=-(e.clientY-h.y)/h.scale,vy=-Math.sin(pitch)*dy,dz=Math.cos(pitch)*dy,d=[Math.cos(yaw)*dx+Math.sin(yaw)*vy,-Math.sin(yaw)*dx+Math.cos(yaw)*vy,dz];if(h.flat){d[0]=dx;d[1]=dy;d[2]=0;}if(h.axis!=null){let a=h.axis;if(h.screen){const [u,v]=h.screen,delta=((e.clientX-h.x)*u+(e.clientY-h.y)*v)/(u*u+v*v||1);d.fill(0);d[a]=delta;}else for(let k=0;k<3;k++)if(k!==a)d[k]=0;}if(h.kind==="P"){pairDraft.P=K.add(pairDraft.P,d);pairDraft.Q=K.add(pairDraft.Q,d);}else pairDraft.Q=K.add(pairDraft.Q,d);h.x=e.clientX;h.y=e.clientY;h.moved=true;writePair();requestDraw();return;}const p=pointers.get(e.pointerId);if(!p)return;const q=[e.clientX,e.clientY];if(pointers.size===2){const o=[...pointers].find(([k])=>k!==e.pointerId)[1],a=Math.hypot(p[0]-o[0],p[1]-o[1]),b=Math.hypot(q[0]-o[0],q[1]-o[1]);if(a>1)zoom=Math.max(.3,Math.min(5,zoom*b/a));}else{yaw-=(q[0]-p[0])*.009;pitch=Math.max(-1.5,Math.min(1.5,pitch+(q[1]-p[1])*.009));}pointers.set(e.pointerId,q);requestDraw();});
 for(const event of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(event,e=>{pointers.delete(e.pointerId);if(handleDrag?.id===e.pointerId){const moved=handleDrag.moved;handleDrag=null;if(event==="pointerup"&&isSub()&&moved)$("applyPair").onclick();}});canvas.addEventListener("wheel",e=>{e.preventDefault();zoom=Math.max(.3,Math.min(5,zoom*Math.exp(-e.deltaY*.0015)));requestDraw();},{passive:false});new ResizeObserver(requestDraw).observe(canvas);window.addEventListener("testlab:themechange",requestDraw);refresh();pump();}
function requestDraw(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(isModel())draw();});}
function render(canvas,panels,overlay){
 const W=canvas.clientWidth,H=canvas.clientHeight;if(!W||!H)return;
 const ctx=canvas.getContext("2d"),dpr=Math.min(devicePixelRatio||1,1.5,2200/W),bw=Math.max(1,Math.round(W*dpr)),bh=Math.max(1,Math.round(H*dpr));
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
 const css=getComputedStyle(document.documentElement),ink=css.getPropertyValue("--ink").trim()||"#ddd",muted=css.getPropertyValue("--muted").trim()||"#888",border=css.getPropertyValue("--border").trim()||"#444",accent=css.getPropertyValue("--accent").trim()||"#88a6b8";
 const image=ctx.createImageData(bw,bh),pixels=image.data,depth=new Float32Array(bw*bh);depth.fill(-Infinity);const wire=$("wire").checked,light=K.unit([.5,-.7,1]);const shade=$("shading").value;
 function normals(m){
  if(m.normals)return m.normals;
  const a=m.v.map(()=>[0,0,0]);for(const f of m.faces){const n=K.cross(K.sub(m.v[f[1]],m.v[f[0]]),K.sub(m.v[f[2]],m.v[f[0]]));for(const i of f)a[i]=K.add(a[i],n);}
  return m.normals=a.map(K.unit);
 }
 function raster(a,b,c,na,nb,nc,k,clip){
  const ax=a[0]*dpr,ay=a[1]*dpr,bx=b[0]*dpr,by=b[1]*dpr,cx=c[0]*dpr,cy=c[1]*dpr;
  const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(det)<1e-8)return;
  const x0=Math.max(clip[0],Math.floor(Math.min(ax,bx,cx))),x1=Math.min(clip[2],Math.ceil(Math.max(ax,bx,cx))),y0=Math.max(clip[1],Math.floor(Math.min(ay,by,cy))),y1=Math.min(clip[3],Math.ceil(Math.max(ay,by,cy)));
  const ha=Math.hypot(bx-cx,by-cy)/Math.abs(det),hb=Math.hypot(cx-ax,cy-ay)/Math.abs(det),hc=Math.hypot(ax-bx,ay-by)/Math.abs(det);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const u=((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/det,v=((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/det,w=1-u-v;
   if(u< -1e-7||v< -1e-7||w< -1e-7)continue;
   const z=u*a[2]+v*b[2]+w*c[2],idx=y*bw+x;if(z<depth[idx])continue;depth[idx]=z;
   const nx=u*na[0]+v*nb[0]+w*nc[0],ny=u*na[1]+v*nb[1]+w*nc[1],nz=u*na[2]+v*nb[2]+w*nc[2],nlen=Math.hypot(nx,ny,nz)||1;
   let g=95+105*Math.abs((nx*light[0]+ny*light[1]+nz*light[2])/nlen);
   if(shade!=="clay"){let a=(Math.cos(yaw)*nx-Math.sin(yaw)*ny)/nlen,b=(Math.sin(yaw)*nx+Math.cos(yaw)*ny)/nlen,c=nz/nlen,sy=Math.cos(pitch)*c-Math.sin(pitch)*b,sz=Math.cos(pitch)*b+Math.sin(pitch)*c;if(sz<0){a=-a;sy=-sy;sz=-sz;}const rx=2*sz*a,ry=2*sz*sy,rz=2*sz*sz-1;
    if(shade==="zebra"){const band=.5+.5*Math.cos(18*(rx*.82+ry*.36)+2*rz);g=35+210*Math.max(0,Math.min(1,(band-.35)/.30));}
    else{const strip=Math.exp(-((rx+.35)**2)*28)*Math.exp(-((ry-.25)**2)*2),soft=Math.exp(-((rx-.55)**2+(ry+.35)**2)*6),rim=(1-Math.abs(sz))**3;g=52+102*(.5+.5*ry)+112*strip+62*soft+45*rim;}
   }
   if(wire){const edge=Math.min(u/(ha||1),v/(hb||1),w/(hc||1));g*=1-.35*Math.max(0,1-edge/(.85*dpr));}
   const q=idx*4;pixels[q]=pixels[q+1]=pixels[q+2]=g;pixels[q+3]=255;
  }
 }


 const stacked=W<650&&panels.length>1,pw=stacked?W:W/panels.length,ph=stacked?H/panels.length:H,layout=[];
 for(const [i,panel] of panels.entries()){
  const l=stacked?0:i*pw,t=stacked?i*ph:0,x=l+pw/2,y=t+ph*.53,model=panel.models[0],base=panel.base||model,points=base?.v||[],center=points.length?K.avg(points):[0,0,0],extent=points.length?Math.max(...points.map(p=>K.dist(p,center)),1e-9):1,s=Math.min(pw,ph-35)*.38*zoom/extent;
  const project=p=>{let [a,b,c]=K.sub(p,center);if(panel.flat)return [x+s*a,y-s*b,c];let u=Math.cos(yaw)*a-Math.sin(yaw)*b,v=Math.sin(yaw)*a+Math.cos(yaw)*b;return [x+s*u,y-s*(Math.cos(pitch)*c-Math.sin(pitch)*v),Math.cos(pitch)*v+Math.sin(pitch)*c];};
  const clip=[Math.max(0,Math.round(l*dpr)),Math.max(0,Math.round(t*dpr)),Math.min(bw-1,Math.round((l+pw)*dpr)-1),Math.min(bh-1,Math.round((t+ph)*dpr)-1)];
  panel.models.forEach((m,k)=>{const p=m.v.map(project),n=normals(m);for(const f of m.faces)raster(p[f[0]],p[f[1]],p[f[2]],n[f[0]],n[f[1]],n[f[2]],k,clip);});
  layout.push({panel,project,l,t,pw,ph,x,y,s});
 }
 ctx.putImageData(image,0,0);
 for(const [i,p] of layout.entries()){const {panel,project,l,t,x,y}=p;ctx.save();ctx.beginPath();ctx.rect(l,t,pw,ph);ctx.clip();
  const path=(arr,stroke=ink,width=1,dash=[])=>{if(arr.length<2)return;ctx.beginPath();arr.forEach((q,k)=>{const z=project(q);k?ctx.lineTo(z[0],z[1]):ctx.moveTo(z[0],z[1]);});ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);};
  const dot=(point,fill=accent,r=3)=>{const q=project(point);ctx.beginPath();ctx.arc(q[0],q[1],r,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();};
  ctx.fillStyle=ink;ctx.font="12px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(panel.label,x,t+17);
  if(!panel.models.length){ctx.fillStyle=muted;ctx.font="11px system-ui";ctx.fillText(panel.empty||"Unavailable",x,y);}
  for(const m of panel.models){
   for(const loop of m.loops||[])for(const e of loop){path(e.p,ink,1.25);
    if(!isBoundary()&&!isSub()&&$("ribbons").checked&&!panel.flat){const stride=Math.max(1,Math.floor((e.p.length-1)/6)),s=(m.C?.frame.scale||K.scaleOf(m.v))*.045;for(let j=0;j<e.p.length;j+=stride){const tangent=K.unit(K.sub(e.p[Math.min(j+1,e.p.length-1)],e.p[Math.max(0,j-1)])),dir=K.unit(K.cross(e.n[j],tangent));path([e.p[j],K.add(e.p[j],K.mul(dir,s))],accent,1);}}
   }
   if($("normals").checked&&!panel.flat){const stride=Math.max(1,Math.floor(m.v.length/40)),s=(m.C?.frame.scale||K.scaleOf(m.v))*.055;for(let j=0;j<m.v.length;j+=stride)path([m.v[j],K.add(m.v[j],K.mul(m.normals[j],s))],accent,1);}
  }
  if(overlay)overlay(i,p,path,dot,accent,ink);
  ctx.restore();if(i){ctx.strokeStyle=border;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(l,t);ctx.lineTo(stacked?l+pw:l,stacked?t:t+ph);ctx.stroke();}
 }
}

function draw(){handleHits=[];if(isSub()){drawSub();return;}const r=result(),op=$("operation").value,e=cache.get(key())?.error;if(!r){render($("view"),[{label:"Surface",models:[],empty:e||"Computing…"}]);return;}
 const panels=[{label:"",models:[r.m],base:r.m}],m=r.m,edge=Math.max(0,Math.min(r.controls.flat().length-1,+$("edge").value||0));let models=[],label="",empty="";
 if(op==="cut"){models=r.children;label="Rebuilt children";empty=r.notes.cut;}
 if(op==="repeat"){models=r.repeated;label="Repeated cut";empty=r.notes.repeat;}
 if(op==="extend"){models=r.extension?[r.extension]:[];label="Extension";empty=r.notes.extension;}
 if(op==="join"){models=r.joined&&r.children.length?[r.children[0],r.joined]:[];label="Adjacent patch";empty=r.notes.adjacent;}
 if(op==="reference"){models=r.ref?[r.ref]:[];label="Reference";empty="Custom surface has no reference";}
 if(op!=="original"){panels[0].label="Original";panels.push({label,models,base:r.m,empty:empty?.slice(0,90)});}
 render($("view"),panels,(i,p,path,dot,accent,ink)=>{
  if(op==="cut"||op==="repeat"||op==="join"){if(r.seam)path(r.seam.p,accent,1.5);}if(op==="extend"&&i===1)for(const l of m.loops)for(const e of l)path(e.p,accent,1.2,[3,3]);if(i!==0)return;
  if($("coordinatesOn").checked){for(const seg of r.chart.medial)path(seg,accent,1.45,[3,2]);const d=r.chart.distances,max=Math.max(...d);if($("contours").checked){for(const a of K.isolines(m,d,[.15,.3,.45,.6,.75,.9].map(t=>t*max)))path(a,ink,.65,[2,3]);const level=max*(+$("inset").value);if(level>0)for(const a of K.isolines(m,d,[level]))path(a,accent,1.3);}
   for(const ray of rays)if(ray)path(ray.ray,accent,.95);for(let j=0;j<4;j++)for(let k=1;k<rays.length;k++){const a=rays[k-1],b=rays[k];if(a&&b&&a.levels[j]&&b.levels[j])path([a.levels[j],b.levels[j]],accent,.75);}
   if(probeResult?.p){path(probeResult.path||[],ink,2);dot(probeResult.p,accent,4.5);if(probeResult.n)path([probeResult.p,K.add(probeResult.p,K.mul(probeResult.n,m.C.frame.scale*.13))],ink,1.6);}}
  if(isEdit()){
   r.controls.flat().forEach((e,j)=>{const P=e.p.map(x=>x.slice()),sel=j===edge?pairDraft?.index:null;if(sel!=null)P[sel]=pairDraft.P;
    path(P,j===edge?accent:ink,1,[3,3]);if(j===edge)path(Array.from({length:65},(_,k)=>K.edgePosition({p:P},k/64)),ink,1.8);
    P.forEach((q,k)=>{dot(q,j===edge?accent:ink,k===sel?5:3);const [x,y]=p.project(q);handleHits.push({kind:"P",edge:j,index:k,x,y,scale:p.s});});
   });if(pairDraft)gumball(p,path,dot,pairDraft.P,pairDraft.index,edge);
  }

 });}

function refreshSub(){
 $("inspector").hidden=!isEdit();$("coordinatePanel").hidden=true;$("editPanel").hidden=!isEdit();$("cutLabel").hidden=true;
 const [level,a,b,angle,stretch]=subSettings(),corner=domain==="corner";
 for(const id of ["armALabel","armBLabel","angleLabel"])$(id).hidden=!corner;$("stretchLabel").hidden=corner;
 $("subLevelValue").textContent=level;$("armAValue").textContent=a.toFixed(2);$("armBValue").textContent=b.toFixed(2);$("subAngleValue").textContent=angle+"°";$("stretchValue").textContent=stretch.toFixed(2);
 $("status").textContent="Local nonlinear refinement";$("computeAll").disabled=false;$("resultTitle").textContent=currentCase().name;
 let r;try{r=subResult();}catch(e){$("resultSummary").textContent=e.message;requestDraw();return;}
 $("resultSummary").textContent=(r.curve?"Nonlinear curve refinement":"Nonlinear cage refinement")+" · "+r.vertices.toLocaleString()+" evaluated vertices"+(!r.curve&&r.actualLevel!==level?" · capped at level "+r.actualLevel:"");$("topologyTools").hidden=!isEdit()||r.curve;$("componentMode").disabled=r.curve;$("cageStats").textContent=r.curve?r.cage.length+" control points":r.cage.v.length+" vertices · "+AS.topology(r.cage).length+" edges · "+r.cage.faces.length+" faces";
 const b0=$("modelScores");b0.replaceChildren();for(const [label,value] of [["Reference RMS",fmt(r.referenceError)],["Vertex / curve error",fmt(r.vertexError)],["Facet-centre / chord error",fmt(r.facetError)],["Vertices",String(r.vertices)],["Polygons / segments",String(r.polygons)]]){const e=text("div","","metric");e.append(text("span",label),text("strong",value));b0.append(e);}
 if(tab==="benchmarks")subMatrix();requestDraw();
}
function subMatrix(){const head=document.createElement("thead"),hr=document.createElement("tr");for(const t of ["Domain","Reference RMS %","Vertex / curve max %","Facet-centre / chord-midpoint %","Vertices","Polygons / segments"])hr.append(text("th",t));head.append(hr);const body=document.createElement("tbody");for(const c of AS.cases){const r=subResult(c.id),row=document.createElement("tr");row.className="selectable"+(c.id===domain?" selected":"");row.tabIndex=0;row.onclick=()=>select(c.id,method,true);row.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select(c.id,method,true);}};row.append(infoCell(c.id,c.name));for(const value of [r.referenceError,r.vertexError,r.facetError]){const e=text("td",fmt(value));e.style.backgroundColor=color(value,"%");e.title="Bounded reference RMS is bidirectional sampled distance divided by cage diagonal; full sphere/cylinder reference uses analytic radial RMS. Radial vertex and facet-centre error use analytic radius. — means no matching reference.";row.append(e);}row.append(text("td",String(r.vertices)),text("td",String(r.polygons)));body.append(row);}$("matrix").replaceChildren(head,body);}
function gumball(p,path,dot,origin,index,edge){const axes=isSub()&&subResult().curve?[[1,0,0],[0,1,0]]:[[1,0,0],[0,1,0],[0,0,1]],colors=["#cf6762","#69b57e","#679bd9"],o=p.project(origin);axes.forEach((v,i)=>{const end=K.add(origin,K.mul(v,38/p.s)),q=p.project(end);path([origin,end],colors[i],2);dot(end,colors[i],3.7);if(Math.hypot(q[0]-o[0],q[1]-o[1])>6)handleHits.push({kind:"P",edge,index,axis:i,x:q[0],y:q[1],scale:p.s,flat:p.panel.flat,screen:[(q[0]-o[0])/(38/p.s),(q[1]-o[1])/(38/p.s)]});});}
function drawSub(){let r;try{r=subResult();}catch(e){render($("view"),[{label:"Subdivision",models:[],empty:e.message}]);return;}
 render($("view"),[{label:r.curve?"Control polygon → refined curve":"Polygon cage → refined geometry",models:[r.model],base:r.curve?r.model:r.cage,flat:r.curve}],(i,p,path,dot,accent,ink)=>{
  if(r.curve){
   if($("cageOn").checked||isEdit()){const pts=r.cage.map((q,k)=>isEdit()&&pairDraft?.index===k?pairDraft.P:q);path(r.closed?pts.concat([pts[0]]):pts,ink,1.3,[5,3]);pts.forEach((q,k)=>{dot(q,ink,pairDraft?.index===k?5:3.5);if(isEdit()){const [x,y]=p.project(q);handleHits.push({kind:"P",index:k,x,y,scale:p.s,flat:true});}});if(isEdit()&&pairDraft)gumball(p,path,dot,pairDraft.P,pairDraft.index,0);}
   if($("refinementOn").checked)for(const poly of r.refined){path(poly,ink,.7);poly.forEach(q=>dot(q,ink,1.5));}
   path(r.curve,accent,2.8);if(r.closed)path([r.curve.at(-1),r.curve[0]],accent,2.8);
  }else{
   if($("refinementOn").checked)r.refined.forEach(q=>path(q,ink,.55));
   if($("cageOn").checked||isEdit()){
    const cage=r.cage,editing=isEdit(),comps=editing?AS.components(cage,componentMode):[],idx=pairDraft?.index,selected=editing?comps[idx]:null,pts=cage.v.map(q=>q.slice());
    if(selected&&pairDraft){const center=K.avg(selected.ids.map(i=>pts[i])),d=K.sub(pairDraft.P,center);selected.ids.forEach(i=>pts[i]=K.add(pts[i],d));}
    for(const e of AS.topology(cage))path([pts[e.a],pts[e.b]],accent,1.25,[4,3]);
    if(selected&&componentMode!=="vertex"){const poly=selected.ids.map(i=>pts[i]);path(componentMode==="face"?poly.concat([poly[0]]):poly,ink,3);}
    pts.forEach((q,k)=>dot(q,selected?.ids.includes(k)?ink:accent,selected?.ids.includes(k)?4.5:2.8));
    if(editing)comps.forEach((comp,k)=>{
     const P=comp.ids.map(i=>pts[i]),center=K.avg(P);
     const hits=componentMode==="edge"?[.15,.35,.5,.65,.85].map(t=>K.add(K.mul(P[0],1-t),K.mul(P[1],t))):[center];
     if(componentMode!=="vertex")dot(center,k===idx?ink:accent,k===idx?4.5:2.4);
     for(const q of hits){const [x,y]=p.project(q);handleHits.push({kind:"P",index:k,x,y,scale:p.s});}
    });
    if(editing&&pairDraft)gumball(p,path,dot,pairDraft.P,pairDraft.index,0);
   }
  }
 });
}
init();})();