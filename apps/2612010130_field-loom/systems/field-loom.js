(function(){
'use strict';
FieldLab.register({id:'field-loom',title:'Field Loom',format:'field-loom@1',notes:[["Principle","A two-dimensional direction field assigns an orientation to every location. Radial sources align the field towards or away from their centres; vortex sources turn it tangentially. A base orientation, source strength, distance-dependent influence and twist blend into one continuous direction field."],["Two orthogonal families","Orientations have no inherent forward direction. They are averaged in double-angle space to avoid sign flips. The second family rotates the local direction by 90°. Orthogonality is local, not a claim that every crossing is exactly perpendicular after numerical sampling."],["Streamline tracing","Seed points are shuffled deterministically, then traced in both directions with midpoint integration. A spatial exclusion grid prevents new curves from crowding existing ones; traces stop at the frame, near an existing curve or when they loop back. Spacing controls the approximate density, not a mathematically exact offset."],["Use","Drag a source to reshape the drawing. Change radius, strength and twist to explore competing directions. Double-click to add a source. Export SVG or DXF for design work. This is a generative line-field sketch, not structural analysis."]],mount(root,api){
root.innerHTML="<aside>\n<div class=\"section\"><div class=\"heading\">Field composition</div><div class=\"row\"><label for=\"preset\">Study</label><select id=\"preset\"><option value=\"loom\">Interference</option><option value=\"vortices\">Vortex pair</option><option value=\"radial\">Radial garden</option><option value=\"linear\">Linear drift</option><option value=\"custom\">Custom</option></select></div>\n<div id=\"globalControls\" class=\"section\"></div><label class=\"row\">Cross field <input id=\"cross\" type=\"checkbox\" checked></label></div><hr>\n<div class=\"section\"><div class=\"heading\">Field sources <span id=\"sourceCount\"></span></div><div class=\"source-buttons\" id=\"sourceButtons\"></div><div id=\"sourceControls\" class=\"section\"><div class=\"row\"><label for=\"mode\">Type</label><select id=\"mode\"><option value=\"vortex\">Vortex</option><option value=\"radial\">Radial</option></select></div><div id=\"localControls\" class=\"section\"></div></div><small>Drag a source on the drawing. Double-click empty space to add one.</small></div><hr>\n<div class=\"section\"><div class=\"heading\">Drawing</div><label class=\"row\">Source handles <input id=\"handles\" type=\"checkbox\" checked></label><label class=\"row\">Frame <input id=\"frame\" type=\"checkbox\" checked></label><div class=\"row\"><label for=\"seed\">Seed</label><input id=\"seed\" type=\"number\" min=\"0\" max=\"2147483647\" value=\"42\" style=\"width:92px\"></div></div>\n<div class=\"notice\" id=\"notice\" aria-live=\"polite\"></div>\n</aside><section class=\"work\"><div class=\"workhead\"><span>Plan / 960 × 640</span><span class=\"chip\">Orthogonal line field</span></div><div class=\"stage\"><svg id=\"drawing\" viewBox=\"0 0 960 640\" role=\"img\" aria-label=\"Interactive streamline pattern\"><rect id=\"border\" x=\"12\" y=\"12\" width=\"936\" height=\"616\" fill=\"none\" stroke=\"var(--line)\" stroke-width=\".8\"/><g id=\"warp\" class=\"geometry warp\"></g><g id=\"weft\" class=\"geometry weft\"></g><g id=\"sourceLayer\"></g></svg></div><div class=\"workfoot\"><small id=\"stats\" aria-live=\"polite\">Generating…</small><small>Warp / weft · SVG + DXF</small></div></section>";

'use strict';
const generate=function generate(s){
 const W=960,H=640,spacing=s.spacing,step=Math.min(3,spacing/4),R=spacing*.78;
 const inside=p=>p[0]>=12&&p[0]<=W-12&&p[1]>=12&&p[1]<=H-12;
 function vector(p,f,prev){
  let x=.42*Math.cos(2*s.angle*Math.PI/180),y=.42*Math.sin(2*s.angle*Math.PI/180);
  for(const a of s.sources){let dx=p[0]-a.x,dy=p[1]-a.y,dist=Math.hypot(dx,dy),ang=Math.atan2(dy,dx)+(a.mode==='vortex'?Math.PI/2:0)+s.twist*Math.PI/180*Math.exp(-dist/a.radius);
   let w=a.power*Math.exp(-dist*dist/(2*a.radius*a.radius))*Math.min(1,dist/12); x+=w*Math.cos(2*ang);y+=w*Math.sin(2*ang);}
  if(Math.hypot(x,y)<.035)return null;
  let t=.5*Math.atan2(y,x)+f*Math.PI/2; let u=[Math.cos(t),Math.sin(t)];
  if(prev&&u[0]*prev[0]+u[1]*prev[1]<0)u=[-u[0],-u[1]];
  return u;
 }
 function family(f){
  const cells=new Map(), lines=[], key=(x,y)=>x+','+y;
  function near(p){let ix=Math.floor(p[0]/R),iy=Math.floor(p[1]/R);
   for(let x=ix-1;x<=ix+1;x++)for(let y=iy-1;y<=iy+1;y++)for(const q of cells.get(key(x,y))||[])if((q[0]-p[0])**2+(q[1]-p[1])**2<R*R)return true; return false;}
  function add(p){let k=key(Math.floor(p[0]/R),Math.floor(p[1]/R));if(!cells.has(k))cells.set(k,[]);cells.get(k).push(p);}
  function trace(seed,sign){let pts=[],p=seed,dir=vector(p,f);if(!dir)return pts;dir=dir.map(v=>v*sign);
   for(let i=0;i<720;i++){let u=vector(p,f,dir);if(!u)break;let mid=[p[0]+u[0]*step/2,p[1]+u[1]*step/2],v=vector(mid,f,u);if(!v)break;let q=[p[0]+v[0]*step,p[1]+v[1]*step];
    if(!inside(q)||near(q))break;
    if(i>18&&i%4===0){let hit=false;for(let j=0;j<pts.length-12;j+=3)if(Math.hypot(q[0]-pts[j][0],q[1]-pts[j][1])<step*1.5){hit=true;break;}if(hit)break;}
    pts.push(q);p=q;dir=v;
   }return pts;
  }
  const seeds=[];for(let y=16;y<H-12;y+=spacing*.8)for(let x=16;x<W-12;x+=spacing*.8)seeds.push([x,y]);
  // Stable seeded shuffle distributes short termination fragments across the domain.
  let rand=(s.seed+f*7919)>>>0;for(let i=seeds.length-1;i>0;i--){rand=(Math.imul(rand,1664525)+1013904223)>>>0;let j=rand%(i+1);[seeds[i],seeds[j]]=[seeds[j],seeds[i]];}
  for(const p of seeds){if(near(p))continue;let l=trace(p,-1).reverse().concat([p],trace(p,1));if(l.length<8)continue;lines.push(l);for(const q of l)add(q);}
  return lines;
 }
 return [family(0),s.cross?family(1):[]];
};
const initial={"spacing":18,"angle":8,"twist":26,"seed":42,"cross":true,"sources":[{"x":260,"y":235,"radius":185,"power":1.8,"mode":"vortex"},{"x":675,"y":365,"radius":205,"power":1.65,"mode":"radial"},{"x":570,"y":105,"radius":130,"power":1.15,"mode":"vortex"}]};
const clone=o=>JSON.parse(JSON.stringify(o)), $=id=>root.querySelector('#'+id), ns='http://www.w3.org/2000/svg';
const presets={loom:initial,vortices:{...initial,spacing:16,angle:0,twist:0,sources:[{x:310,y:320,radius:210,power:2,mode:'vortex'},{x:650,y:320,radius:210,power:2,mode:'vortex'}]},radial:{...initial,spacing:22,angle:90,twist:16,sources:[{x:240,y:170,radius:150,power:2,mode:'radial'},{x:710,y:180,radius:160,power:2,mode:'radial'},{x:480,y:480,radius:190,power:2.2,mode:'radial'}]},linear:{...initial,spacing:20,angle:0,twist:45,sources:[{x:480,y:320,radius:240,power:.8,mode:'vortex'}]}};
let state=clone(initial),selected=0,lines=[[],[]],dirty=true,queued=false,drag=null;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function report(t){$('notice').textContent=t;}
function path(l){return l.map((p,i)=>(i?'L':'M')+p[0].toFixed(2)+' '+p[1].toFixed(2)).join(' ');}
function svgNode(tag,attrs){let n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;}
function renderSources(){let g=$('sourceLayer');g.replaceChildren();g.style.display=$('handles').checked?'':'none';
 state.sources.forEach((a,i)=>{const q=svgNode('g',{class:'source'+(i===selected?' selected':''),'data-index':i,transform:'translate('+a.x+' '+a.y+')'});if(i===selected)q.append(svgNode('circle',{class:'ring',r:a.radius}));q.append(svgNode('circle',{class:'handle',r:7}),svgNode('circle',{r:17,fill:'transparent'}));const t=svgNode('text',{x:12,y:-12});t.textContent=String(i+1).padStart(2,'0');q.append(t);g.append(q);});}
function draw(){dirty=false;let start=performance.now();lines=generate(state);for(let f=0;f<2;f++){let frag=document.createDocumentFragment();for(const l of lines[f])frag.append(svgNode('path',{d:path(l)}));$(f?'weft':'warp').replaceChildren(frag);}renderSources();$('stats').textContent=lines[0].length+' warp · '+lines[1].length+' weft · '+Math.round(performance.now()-start)+' ms';}
function schedule(){dirty=true;if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;if(dirty)draw();});}
function changed(){ $('preset').value='custom';schedule(); }
function slider(parent,key,label,min,max,step,accessor){let div=document.createElement('div');div.className='control';let lab=document.createElement('label'),out=document.createElement('span'),input=document.createElement('input');input.type='range';input.id=parent+'-'+key;input.min=min;input.max=max;input.step=step;lab.htmlFor=input.id;lab.textContent=label;out.className='value';lab.append(out);div.append(lab,input);$(parent).append(div);let sync=()=>{const obj=accessor();input.disabled=!obj;if(obj){input.value=obj[key];out.textContent=Number(obj[key]).toFixed(step<1?1:0);}else out.textContent='—';};input.addEventListener('input',()=>{const obj=accessor();if(obj){obj[key]=Number(input.value);sync();changed();}});return sync;}
const syncGlobal=[slider('globalControls','spacing','Spacing',10,55,1,()=>state),slider('globalControls','angle','Base angle',-90,90,1,()=>state),slider('globalControls','twist','Twist',-90,90,1,()=>state)];
const syncLocal=[slider('localControls','radius','Influence radius',45,400,1,()=>state.sources[selected]),slider('localControls','power','Strength',0.1,4,.1,()=>state.sources[selected])];
function syncSources(){let box=$('sourceButtons');box.replaceChildren();state.sources.forEach((a,i)=>{let b=document.createElement('button');b.textContent=(i+1)+' · '+(a.mode==='vortex'?'V':'R');b.setAttribute('aria-pressed',String(i===selected));b.onclick=()=>{selected=i;syncSources();renderSources();};box.append(b);});$('sourceCount').textContent=state.sources.length+'/8';$('mode').disabled=!state.sources[selected];if(state.sources[selected])$('mode').value=state.sources[selected].mode;syncLocal.forEach(f=>f());}
function sync(){syncGlobal.forEach(f=>f());$('cross').checked=state.cross;$('seed').value=state.seed;syncSources();schedule();}
$('preset').onchange=()=>{if(presets[$('preset').value]){state=clone(presets[$('preset').value]);selected=0;sync();}};
$('mode').onchange=()=>{if(state.sources[selected]){state.sources[selected].mode=$('mode').value;syncSources();changed();}};
$('cross').onchange=()=>{state.cross=$('cross').checked;changed();};$('seed').onchange=()=>{state.seed=clamp(Math.round(Number($('seed').value)||0),0,2147483647);$('seed').value=state.seed;changed();};$('handles').onchange=renderSources;$('frame').onchange=()=>$('border').style.display=$('frame').checked?'':'none';
function addSource(x=480,y=320){if(state.sources.length>=8){report('Maximum eight sources.');return;}state.sources.push({x,y,radius:150,power:1.5,mode:'vortex'});selected=state.sources.length-1;syncSources();changed();}
function point(e){const p=$('drawing').createSVGPoint();p.x=e.clientX;p.y=e.clientY;let q=p.matrixTransform($('drawing').getScreenCTM().inverse());return [clamp(q.x,12,948),clamp(q.y,12,628)];}
$('drawing').addEventListener('pointerdown',e=>{let g=e.target.closest('[data-index]');if(!g)return;selected=Number(g.dataset.index);drag=e.pointerId;$('drawing').setPointerCapture(e.pointerId);syncSources();renderSources();});
$('drawing').addEventListener('pointermove',e=>{if(drag!==e.pointerId)return;let [x,y]=point(e);Object.assign(state.sources[selected],{x,y});renderSources();changed();});for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('drawing').addEventListener(ev,()=>{drag=null;});
$('drawing').addEventListener('dblclick',e=>{if(!e.target.closest('[data-index]'))addSource(...point(e));});
function download(name,data,type){api.download(name,data,type);report('Exported '+name);}
function fresh(){if(dirty)draw();}
function exportSVG(){fresh();let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 640" width="960" height="640">';if($('frame').checked)s+='<rect x="12" y="12" width="936" height="616" fill="none" stroke="#b6b6b6"/>';lines.forEach((ls,f)=>{s+='<g id="'+(f?'weft':'warp')+'" fill="none" stroke="'+(f?'#7c8580':'#242824')+'" stroke-width="'+(f?.8:1.15)+'">';for(const l of ls)s+='<path d="'+path(l)+'"/>';s+='</g>';});download('field-loom.svg',s+'</svg>','image/svg+xml');}
function exportDXF(){fresh();let out=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1015','0','ENDSEC','0','SECTION','2','TABLES','0','TABLE','2','LAYER','70','2'];for(const n of ['WARP','WEFT'])out.push('0','LAYER','2',n,'70','0','62',n==='WARP'?'7':'8','6','CONTINUOUS');out.push('0','ENDTAB','0','ENDSEC','0','SECTION','2','ENTITIES');lines.forEach((ls,f)=>{for(const l of ls){out.push('0','LWPOLYLINE','100','AcDbEntity','8',f?'WEFT':'WARP','100','AcDbPolyline','90',String(l.length),'70','0');for(const p of l)out.push('10',p[0].toFixed(4),'20',(640-p[1]).toFixed(4));}});out.push('0','ENDSEC','0','EOF');download('field-loom.dxf',out.join('\r\n')+'\r\n','application/dxf');}
function validate(v){if(!v||v.format!=='field-loom@1'||!v.state||!Array.isArray(v.state.sources)||v.state.sources.length>8)throw Error('Unsupported Field Loom file');let o=v.state,number=(v,a,b)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<a||v>b)throw Error('Invalid numeric parameter');return v;};if(typeof o.cross!=='boolean')throw Error('Invalid cross field');return {spacing:number(o.spacing,10,55),angle:number(o.angle,-90,90),twist:number(o.twist,-90,90),seed:Math.round(number(o.seed,0,2147483647)),cross:o.cross,sources:o.sources.map(a=>{if(!['radial','vortex'].includes(a.mode))throw Error('Invalid source type');return {x:number(a.x,12,948),y:number(a.y,12,628),radius:number(a.radius,45,400),power:number(a.power,.1,4),mode:a.mode};})};}
const actions=[['Add field source',()=>addSource()],['Remove selected source',()=>{if(state.sources.length){state.sources.splice(selected,1);selected=Math.max(0,Math.min(selected,state.sources.length-1));syncSources();changed();}}],['Randomize seed',()=>{state.seed=Math.floor(Math.random()*2147483647);sync();changed();}],['Export SVG drawing',exportSVG],['Export DXF polylines',exportDXF],['Reset to default study',()=>{state=clone(initial);selected=0;$('preset').value='loom';sync();}]];

sync();
return {commands:actions,snapshot:()=>({format:'field-loom@1',state:clone(state)}),load(data){const next=validate(data);state=next;selected=0;$('preset').value='custom';sync();},resume(){if(dirty)schedule();},suspend(){drag=null;}};
}});
})();
