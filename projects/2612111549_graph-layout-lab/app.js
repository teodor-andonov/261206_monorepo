function graphEngine(){
  const methods={
    depth:["Dependency depth","Longest path from inputs. Preserves computational order; stable input ordering within each column."],
    reverse:["Reverse depth","Longest path to an output, reversed. Aligns final deliverables at the right."],
    layered:["Sugiyama layered","Forward layers, dummy vertices for long edges, and alternating barycentre sweeps. Retains the best adjacent-layer crossing count."],
    tree:["Tree layout","One primary incoming edge per component creates a spanning forest. Other dependencies remain visible as dashed links."],
    radial:["Radial layout","Undirected shortest-path distance from the selected component. All edges retain their original direction."]
  };
  function validate(data){
    if(!data||!Array.isArray(data.nodes)||!Array.isArray(data.edges)||!data.nodes.length||data.nodes.length>100||data.edges.length>300)throw Error("Use 1–100 nodes and up to 300 edges.");
    const nodes=data.nodes.map(n=>{if(!n||typeof n.id!=="string"||!n.id.trim())throw Error("Each node needs a nonempty string id.");return {id:n.id,label:String(n.label??n.id),type:String(n.type??"component"),description:String(n.description??"")};});
    const ids=nodes.map(n=>n.id),set=new Set(ids);
    if(set.size!==ids.length)throw Error("Duplicate node IDs.");
    const pairs=new Set(),edges=data.edges.map(e=>{if(!e||!set.has(e.source)||!set.has(e.target))throw Error("Edge refers to a missing node.");const k=JSON.stringify([e.source,e.target]);if(pairs.has(k))throw Error("Duplicate edge.");pairs.add(k);return {source:e.source,target:e.target,label:String(e.label??"")};});
    const incoming=new Map(ids.map(id=>[id,[]])),outgoing=new Map(ids.map(id=>[id,[]]));
    edges.forEach(e=>{incoming.get(e.target).push(e.source);outgoing.get(e.source).push(e.target);});
    const degree=new Map(ids.map(id=>[id,incoming.get(id).length])),queue=ids.filter(id=>!degree.get(id)),order=[];
    for(let i=0;i<queue.length;i++){const id=queue[i];order.push(id);for(const child of outgoing.get(id)){degree.set(child,degree.get(child)-1);if(!degree.get(child))queue.push(child);}}
    if(order.length!==ids.length)throw Error("Computational graphs must be acyclic (a cycle was found).");
    return {nodes,edges,ids,incoming,outgoing,order,byId:new Map(nodes.map(n=>[n.id,n]))};
  }
  function demo(which){
    const nodes=[],edges=[];const n=(id,label,type="component",deps=[],description="")=>{nodes.push({id,label,type,description});deps.forEach(source=>edges.push({source,target:id}));};
    if(which==="diamond"){
      n("a","Input A","input");n("b","Input B","input");n("c","Transform A","component",["a"]);n("d","Transform B","component",["b"]);n("e","Combine","component",["c","d"]);n("f","Preview","output",["e"]);n("g","Report","output",["a","e"]);
    }else if(which==="dense"){
      for(let i=0;i<6;i++)n("i"+i,"Input "+(i+1),"input");
      for(let r=0;r<5;r++)for(let i=0;i<7;i++){
        const p=r===0?"i":"c"+(r-1)+"-",k=r===0?6:7;
        const deps=[p+(i%k),p+((i+2+r)%k)];if(r>1&&i%3===0)deps.push("i"+(i%6));
        n("c"+r+"-"+i,["Sample","Transform","Intersect","Evaluate","Assemble"][r]+" "+(i+1),"component",[...new Set(deps)]);
      }
      for(let i=0;i<4;i++)n("o"+i,"Deliverable "+(i+1),"output",["c4-"+i,"c4-"+(i+3)]);
    }else{
      n("top","Top curve","input",[],"Upper façade boundary.");
      n("bottom","Bottom curve","input",[],"Lower façade boundary.");
      n("floors","3 floors","input");n("bays","6 bays","input");n("depth","Panel depth","input");n("bands","Colour bands","input");
      n("surface","Loft surface","component",["top","bottom"]);
      n("grid","Divide surface","component",["surface","floors","bays"]);
      n("panels","18 façade panels","component",["grid","depth"]);
      n("frames","Panel frames","component",["panels"]);
      n("glazing","Glazing","component",["panels"]);
      n("measure","Panel measurements","component",["panels"]);
      n("colour","Assign colours","component",["measure","bands"]);
      n("legend","Legend","component",["bands"]);
      n("model","Façade model","output",["frames","glazing"]);
      n("schedule","Panel schedule","output",["measure"]);
      n("canvas","Analysis canvas","output",["model","colour","legend"]);
    }
    return {nodes,edges};
  }
  function ranks(g,reverse=false){
    const m=new Map(),seq=reverse?[...g.order].reverse():g.order,adj=reverse?g.outgoing:g.incoming;
    for(const id of seq)m.set(id,Math.max(0,...adj.get(id).map(x=>m.get(x)+1)));
    if(reverse){const max=Math.max(...m.values());for(const id of g.ids)m.set(id,max-m.get(id));}return m;
  }
  function layout(g,method,focus,spacing=1){
    const w=168,h=48,dx=242*spacing,dy=78*spacing,positions=new Map(),routes=[],primary=new Map();
    const rank=ranks(g,method==="reverse");
    function placeLayers(layers){const max=Math.max(...layers.map(l=>l.length));layers.forEach((l,r)=>l.forEach((id,i)=>positions.set(id,{x:r*dx,y:(i-(l.length-1)/2)*dy})));return max;}
    const layers=Array.from({length:Math.max(...rank.values())+1},()=>[]);
    g.ids.forEach(id=>layers[rank.get(id)].push(id));
    if(method==="layered"){
      const segmentCount=g.edges.reduce((s,e)=>s+rank.get(e.target)-rank.get(e.source),0);if(segmentCount>2500){const fallback=layout(g,"depth",focus,spacing);fallback.warning="Layered layout exceeds the 2,500 segment safety limit; showing dependency depth instead.";return fallback;}
      const chains=g.edges.map((e,i)=>{const chain=[e.source];for(let r=rank.get(e.source)+1;r<rank.get(e.target);r++){const id=Symbol("dummy");layers[r].push(id);chain.push(id);}chain.push(e.target);return chain;});
      const prev=new Map(),next=new Map(),segments=[];
      for(const chain of chains)for(let i=1;i<chain.length;i++){const a=chain[i-1],b=chain[i];if(!next.has(a))next.set(a,[]);if(!prev.has(b))prev.set(b,[]);next.get(a).push(b);prev.get(b).push(a);segments.push([a,b]);}
      const index=()=>new Map(layers.flatMap(l=>l.map((id,i)=>[id,i])));
      function score(){const p=index();let c=0;for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){const [a,b]=segments[i],[x,y]=segments[j];if(a===x||b===y)continue;if(layerOf.get(a)===layerOf.get(x)&&(p.get(a)-p.get(x))*(p.get(b)-p.get(y))<0)c++;}return c;}
      const layerOf=new Map(layers.flatMap((l,r)=>l.map(id=>[id,r])));
      let best=layers.map(l=>[...l]),bestScore=score();
      for(let pass=0;pass<12;pass++){
        const forward=pass%2===0,adj=forward?prev:next;
        for(let k=1;k<layers.length;k++){const r=forward?k:layers.length-1-k,p=index();const mean=id=>{const a=adj.get(id)||[];return a.length?a.reduce((s,x)=>s+p.get(x),0)/a.length:p.get(id);};layers[r].sort((a,b)=>mean(a)-mean(b)||p.get(a)-p.get(b));}
        const s=score();if(s<bestScore){bestScore=s;best=layers.map(l=>[...l]);}
      }
      placeLayers(best);
      g.edges.forEach((e,i)=>routes.push({edge:e,points:chains[i].map(id=>positions.get(id)),cross:false}));
      for(const key of positions.keys())if(typeof key==="symbol")positions.delete(key);
    }else if(method==="tree"){
      const children=new Map(g.ids.map(id=>[id,[]]));
      for(const id of g.order){const parents=[...g.incoming.get(id)].sort((a,b)=>rank.get(b)-rank.get(a));if(parents.length){primary.set(id,parents[0]);children.get(parents[0]).push(id);}}
      let row=0;function visit(id,d){const ch=children.get(id);let y;if(ch.length){ch.forEach(c=>visit(c,d+1));y=(positions.get(ch[0]).y+positions.get(ch.at(-1)).y)/2;}else{y=row*dy;row++;}positions.set(id,{x:d*dx,y});}
      g.ids.filter(id=>!primary.has(id)).forEach(id=>{visit(id,0);row+=0.5;});
    }else if(method==="radial"){
      const dist=new Map([[focus,0]]),queue=[focus];for(let i=0;i<queue.length;i++){const id=queue[i];for(const v of [...g.incoming.get(id),...g.outgoing.get(id)])if(!dist.has(v)){dist.set(v,dist.get(id)+1);queue.push(v);}}
      const rings=Array.from({length:Math.max(...dist.values())+1},()=>[]);queue.forEach(id=>rings[dist.get(id)].push(id));const disconnected=g.ids.filter(id=>!dist.has(id));if(disconnected.length)rings.push(disconnected);
      let radius=0;for(let r=0;r<rings.length;r++){const ring=rings[r];if(!r){positions.set(focus,{x:0,y:0});continue;}radius=Math.max(radius+180*spacing,ring.length*200*spacing/(2*Math.PI));ring.forEach((id,i)=>{const a=-Math.PI/2+2*Math.PI*i/ring.length;positions.set(id,{x:radius*Math.cos(a),y:radius*Math.sin(a)});});}
    }else placeLayers(layers);
    if(method!=="layered")g.edges.forEach(e=>routes.push({edge:e,points:[positions.get(e.source),positions.get(e.target)],cross:method==="tree"&&primary.get(e.target)!==e.source}));
    function port(a,b){const x=b.x-a.x,y=b.y-a.y,t=Math.min((w/2)/Math.max(Math.abs(x),1e-9),(h/2)/Math.max(Math.abs(y),1e-9));return {x:a.x+x*t,y:a.y+y*t};}
    for(const r of routes){const p=r.points.slice();p[0]=port(p[0],p[1]);p[p.length-1]=port(p.at(-1),p.at(-2));r.points=p;}
    const p=[...positions.values()],bounds={x:Math.min(...p.map(p=>p.x))-w/2-32,y:Math.min(...p.map(p=>p.y))-h/2-32};bounds.width=Math.max(...p.map(p=>p.x))+w/2+32-bounds.x;bounds.height=Math.max(...p.map(p=>p.y))+h/2+32-bounds.y;
    const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    let crossings=0,length=0;
    for(let i=0;i<routes.length;i++){const a=routes[i];for(let s=1;s<a.points.length;s++)length+=Math.hypot(a.points[s].x-a.points[s-1].x,a.points[s].y-a.points[s-1].y);
      for(let j=i+1;j<routes.length;j++){const b=routes[j];if([a.edge.source,a.edge.target].some(id=>id===b.edge.source||id===b.edge.target))continue;for(let s=1;s<a.points.length;s++)for(let t=1;t<b.points.length;t++){const p=a.points[s-1],q=a.points[s],r=b.points[t-1],v=b.points[t];if(cross(p,q,r)*cross(p,q,v)<-1e-7&&cross(r,v,p)*cross(r,v,q)<-1e-7)crossings++;}}
    }
    return {positions,routes,bounds,w,h,rank,crossings,length:Math.round(length)};
  }
  return {methods,validate,demo,layout};
}
(function browser(){
const {methods,validate,demo,layout}=graphEngine(),$=id=>document.getElementById(id),svg=$("graph"),NS="http://www.w3.org/2000/svg";
let data=demo("facade"),g=validate(data),method="depth",selected="panels",spacing=1,mode="single",focusOnly=false,view=null,rendered=null,drag=null,ignoreClick=false;
function el(name,attrs={},text){const e=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
function html(name,text,cls){const e=document.createElement(name);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function closure(id,adj){const result=new Set(),stack=[id];while(stack.length){for(const v of adj.get(stack.pop())||[])if(!result.has(v)){result.add(v);stack.push(v);}}return result;}
function choose(id){selected=id;render(method==="radial"||focusOnly); }
function draw(target,l,interactive=true){
  target.replaceChildren();
  const key=target.id||"mini"+target.dataset.method,defs=el("defs"),marker=el("marker",{id:key+"-arrow",viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:6,markerHeight:6,orient:"auto-start-reverse"});marker.append(el("path",{d:"M0 0L10 5L0 10z",fill:"context-stroke"}));defs.append(marker);target.append(defs);
  const upstream=closure(selected,g.incoming),downstream=closure(selected,g.outgoing),relevant=new Set([selected,...upstream,...downstream]);
  const edgeLayer=el("g"),nodeLayer=el("g");
  for(const r of l.routes){const {edge,points,cross}=r,active=relevant.has(edge.source)&&relevant.has(edge.target),direct=edge.source===selected||edge.target===selected;if(focusOnly&&!active)continue;
    const p=el("polyline",{points:points.map(p=>p.x+","+p.y).join(" "),class:"edge "+(cross?"secondary ":"")+(direct?"direct":active?"related":"muted"),"marker-end":"url(#"+key+"-arrow)"});p.append(el("title",{},g.byId.get(edge.source).label+" → "+g.byId.get(edge.target).label));edgeLayer.append(p);
  }
  for(const n of g.nodes){if(focusOnly&&!relevant.has(n.id))continue;const p=l.positions.get(n.id),group=el("g",{transform:"translate("+p.x+" "+p.y+")",class:"node "+(n.id===selected?"selected":relevant.has(n.id)?"":"muted"),role:"button",tabindex:interactive?0:-1,"aria-label":n.label});
    group.append(el("rect",{x:-l.w/2,y:-l.h/2,width:l.w,height:l.h,rx:6,class:"node-bg"}),el("rect",{x:-l.w/2+8,y:-8,width:4,height:16,rx:2,class:"kind "+(n.type==="input"?"input":n.type==="output"?"output":"component")}),el("text",{x:-l.w/2+20,y:-2,class:"node-label"},n.label.length>22?n.label.slice(0,21)+"…":n.label),el("text",{x:-l.w/2+20,y:13,class:"node-type"},n.type.toUpperCase()),el("title",{},n.label));
    if(interactive){group.addEventListener("click",e=>{e.stopPropagation();if(!ignoreClick)choose(n.id);});group.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(n.id);}});}
    nodeLayer.append(group);
  }
  target.append(edgeLayer,nodeLayer);
}
function applyView(){svg.setAttribute("viewBox",[view.x,view.y,view.width,view.height].join(" "));}
function fit(){if(!rendered)return;const b=rendered.bounds,rect=svg.getBoundingClientRect(),ratio=Math.max(.1,rect.width/Math.max(1,rect.height));let width=Math.max(b.width,b.height*ratio),height=width/ratio;view={x:b.x+(b.width-width)/2,y:b.y+(b.height-height)/2,width,height};applyView();}
function inspector(){const n=g.byId.get(selected);$("nodeTitle").textContent=n.label;$("nodeMeta").textContent=n.type+" · "+n.id;$("nodeDescription").textContent=n.description||"No description.";$("search").value="";const list=(id,items)=>{const host=$(id);host.replaceChildren();if(!items.length)host.append(html("span","None","quiet"));for(const v of items){const b=html("button",g.byId.get(v).label,"link");b.onclick=()=>choose(v);host.append(b);}};list("inputs",g.incoming.get(selected));list("outputs",g.outgoing.get(selected));list("allNodes",g.ids);$("upCount").textContent=closure(selected,g.incoming).size;$("downCount").textContent=closure(selected,g.outgoing).size;}
function render(reset=true){
  $("methodNote").textContent=methods[method][1];$("single").hidden=mode!=="single";$("compare").hidden=mode!=="compare";
  if(mode==="single"){
    rendered=layout(g,method,selected,spacing);if(rendered.warning)$("methodNote").textContent=rendered.warning;draw(svg,rendered);
    if(reset||!view)fit();else applyView();
    $("stats").textContent=g.nodes.length+" nodes · "+g.edges.length+" edges · "+rendered.crossings+" crossings · "+Math.round(rendered.length/100)*100+" px wire length";
  }else{
    const host=$("compare");host.replaceChildren();
    for(const [k,v] of Object.entries(methods)){const l=layout(g,k,selected,spacing),card=html("section",undefined,"comparison"),head=html("button",v[0],"comparison-title");head.onclick=()=>{method=k;$("method").value=k;mode="single";$("mode").value=mode;render();};const mini=el("svg",{viewBox:[l.bounds.x,l.bounds.y,l.bounds.width,l.bounds.height].join(" "),class:"mini","aria-label":v[0]});mini.dataset.method=k;draw(mini,l);card.append(head,mini,html("small",l.crossings+" crossings · "+Math.round(l.length/100)*100+" px wire length"),html("p",l.warning||v[1],"quiet"));host.append(card);}
    $("stats").textContent=g.nodes.length+" nodes · "+g.edges.length+" edges";
  }inspector();
}
function load(next){const validated=validate(next);data=next;g=validated;selected=g.ids.includes("panels")?"panels":g.ids[0];$("status").textContent="";render();}
for(const [k,v] of Object.entries(methods)){const option=html("option",v[0]);option.value=k;$("method").append(option);}
$("method").onchange=e=>{method=e.target.value;render();};$("demo").onchange=e=>load(demo(e.target.value));$("mode").onchange=e=>{mode=e.target.value;render();};$("spacing").oninput=e=>{spacing=Number(e.target.value);render();};$("focus").onchange=e=>{focusOnly=e.target.checked;render();};$("fit").onclick=fit;
$("search").oninput=e=>{const value=e.target.value.toLowerCase();for(const b of $("allNodes").children)b.hidden=!b.textContent.toLowerCase().includes(value);};
svg.addEventListener("wheel",e=>{e.preventDefault();if(!view)return;const rect=svg.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height,f=Math.exp(Math.max(-.6,Math.min(.6,e.deltaY*.0015)));if(view.width*f<120||view.width*f>1e5)return;view={x:view.x+view.width*x*(1-f),y:view.y+view.height*y*(1-f),width:view.width*f,height:view.height*f};applyView();},{passive:false});
svg.addEventListener("pointerdown",e=>{if(e.button!==0||e.target.closest(".node"))return;drag={x:e.clientX,y:e.clientY,view:{...view}};svg.setPointerCapture(e.pointerId);});
svg.addEventListener("pointermove",e=>{if(!drag)return;const r=svg.getBoundingClientRect();view={...drag.view,x:drag.view.x-(e.clientX-drag.x)*drag.view.width/r.width,y:drag.view.y-(e.clientY-drag.y)*drag.view.height/r.height};applyView();});
for(const event of ["pointerup","pointercancel"])svg.addEventListener(event,()=>{drag=null;});
const palette=$("palette"),actions=[["Fit graph",fit],["Import graph JSON",()=>$("file").click()],["Export graph JSON",()=>{const a=html("a");a.href=URL.createObjectURL(new Blob([JSON.stringify({nodes:g.nodes,edges:g.edges},null,2)],{type:"application/json"}));a.download="graph.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}],["Compare all layouts",()=>{mode="compare";$("mode").value=mode;render();}],...Object.entries(methods).map(([k,v])=>[v[0],()=>{method=k;mode="single";$("method").value=k;$("mode").value=mode;render();}])];
function commands(){const term=$("commandSearch").value.toLowerCase(),host=$("commands");host.replaceChildren();for(const [name,fn] of actions){if(!name.toLowerCase().includes(term))continue;const b=html("button",name,"link");b.onclick=()=>{palette.close();fn();};host.append(b);}}
function openPalette(){$("commandSearch").value="";commands();palette.showModal();$("commandSearch").focus();}
$("paletteButton").onclick=openPalette;$("commandSearch").oninput=commands;document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if(palette.open)palette.close();else openPalette();}});
$("file").onchange=async e=>{try{const file=e.target.files[0];if(file){load(JSON.parse(await file.text()));$("demo").value="custom";}}catch(err){$("status").textContent=err.message;}finally{e.target.value="";}};
new ResizeObserver(()=>{if(mode==="single")fit();}).observe(svg);render();
})();