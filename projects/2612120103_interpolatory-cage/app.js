"use strict";
(function app(){
 const $=id=>document.getElementById(id),{add,sub,mul,dot,cross,unit,len,avg}=RS;
 const canvas=$("canvas"),ctx=canvas.getContext("2d");let model=Cage.demo("sphere"),result=null,edit=false,vertex=0,edge=0,undo=[],yaw=-.6,pitch=.48,zoom=1,center=[0,0,0],radius=1,worker=new Worker("worker.js"),seq=0,pending=false,dirty=false,timer=0,drag=null,hits=[],edgeHits=[],handles=[],raf=0,pick="vertex",selected=new Set([0]),lastMs=0;
 function options(el,items){el.replaceChildren(...items.map(([v,t])=>{let o=document.createElement("option");o.value=v;o.textContent=t;return o}));}
 function topology(){return Cage.topology(model);}
 function selectionUI(){
  const n=selected.size,es=pick==="edge"?[...selected].map(i=>topology()[i]).filter(Boolean):[],seams=es.filter(e=>e.faces.length===2);
  $("selection").textContent=n+" "+pick+(n===1?"":"s");$("edgeActions").hidden=pick!=="edge";
  for(const [id,items,prop,value] of [["straight",es,"straight",true],["curved",es,"straight",false],["g0",seams,"sharp",true],["g1",seams,"sharp",false]]){
   $(id).disabled=!items.length;$(id).classList.toggle("active",items.length>0&&items.every(e=>!!e[prop]===value));
  }
  $("pickvertex").classList.toggle("active",pick==="vertex");$("pickedge").classList.toggle("active",pick==="edge");
 }
 function setPick(p){pick=p;selected=new Set([p==="vertex"?vertex:edge]);sync();drawSoon();}
 function selectItem(i,multi=false){if(multi){if(selected.has(i))selected.delete(i);else selected.add(i);}else selected=new Set([i]);if(pick==="vertex")vertex=selected.has(i)?i:([...selected].at(-1)??i);else edge=selected.has(i)?i:([...selected].at(-1)??i);sync();drawSoon();if(result)report(lastMs);}
 function applyEdge(prop,value){if(pick!=="edge"||!selected.size)return;const es=[...selected].map(i=>topology()[i]).filter(e=>e&&(prop!=="sharp"||e.faces.length===2));if(!es.length)return;remember();for(const e of es)model[prop][e.key]=value;sync();changed();}
 function sync(){
  vertex=Math.min(vertex,model.v.length-1);edge=Math.min(edge,Math.max(0,topology().length-1));
  options($("vertex"),model.v.map((_,i)=>[i,"Vertex "+(i+1)]));$("vertex").value=vertex;
  options($("edge"),topology().map((e,i)=>[i,(e.a+1)+" – "+(e.b+1)+(e.straight?" · straight":" · curved")+(e.faces.length===2?(e.sharp?" · sharp":" · smooth"):"")]));$("edge").value=edge;
  const e=topology()[edge];$("continuity").disabled=e?.faces.length!==2;$("continuity").value=e?.sharp?"sharp":"smooth";$("edgeShape").disabled=!e;$("edgeShape").value=e?.straight?"straight":"curved";
  ["x","y","z"].forEach((a,i)=>$(a).value=Number(model.v[vertex][i].toFixed(5)));$("undo").disabled=!undo.length;selectionUI();
 }
 function remember(){undo.push(JSON.stringify(model));if(undo.length>50)undo.shift();}
 function changed(){model.reference=null;dirty=true;clearTimeout(timer);timer=setTimeout(build,45);drawSoon();}
 function build(){
  if(pending){dirty=true;return;}dirty=false;pending=true;const id=++seq;$("status").textContent="Building…";worker.postMessage({id,model,res:+$("res").value});
 }
 worker.onmessage=({data:d})=>{pending=false;if(d.id===seq&&!dirty){if(d.error){result=null;$("errors").textContent=d.error;$("warnings").textContent="";$("metrics").replaceChildren();$("patches").replaceChildren();$("status").textContent="Build failed";}else{result=d.result;report(d.ms);}drawSoon();}if(dirty)build();};
 worker.onerror=e=>{pending=false;$("status").textContent="Worker error: "+e.message;};
 function report(ms){
  lastMs=ms;let m=result.metrics;$("status").textContent=model.v.length+" vertices · "+result.edges.length+" edges · "+m.valid+"/"+m.total+" faces · "+ms.toFixed(0)+" ms";
  const format=x=>x===null?"—":x.toFixed(4),rows=[["Valid faces",m.valid+" / "+m.total],["Boundary residual (pre-snap)",format(m.boundaryError)],["Boundary normal max",format(m.normalError)+"°"],["Smooth seam normal max",format(m.seamError)+"°"],["Analytic radial max (samples)",m.referenceError===null?"—":format(m.referenceError)+"%"]];
  if(m.polylineTangentError!=null)rows.push(["Polyline tangent max",format(m.polylineTangentError)+"°"]);if(m.boundaryTangentError!=null)rows.push(["Boundary chain tangent max",format(m.boundaryTangentError)+"°"]);if(m.creaseError!==null)rows.push(["Crease chain tangent max",format(m.creaseError)+"°"]);const r=result.edges[edge];if(r?.radii)rows.push(["Selected edge radii",r.radii.map(x=>x===null?"line":format(x)).join(" / ")]);
  $("metrics").replaceChildren(...rows.map(([name,value])=>{const a=document.createElement("div"),s=document.createElement("span"),b=document.createElement("b");a.className="metric";s.textContent=name;b.textContent=value;a.append(s,b);return a}));
  $("errors").textContent=result.errors.join("\n");$("warnings").textContent=(result.warnings||[]).join("\n");$("patches").replaceChildren(...result.patches.map(p=>{let el=document.createElement("div");el.className="patch";el.textContent="Face "+(p.face+1)+" · "+p.kind+(p.kind.includes("fallback")?" (approximate)":"");return el}));
 }
 function fit(){center=avg(model.v);radius=Math.max(.001,...model.v.map(v=>len(sub(v,center))));zoom=1;drawSoon();}
 function mode(on){edit=on;$("edit").classList.toggle("active",edit);$("model").classList.toggle("active",!edit);$("editpanel").hidden=!edit;$("editbar").hidden=!edit;if(edit){$("cage").checked=true;$("normals").checked=true;sync();}drawSoon();}
 function load(){model=Cage.demo($("demo").value);undo=[];vertex=edge=0;selected=new Set([0]);result=null;fit();sync();dirty=true;build();}
 function drawSoon(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()});}
 function camera(){
  let right=[Math.cos(yaw),Math.sin(yaw),0],front=[-Math.sin(yaw)*Math.cos(pitch),Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch)],up=unit(cross(right,front));
  let s=Math.min(canvas.clientWidth,canvas.clientHeight)*.39*zoom/radius;
  return {right,front,up,s,project:p=>{const q=sub(p,center);return [canvas.clientWidth/2+s*dot(q,right),canvas.clientHeight/2-s*dot(q,up),dot(q,front)]}};
 }
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;const dpr=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const cam=camera(),P=cam.project,css=getComputedStyle(document.body),light=css.getPropertyValue("--bg").trim()==="#f4f4f4",cageColor=light?"#343434":"#f0f0f0";hits=[];edgeHits=[];handles=[];
  const line=(points,col,width=1,dashed=false)=>{if(points.length<2)return;ctx.beginPath();points.forEach((p,i)=>{const q=P(p);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])});ctx.strokeStyle=col;ctx.lineWidth=width;ctx.setLineDash(dashed?[5,4]:[]);ctx.stroke();ctx.setLineDash([]);};
  const marker=(p,col,r=4)=>{let q=P(p);ctx.beginPath();ctx.arc(q[0],q[1],r,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();return q};
  if(result&&$("surface").checked){const tris=[];for(const patch of result.patches)for(const f of patch.faces){const ps=f.map(i=>P(patch.v[i])),n=unit(avg(f.map(i=>patch.normals[i])));tris.push({ps,n,ns:f.map(i=>patch.normals[i]),z:ps.reduce((s,p)=>s+p[2],0)/3});}tris.sort((a,b)=>a.z-b.z);
   for(const {ps,n,ns} of tris){let d=Math.abs(dot(n,cam.front)),side=dot(n,unit(add(cam.up,mul(cam.right,-.5)))),tone=$("shade").value==="zebra"?(Math.sin(20*side+3*d)>0?216:43):Math.round(76+138*(.35*d+.65*Math.max(0,.5+.5*side)));ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();const rgb=t=>"rgb("+t+","+t+","+Math.min(255,t+4)+")";let fill=rgb(tone);if($("shade").value==="studio"){const L=ns.map(n=>Math.round(76+138*(.35*Math.abs(dot(n,cam.front))+.65*Math.max(0,.5+.5*dot(n,unit(add(cam.up,mul(cam.right,-.5))))))));const [a,b,c]=ps,dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;if(Math.abs(det)>.001){const gx=((L[1]-L[0])*ey-(L[2]-L[0])*dy)/det,gy=(dx*(L[2]-L[0])-ex*(L[1]-L[0]))/det,gg=gx*gx+gy*gy,lo=Math.min(...L),hi=Math.max(...L);if(gg>1e-8&&hi>lo){const g=ctx.createLinearGradient(a[0]+gx*(lo-L[0])/gg,a[1]+gy*(lo-L[0])/gg,a[0]+gx*(hi-L[0])/gg,a[1]+gy*(hi-L[0])/gg);g.addColorStop(0,rgb(lo));g.addColorStop(1,rgb(hi));fill=g;}}}ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=$("wire").checked?"#555":fill;ctx.lineWidth=$("wire").checked?.55:.7;ctx.stroke();}
  }
  if($("edges").checked&&result)for(const e of result.edges)line(e.p,e.error?"#e57a63":edit&&pick==="edge"&&selected.has(topology().findIndex(t=>t.key===e.key))?"#f1b663":e.sharp?"#e6a66c":"#73b8d3",edit&&pick==="edge"&&selected.has(topology().findIndex(t=>t.key===e.key))?3:1.8);
  if($("cage").checked||edit){for(const [i,e] of topology().entries()){const chosen=edit&&pick==="edge"&&selected.has(i);line([model.v[e.a],model.v[e.b]],chosen?"#e9b052":cageColor,chosen?3:1.2,true);const curve=result?.edges.find(q=>q.key===e.key)?.p||[];edgeHits.push({i,paths:[[P(model.v[e.a]),P(model.v[e.b])],curve.map(P)]});}for(let i=0;i<model.v.length;i++){const chosen=edit&&pick==="vertex"&&selected.has(i),col=chosen?"#e9b052":cageColor;let q=marker(model.v[i],col,chosen?5.5:3.6);hits.push({i,x:q[0],y:q[1],z:q[2]});}}
  if($("normals").checked&&result)for(const {i,n} of result.normals){const p=model.v[i];if(p)line([p,add(p,mul(n,radius*.23))],"#e9c544",2);}
  if(edit&&pick==="vertex"&&selected.size===1){const p=model.v[vertex],o=P(p),axes=[[1,0,0],[0,1,0],[0,0,1]],colors=["#e16e69","#70c78d","#78a9e8"];axes.forEach((axis,i)=>{const q=add(p,mul(axis,43/cam.s)),e=P(q);line([p,q],colors[i],2.5);marker(q,colors[i],4.5);if(Math.hypot(e[0]-o[0],e[1]-o[1])>8)handles.push({axis:i,x:e[0],y:e[1],dx:e[0]-o[0],dy:e[1]-o[1],s:cam.s});});}
 }
 function point(e){let r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
 canvas.onpointerdown=e=>{const [x,y]=point(e);canvas.setPointerCapture(e.pointerId);if(edit){let h=handles.find(h=>Math.hypot(h.x-x,h.y-y)<13);if(h){remember();drag={type:"axis",h,start:model.v[vertex].slice(),x,y};return;}let hit;if(pick==="vertex"){hit=hits.filter(h=>Math.hypot(h.x-x,h.y-y)<12).sort((a,b)=>b.z-a.z)[0];}else{const candidates=[];for(const item of edgeHits)for(const path of item.paths)for(let j=1;j<path.length;j++){const a=path[j-1],b=path[j],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);if(d<12)candidates.push({i:item.i,d,z:a[2]+t*(b[2]-a[2])});}hit=candidates.sort((a,b)=>Math.abs(a.d-b.d)<2?b.z-a.z:a.d-b.d)[0];}if(hit){selectItem(hit.i,e.shiftKey||$("multi").checked);return;}}drag={type:"orbit",x,y,yaw,pitch};};
 canvas.onpointermove=e=>{if(!drag)return;const [x,y]=point(e),dx=x-drag.x,dy=y-drag.y;if(drag.type==="orbit"){yaw=drag.yaw+dx*.009;pitch=Math.max(-1.5,Math.min(1.5,drag.pitch+dy*.009));drawSoon();}else{const h=drag.h;const delta=(dx*h.dx+dy*h.dy)/(h.dx*h.dx+h.dy*h.dy)*43/h.s;model.v[vertex]=drag.start.slice();model.v[vertex][h.axis]+=delta;sync();changed();}};
 canvas.onpointerup=canvas.onpointercancel=()=>{if(drag?.type==="axis"){clearTimeout(timer);build();}drag=null;};
 canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.15,Math.min(12,zoom*Math.exp(-e.deltaY*.001)));drawSoon();};
 $("demo").onchange=load;$("reset").onclick=load;$("fit").onclick=fit;$("model").onclick=()=>mode(false);$("edit").onclick=()=>mode(true);$("res").onchange=()=>{dirty=true;build()};
 for(const id of ["surface","cage","normals","edges","wire","shade"])$(id).onchange=drawSoon;
 $("vertex").onchange=()=>{vertex=+$("vertex").value;setPick("vertex")};$("edge").onchange=()=>{edge=+$("edge").value;setPick("edge")};$("pickvertex").onclick=()=>setPick("vertex");$("pickedge").onclick=()=>setPick("edge");$("g0").onclick=()=>applyEdge("sharp",true);$("g1").onclick=()=>applyEdge("sharp",false);$("straight").onclick=()=>applyEdge("straight",true);$("curved").onclick=()=>applyEdge("straight",false);$("edgeShape").onchange=()=>{const value=$("edgeShape").value==="straight";if(pick!=="edge")setPick("edge");applyEdge("straight",value)};
 $("continuity").onchange=()=>{const value=$("continuity").value==="sharp";if(pick!=="edge")setPick("edge");applyEdge("sharp",value)};
 for(const [i,a] of ["x","y","z"].entries())$(a).onchange=()=>{const v=Number($(a).value);if(!Number.isFinite(v)||$(a).value==="")return;remember();model.v[vertex][i]=v;sync();changed()};
 $("undo").onclick=()=>{if(!undo.length)return;model=JSON.parse(undo.pop());sync();dirty=true;build();drawSoon()};
 new ResizeObserver(drawSoon).observe(canvas);window.addEventListener("testlab:themechange",drawSoon);load();
})();
