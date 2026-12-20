"use strict";
importScripts("geometry.js");
const models=new Map(),refs=new Map();
self.onmessage=({data:d})=>{
 const {type,id,generation,key}=d;
 try{
  if(type==="probe"){
   const item=models.get(key);if(!item)throw Error("Evaluator not cached");
   const {m,co,controls}=item;
   const edge=d.edge,s=d.s,t=d.t,absolute=d.absolute==null?null:d.absolute;
   let r=RS.traceMedial(m,co,controls,edge,s,t,absolute);
   if(r){r.mode="Continuous geodesic ray";}else{
    const p=co.point(edge,"medial",s,absolute==null?t:Math.min(1,absolute/co.depth(edge,s)));
    if(p){const q=RS.differential(m,...p.xy);r=q?{...q,xy:p.xy,s:p.s,t:p.t,distance:p.distance,reach:co.depth(edge,s),path:p.chartPath.map(x=>m.evaluate(...x)).filter(Boolean),chartPath:p.chartPath,mode:"Approximate chart fallback",error:p.error,ambiguity:p.ambiguity,reason:"No valid normal ray at this boundary location"}:null;}
   }
   if(r&&!item.rays.has(edge)){const rays=[];for(const x of [.1,.25,.4,.55,.7,.85,.95]){const p=RS.traceMedial(m,co,controls,edge,x,1);rays.push(p?{s:x,ray:p.ray,levels:p.levels.map(l=>l.p)}:null);}item.rays.set(edge,rays);}
   self.postMessage({type,id,generation,key,result:r,rays:item.rays.get(edge)||[]});return;
  }
  if(type!=="run")return;
  const custom=d.domain==="custom",c=RS.cases.find(c=>c.id===(custom?"rectangle":d.domain));if(!c)throw Error("Unknown domain");
  const refKey=c.id+"|"+d.res;
  if(!custom&&!refs.has(refKey))refs.set(refKey,RS.reference(c,Math.max(26,d.res*2)));
  const start=performance.now(),edit=custom?{...d.edit,custom:true}:null,r=RS.run(c,d.method,d.res,d.cut,edit,custom?null:refs.get(refKey));
  const m=RS.retessellate(r.m,Math.max(30,Math.round(d.res*1.5)),r.controls),co=RS.coordinates(m),coord=RS.coordinateTests(custom?{}:c,m,co);
  models.set(key,{m,co,controls:r.controls,rays:new Map()});
  const display=x=>x?RS.displayMesh(x,d.res>=30?1:2):null;
  const packed={m:RS.serial(m),controls:r.controls,childControls:r.childControls||[],children:r.children.map(display),extension:display(r.extension),repeated:r.repeated.map(display),joined:display(r.joined),ref:r.ref?{v:r.ref.v,faces:r.ref.faces,normals:r.ref.normals,loops:RS.sourceLoops(c,32)}:null,seam:r.seam,chart:{distances:co.distances,medial:co.medialXY.map(seg=>seg.map(p=>m.evaluate(...p))).filter(seg=>seg.every(Boolean))},tests:{...r.tests,...coord},notes:r.notes,kind:r.kind,degree:r.degree,elapsed:performance.now()-start};
  self.postMessage({type,id,generation,key,result:packed});
 }catch(e){self.postMessage({type,id,generation,key,error:e.message||String(e)});}
};