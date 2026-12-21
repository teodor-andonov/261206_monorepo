"use strict";
// Experimental approximating point-normal subdivision. Input geometry is a control cage, never a set of fixed surface samples.
const AS=(()=>{
const {add,sub,mul,dot,cross,unit,len,dist,avg,scaleOf}=RS,clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>add(mul(a,1-t),mul(b,t)),edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
const cases=[...RS.cases.map(c=>({id:c.id,name:c.id==="sphere"?"Sphere (full cage)":c.id==="cylinder"?"Cylinder (full cage)":c.name})),
 {id:"corner",name:"Two-arm corner",curve:true},
 {id:"square",name:"Closed quadrilateral",curve:true},
 {id:"octahedron",name:"Octahedron"},
 {id:"cylinder-cage",name:"Cylinder cage"},
 {id:"two-quads",name:"Two perpendicular quads"},
 {id:"cube",name:"Cube"},
 {id:"twisted-grid",name:"Twisted quad grid"}
];
function polygonCurve(p,closed,level){
 const n=p.length,segments=[];
 for(let i=0;i<(closed?n:n-1);i++){const j=(i+1)%n,t=unit(sub(p[j],p[i]));segments.push({p:mix(p[i],p[j],.5),n:unit([-t[1],t[0],0])});}
 let q=closed?segments:[{p:p[0],n:segments[0].n},...segments.slice(1,-1),{p:p.at(-1),n:segments.at(-1).n}];
 // All new positions use exactly the same geometric normalAverage as
 // surface refinement. Connectivity is 1D. The dual polygon is only
 // initialization; old internal vertices are also updated.
 for(let l=0;l<level+3;l++){const out=[];for(let i=0;i<q.length;i++){
  const a=q[i],prev=q[(i+q.length-1)%q.length],next=q[(i+1)%q.length];
  out.push(!closed&&(i===0||i===q.length-1)?a:normalAverage([prev.p,a.p,next.p],[prev.n,a.n,next.n],[.125,.75,.125]));
  if(closed||i<q.length-1)out.push(normalAverage([a.p,next.p],[a.n,next.n]));
 }q=out;}
 const curve=q.map(x=>x.p),refined=curve.slice(0,-1).map((x,i)=>[x,curve[i+1]]);if(closed)refined.push([curve.at(-1),curve[0]]);
 return {curve,refined,corners:[],normals:q.map(x=>x.n)};
}
// Derive vertex normals from incident oriented polygon faces using
// angle weights. Input is positions and connectivity only.
function cageNormals(v,faces){
 const n=v.map(()=>[0,0,0]);
 for(const f of faces){let normal=[0,0,0];for(let i=0;i<f.length;i++)normal=add(normal,cross(v[f[i]],v[f[(i+1)%f.length]]));normal=unit(normal);
  for(let i=0;i<f.length;i++){const a=v[f[i]],b=v[f[(i+f.length-1)%f.length]],c=v[f[(i+1)%f.length]],w=Math.acos(clamp(dot(unit(sub(b,a)),unit(sub(c,a)))));n[f[i]]=add(n[f[i]],mul(normal,w));}}
 return n.map(q=>len(q)>1e-10?unit(q):[0,0,1]);
}
// Nonlinear normal average. Fit a common local signed curvature radius
// to point/normal differences, then move the linear average by the change
// in the normalized average normal. Exact for consistent sphere/cylinder
// point-normal data. This is an original experimental stencil, not the
// published Yang subdivision scheme.
function normalAverage(points,normals,weights=null){
 const W=weights||points.map(()=>1/points.length),mean=ps=>ps.reduce((a,p,i)=>add(a,mul(p,W[i])),[0,0,0]),p=mean(points),n=mean(normals),N=len(n)>1e-9?unit(n):normals[0].slice();
 let num=0,den=0;for(let i=0;i<points.length;i++){const dn=sub(normals[i],n);num+=W[i]*dot(sub(points[i],p),dn);den+=W[i]*dot(dn,dn);}
 const radius=den>1e-10?num/den:0,delta=mul(sub(N,n),radius),span=Math.max(...points.map(q=>dist(q,p)),1e-12),correction=len(delta)>span*.8?mul(unit(delta),span*.8):delta;
 return {p:add(p,correction),n:N};
}

// Cell-center dualization: 1D cells are segments; 2D cells are polygon
// faces. It is a uniform topology rule, independent of target geometry.
// Face centers replace the original cage vertices. For open cages,
// boundary edge midpoints close the dual cells without anchoring corners.
function dualCage(cage){
 const {v,faces}=cage,incident=v.map(()=>[]),edges=new Map(),V=[],N=[],F=[];
 for(let fi=0;fi<faces.length;fi++){
  const f=faces[fi],p=f.map(i=>v[i]);let n=[0,0,0];for(let k=0;k<p.length;k++)n=add(n,cross(p[k],p[(k+1)%p.length]));
  if(len(n)<1e-12)throw Error("Degenerate control face");
  V.push(avg(p));N.push(unit(n));
  for(let k=0;k<f.length;k++){const i=f[k],next=f[(k+1)%f.length],prev=f[(k+f.length-1)%f.length];incident[i].push({fi,next,prev});const key=edgeKey(i,next);if(!edges.has(key))edges.set(key,[]);edges.get(key).push(fi);}
 }
 for(const e of edges.values())if(e.length>2)throw Error("Nonmanifold cage edge");
 const mids=new Map();
 function midpoint(i,j){const k=edgeKey(i,j);if(mids.has(k))return mids.get(k);const e=edges.get(k);if(e.length!==1)throw Error("Expected open cage boundary");
  const idx=V.length;V.push(mix(v[i],v[j],.5));N.push(N[e[0]].slice());mids.set(k,idx);return idx;}
 for(let i=0;i<v.length;i++){
  const list=incident[i];if(!list.length)continue;
  const start=list.find(x=>edges.get(edgeKey(i,x.next)).length===1)||list[0],open=edges.get(edgeKey(i,start.next)).length===1,ids=[],seen=new Set();let x=start;
  if(open)ids.push(midpoint(i,start.next));
  while(x&&!seen.has(x.fi)){
   ids.push(x.fi);seen.add(x.fi);const e=edges.get(edgeKey(i,x.prev));
   if(e.length===1){if(!open)throw Error("Invalid boundary fan");ids.push(midpoint(i,x.prev));break;}
   const next=e.find(j=>j!==x.fi);x=list.find(y=>y.fi===next);
  }
  if(seen.size!==list.length||ids.length<3)throw Error("Unsupported nonmanifold or low-valence control vertex");
  F.push(ids);
 }
 return {v:V,normals:N,faces:F};
}

function refine(m){
 const v=m.v.map(p=>p.slice()),normals=m.normals.map(n=>n.slice()),edges=new Map(),faces=[],neighbors=m.v.map(()=>new Set()),boundary=m.v.map(()=>[]),counts=new Map();
 for(const f of m.faces)for(let i=0;i<f.length;i++){const a=f[i],b=f[(i+1)%f.length],k=edgeKey(a,b);neighbors[a].add(b);neighbors[b].add(a);counts.set(k,(counts.get(k)||0)+1);}
 for(const [k,count] of counts)if(count===1){const [a,b]=k.split(":").map(Number);boundary[a].push(b);boundary[b].push(a);}
 for(let i=0;i<m.v.length;i++){const ids=boundary[i].length===2?boundary[i]:[...neighbors[i]];if(!ids.length)continue;const alpha=boundary[i].length===2?.25:ids.length===3?.5625:.375;const I=[i,...ids],w=[1-alpha,...ids.map(()=>alpha/ids.length)],q=normalAverage(I.map(j=>m.v[j]),I.map(j=>m.normals[j]),w);v[i]=q.p;normals[i]=q.n;}
 function make(ids){const r=normalAverage(ids.map(i=>m.v[i]),ids.map(i=>m.normals[i])),id=v.length;v.push(r.p);normals.push(r.n);return id;}
 function edge(a,b){const k=edgeKey(a,b);if(!edges.has(k))edges.set(k,make([a,b]));return edges.get(k);}
 for(const f of m.faces){const mid=f.map((a,i)=>edge(a,f[(i+1)%f.length]));
  const center=make(f);for(let i=0;i<f.length;i++)faces.push([f[i],mid[i],center,mid[(i+f.length-1)%f.length]]);
 }return {v,normals,faces};
}
function initial(id,stretch=1){
 if(id==="sphere")id="octahedron";if(id==="cylinder")id="cylinder-cage";
 let v,faces;
 if(id==="octahedron"){const r=Math.sqrt(3);v=[[r,0,0],[-r,0,0],[0,r,0],[0,-r,0],[0,0,r],[0,0,-r]];faces=[];for(const a of [0,1])for(const b of [2,3])for(const c of [4,5])faces.push([a,b,c]);}
 else if(id==="cylinder-cage"){const n=8;v=[];faces=[];for(const z of [-.75,.75])for(let i=0;i<n;i++){const t=2*Math.PI*i/n;v.push([Math.cos(t)/Math.cos(Math.PI/n),Math.sin(t)/Math.cos(Math.PI/n),z]);}for(let i=0;i<n;i++)faces.push([i,(i+1)%n,(i+1)%n+n,i+n]);}
 else if(id==="two-quads"){v=[[-1,0,0],[0,0,0],[0,1,0],[-1,1,0],[0,0,1],[0,1,1]];faces=[[0,1,2,3],[1,4,5,2]];}
 else if(id==="cube"){v=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];faces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];}
 else if(id==="twisted-grid"){v=[];faces=[];for(let j=0;j<3;j++)for(let i=0;i<3;i++){const x=i-1,y=j-1;v.push([x,y,.6*x*y+.2*Math.sin(3*x+y)]);}for(let j=0;j<2;j++)for(let i=0;i<2;i++){const k=j*3+i;faces.push([k,k+1,k+4,k+3]);}}
 else {
  const c=RS.cases.find(c=>c.id===id);if(!c)throw Error("Unknown polygon cage");
  let p=[],F=[];
  // Explicit sparse, editable polygon layouts, not sampled triangulations.
  function grid(xs,ys,skip=()=>false,map=(x,y)=>[x,y]){
   for(const y of ys)for(const x of xs)p.push(map(x,y));const n=xs.length;
   for(let j=0;j<ys.length-1;j++)for(let i=0;i<n-1;i++)if(!skip(i,j)){const k=j*n+i;F.push([k,k+1,k+n+1,k+n]);}
  }
  if(id==="rectangle")grid([-1,0,1],[-.7,0,.7]);
  else if(id==="concave")grid([-1,-.2,1],[-1,-.25,1],(i,j)=>i===1&&j===1);
  else if(id==="convex-cylinder")grid([.1,.65,1.2],[-.55,.05,.65]);
  else if(id==="concave-cylinder")grid([0,.65,1.5],[-.65,-.05,.65],(i,j)=>i===1&&j===1);
  else if(id==="saddle")grid([-1,0,1],[-1,0,1]);
  else if(id==="curved"||id==="four"){
   // Coarse 3x3 net from the four boundary curves; middle is the average.
   const b=c.curves[0],a=b[0](0),d=b[1](0),e=b[2](0),f=b[3](0);
   p=[a,b[0](.5),d,b[3](.5),avg([a,d,e,f]),b[1](.5),f,b[2](.5),e];
   F=[[0,1,4,3],[1,2,5,4],[3,4,7,6],[4,5,8,7]];
  }else if(id==="hole"||id==="curvedhole"){
   const count=12;
   // Annular quad strip; sample each oriented loop by polar angle.
   function ring(loop,n,reverse=false){
    const samples=loop.flatMap(fn=>Array.from({length:32},(_,i)=>fn(i/32)));
    const angles=samples.map(q=>Math.atan2(q[1],q[0]));
    return Array.from({length:n},(_,i)=>{const a=2*Math.PI*i/n;let k=0;for(let j=1;j<samples.length;j++)if(Math.cos(angles[j]-a)>Math.cos(angles[k]-a))k=j;return samples[k];});
   }
   p=ring(c.curves[0],count).concat(ring(c.curves[1],count));
   for(let i=0;i<count;i++){const j=(i+1)%count;F.push([i,j,count+j,count+i]);}
  }else{
   // Triangle, convex pentagon and freeform pentagon deliberately
   // exercise genuine n-gon support instead of pre-triangulation.
   p=c.curves[0].map(fn=>fn(0));F=[p.map((_,i)=>i)];
  }
  const used=[...new Set(F.flat())],index=new Map(used.map((k,i)=>[k,i]));v=used.map(i=>RS.source(c,...p[i]));faces=F.map(f=>f.map(i=>index.get(i)));
 }
 v=v.map(([x,y,z])=>[x*stretch,y,z]);
 if(id==="octahedron")faces=faces.map(f=>dot(cross(sub(v[f[1]],v[f[0]]),sub(v[f[2]],v[f[0]])),avg(f.map(i=>v[i])))<0?[f[0],f[2],f[1]]:f);
 return {v,faces,normals:cageNormals(v,faces)};
}
function display(m){return {v:m.v,normals:m.normals,faces:m.faces.flatMap(f=>{const out=[];for(let i=1;i<f.length-1;i++)out.push([f[0],f[i],f[i+1]]);return out;}),loops:[]};}
function lines(m){const E=new Map();for(const f of m.faces)for(let i=0;i<f.length;i++){const a=f[i],b=f[(i+1)%f.length];E.set(edgeKey(a,b),[m.v[a],m.v[b]]);}return [...E.values()];}
function evaluate(id,level=4,armA=1,armB=1,angle=90,stretch=1,custom=null){
 level=Math.max(0,Math.min(5,Math.round(level)));
 if(id==="corner"||id==="square"){
  const rad=angle*Math.PI/180,p=custom?.curve?custom.p.map(p=>p.slice()):id==="corner"?[[0,-armA,0],[0,0,0],[armB*Math.sin(rad),-armB*Math.cos(rad),0]]:[[-stretch,-1,0],[stretch,-1,0],[stretch,1,0],[-stretch,1,0]],closed=custom?.curve?custom.closed:id==="square",r=polygonCurve(p,closed,level),size=scaleOf(p);
  let circle=null,err=null,facet=null;
  // Independent test of the symmetric circular case. Not used in construction.
  if(!custom&&!closed&&Math.abs(armA-armB)<1e-8){const a=p[0],b=p[1],c=p[2],bis=unit(add(unit(sub(a,b)),unit(sub(c,b)))),center=add(b,mul(bis,armA/Math.cos(rad/2))),radius=dist(center,a);circle={center,radius};err=100*Math.max(...r.curve.map(q=>Math.abs(dist(q,center)-radius)))/radius;facet=100*Math.max(...r.curve.slice(1).map((q,i)=>Math.abs(dist(mix(q,r.curve[i],.5),center)-radius)))/radius;}
  const m={v:p.concat(r.curve),normals:p.concat(r.curve).map(()=>[0,0,1]),faces:[],loops:[]};
  return {id,curve:true,cage:p,closed,...r,model:m,construction:'Cell-center point-normal subdivision',inputCondition:closed?'Closed planar control polygon. All vertices are controls.':'Open planar control polygon. Endpoints are anchored; intermediate points are controls.',vertexError:err,facetError:facet,vertices:r.curve.length,polygons:r.refined.length,weight:null,size};
 }
 const cage=custom?{v:custom.v.map(p=>p.slice()),faces:custom.faces.map(f=>f.slice()),normals:cageNormals(custom.v,custom.faces)}:initial(id,stretch);let m=dualCage(cage),actualLevel=0;for(let i=0;i<level;i++){if(m.faces.reduce((n,f)=>n+f.length,0)>100000)break;m=refine(m);actualLevel++;}const model=display(m),reference=!custom&&Math.abs(stretch-1)<1e-8?(["octahedron","sphere"].includes(id)?p=>Math.abs(len(p)-1):["cylinder-cage","cylinder","convex-cylinder","concave-cylinder"].includes(id)?p=>Math.abs(Math.hypot(p[0],p[1])-1):null):null;
 let vertexError=null,facetError=null;if(reference){vertexError=100*Math.max(...m.v.map(reference));facetError=100*Math.max(...model.faces.map(f=>reference(avg(f.map(i=>m.v[i])))));}
 let referenceError=null;const c=RS.cases.find(c=>c.id===id);if(!custom&&c&&Math.abs(stretch-1)<1e-8){const ref=RS.reference(c,26);const scored={...model,C:{frame:{scale:scaleOf(cage.v)}}};referenceError=["sphere","cylinder"].includes(id)?RS.referenceScore(c,scored,ref):RS.dev(scored,[ref]);}return {id,curve:false,cage,model,construction:'Cell-center point-normal subdivision',actualLevel,inputCondition:custom?'User-edited cage; no analytic reference.':(['sphere','octahedron'].includes(id)?'A full regular octahedral cage tangent to a unit sphere, not a spherical octant.':(['cylinder','cylinder-cage'].includes(id)?'A full regular eight-sided cage tangent to a unit cylinder, not a quarter-cylinder patch.':id==='cube'?'A regular cube with face centers at unit distance from its center.':RS.cases.some(c=>c.id===id)?'A sparse polygon cage built from the example domain (quads, triangle or pentagon). The cage is not an exact boundary.':'An explicitly defined polygon cage.')),refined:lines(m),cageLines:lines(cage),vertexError,facetError,referenceError,vertices:m.v.length,polygons:m.faces.length};
}

// All topology operations change the coarse control cage only. They never
// modify or project the derived subdivision mesh onto a target surface.
function faceNormal(c,f){let n=[0,0,0];for(let i=0;i<f.length;i++)n=add(n,cross(c.v[f[i]],c.v[f[(i+1)%f.length]]));return unit(n);}
function topology(c){
 const E=new Map();
 c.faces.forEach((f,fi)=>f.forEach((a,i)=>{const b=f[(i+1)%f.length],k=edgeKey(a,b);if(!E.has(k))E.set(k,{a,b,uses:[]});E.get(k).uses.push({fi,a,b,i});}));
 return [...E.values()];
}
function copyCage(c){return {v:c.v.map(p=>p.slice()),faces:c.faces.map(f=>f.slice())};}
function components(c,mode){
 if(mode==="face")return c.faces.map(f=>({ids:f.slice(),n:faceNormal(c,f)}));
 if(mode==="edge")return topology(c).map(e=>({ids:[e.a,e.b],n:unit(avg(e.uses.map(u=>faceNormal(c,c.faces[u.fi])))),boundary:e.uses.length===1}));
 const normals=cageNormals(c.v,c.faces);return c.v.map((p,i)=>({ids:[i],n:normals[i]}));
}
function validate(c){
 if(c.v.length>1500||c.faces.length>1500)throw Error("Prototype cage size limit (1500 vertices/faces)");
 if(c.v.some(p=>p.length!==3||p.some(x=>!Number.isFinite(x))))throw Error("Invalid cage coordinates");
 for(const f of c.faces){if(f.length<3||new Set(f).size!==f.length||f.some(i=>!Number.isInteger(i)||i<0||i>=c.v.length))throw Error("Invalid polygon");if(len(faceNormal(c,f))<.5)throw Error("Degenerate polygon");}
 for(const e of topology(c)){if(e.uses.length>2)throw Error("Nonmanifold edge");if(e.uses.length===2&&e.uses[0].a===e.uses[1].a)throw Error("Inconsistent face orientation");}
 dualCage(c);return c;
}
function moveComponent(c,mode,index,delta){const q=copyCage(c),s=components(c,mode)[index];if(!s)throw Error("Select a cage component");for(const i of s.ids)q.v[i]=add(q.v[i],delta);return validate(q);}
function pushPull(c,mode,index,amount){const s=components(c,mode)[index];if(!s||len(s.n)<.5||!Number.isFinite(amount)||Math.abs(amount)<1e-8)throw Error("Select a component with a valid normal and nonzero distance");return moveComponent(c,mode,index,mul(s.n,amount));}
function extrudeEdge(c,index,amount){
 const e=topology(c)[index];if(!e||e.uses.length!==1)throw Error("Select an open boundary edge");
 if(!Number.isFinite(amount)||Math.abs(amount)<1e-8)throw Error("Enter a nonzero extrusion distance");
 const {a,b,fi}=e.uses[0],N=faceNormal(c,c.faces[fi]),d=mul(unit(cross(unit(sub(c.v[b],c.v[a])),N)),amount),q=copyCage(c),A=q.v.length,B=A+1;
 q.v.push(add(q.v[a],d),add(q.v[b],d));q.faces.push([b,a,A,B]);validate(q);
 return {cage:q,index:topology(q).findIndex(e=>edgeKey(e.a,e.b)===edgeKey(A,B))};
}
function extrudeFace(c,index,amount){
 const f=c.faces[index];if(!f||!Number.isFinite(amount)||Math.abs(amount)<1e-8)throw Error("Select a face and enter a nonzero distance");
 const q=copyCage(c),d=mul(faceNormal(c,f),amount),cap=f.map(i=>{const j=q.v.length;q.v.push(add(q.v[i],d));return j;});
 q.faces[index]=cap;
 for(let i=0;i<f.length;i++){const j=(i+1)%f.length;q.faces.push([f[i],f[j],cap[j],cap[i]]);}
 return {cage:validate(q),index};
}
function insertLoop(c,index,fraction=.5){
 const E=topology(c),seed=E[index];if(!seed)throw Error("Select an edge in a quad strip");
 const t=clamp(fraction,.05,.95),emap=new Map(E.map(e=>[edgeKey(e.a,e.b),e])),marked=new Map(),splitFaces=new Map(),queue=[];
 function mark(a,b,t){const k=edgeKey(a,b),s=a<b?t:1-t;if(marked.has(k)){if(Math.abs(marked.get(k).t-s)>1e-7)throw Error("Twisted strip: inconsistent cut direction");return;}marked.set(k,{a:Math.min(a,b),b:Math.max(a,b),t:s});queue.push(k);}
 mark(seed.a,seed.b,t);
 while(queue.length){const k=queue.shift(),m=marked.get(k),e=emap.get(k);
  for(const u of e.uses){const f=c.faces[u.fi];if(f.length!==4)throw Error("Loop requires a continuous quad strip; triangle or n-gon encountered");
   const {i,a,b}=u,oppA=f[(i+3)%4],oppB=f[(i+2)%4],other=edgeKey(oppA,oppB),ft=a<b?m.t:1-m.t;
   if(splitFaces.has(u.fi)&&splitFaces.get(u.fi)!==k&&splitFaces.get(u.fi)!==other)throw Error("Loop crosses itself");
   if(!splitFaces.has(u.fi))splitFaces.set(u.fi,k);mark(oppA,oppB,ft);
  }
 }
 const q=copyCage(c);for(const m of marked.values()){m.id=q.v.length;q.v.push(mix(q.v[m.a],q.v[m.b],m.t));}
 q.faces=[];c.faces.forEach((f,fi)=>{if(!splitFaces.has(fi)){q.faces.push(f.slice());return;}
  const k=splitFaces.get(fi),i=f.findIndex((a,j)=>edgeKey(a,f[(j+1)%4])===k),a=f[i],b=f[(i+1)%4],cc=f[(i+2)%4],d=f[(i+3)%4],x=marked.get(k).id,y=marked.get(edgeKey(cc,d)).id;
  q.faces.push([a,x,y,d],[x,b,cc,y]);
 });
 validate(q);const inserted=new Set([...marked.values()].map(m=>m.id));return {cage:q,index:topology(q).findIndex(e=>inserted.has(e.a)&&inserted.has(e.b)),count:splitFaces.size};
}

return {cases,evaluate,refine,initial,dualCage,normalAverage,polygonCurve,topology,components,validate,moveComponent,pushPull,extrudeEdge,extrudeFace,insertLoop};
})();