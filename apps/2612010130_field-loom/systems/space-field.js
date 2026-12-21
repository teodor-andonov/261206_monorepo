(function(){
'use strict';
const W=960,H=640,DT=0.008333333333333333,MAX_TICKS=7200,MAX_PARTICLES=48;
function makeField(masses){
 const scale=Math.min(1,.86/Math.max(1e-12,masses.reduce((s,m)=>s+m.strength,0)));
 const terms=masses.map(m=>({...m,a:m.strength*scale}));
 const pad=terms.reduce((s,m)=>s+m.a*m.radius,0);
 function evaluate(x,y,exclude=-1){
  let X=x,Y=y,A=1,B=0,C=1;
  for(let i=0;i<terms.length;i++){
   if(i===exclude)continue;
   const m=terms[i],dx=x-m.x,dy=y-m.y,r2=m.radius*m.radius,k=1+(dx*dx+dy*dy)/r2,w=m.a/Math.sqrt(k),g=w/(r2*k);
   X-=w*dx;Y-=w*dy;A+=-w+g*dx*dx;B+=g*dx*dy;C+=-w+g*dy*dy;
  }
  return [X,Y,A,B,C];
 }
 function inverse(X,Y,exclude=-1){
  let x=X,y=Y;
  for(let i=0;i<16;i++){
   const e=evaluate(x,y,exclude),rx=e[0]-X,ry=e[1]-Y,err=rx*rx+ry*ry;
   if(err<1e-14)return [x,y];
   const det=e[2]*e[4]-e[3]*e[3],dx=(e[4]*rx-e[3]*ry)/det,dy=(e[2]*ry-e[3]*rx)/det;
   let t=1,accepted=false;
   for(let j=0;j<12;j++,t*=.5){
    const nx=x-t*dx,ny=y-t*dy,v=evaluate(nx,ny,exclude);
    if((v[0]-X)**2+(v[1]-Y)**2<err){x=nx;y=ny;accepted=true;break;}
   }
   if(!accepted)break;
  }
  // The displacement is a contraction (total strength <= .86).
  for(let i=0;i<128;i++){const e=evaluate(x,y,exclude),dx=X-e[0],dy=Y-e[1];x+=dx;y+=dy;if(dx*dx+dy*dy<1e-14)break;}
  return [x,y];
 }
 const logDensityAtReference=(x,y)=>{const e=evaluate(x,y);return -Math.log(e[2]*e[4]-e[3]*e[3]);};
 function density(X,Y){const q=inverse(X,Y);return Math.exp(logDensityAtReference(...q));}
 function gradient(X,Y){
  if(!terms.length)return [0,0];
  const [x,y]=inverse(X,Y),e=evaluate(x,y),det=e[2]*e[4]-e[3]*e[3],h=.25;
  const gx=(logDensityAtReference(x+h,y)-logDensityAtReference(x-h,y))/(2*h),gy=(logDensityAtReference(x,y+h)-logDensityAtReference(x,y-h))/(2*h);
  // Transform reference-space density gradient to actual, deformed space (J^-T).
  return [(e[4]*gx-e[3]*gy)/det,(e[2]*gy-e[3]*gx)/det];
 }
 return {evaluate,inverse,density,gradient,pad,scale};
}
function particleStep(p,field,pull,dt){
 if(!p.active)return false;
 const g=field.gradient(p.x,p.y),vx=p.vx+g[0]*pull*dt*.5,vy=p.vy+g[1]*pull*dt*.5;
 const nx=p.x+vx*dt,ny=p.y+vy*dt;
 if(nx<0||nx>W||ny<0||ny>H){
  let t=1;if(nx<0)t=Math.min(t,-p.x/(nx-p.x));if(nx>W)t=Math.min(t,(W-p.x)/(nx-p.x));if(ny<0)t=Math.min(t,-p.y/(ny-p.y));if(ny>H)t=Math.min(t,(H-p.y)/(ny-p.y));
  p.x=Math.max(0,Math.min(W,p.x+(nx-p.x)*t));p.y=Math.max(0,Math.min(H,p.y+(ny-p.y)*t));p.vx=vx;p.vy=vy;p.active=false;return true;
 }
 const g2=field.gradient(nx,ny);p.x=nx;p.y=ny;p.vx=vx+g2[0]*pull*dt*.5;p.vy=vy+g2[1]*pull*dt*.5;return false;
}
function seededParticles(seed,count){
 let s=seed>>>0;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 return Array.from({length:count},()=>{const x=30+rnd()*(W-60),y=30+rnd()*(H-60),a=rnd()*Math.PI*2,v=45+rnd()*110;return {x,y,vx:v*Math.cos(a),vy:v*Math.sin(a)};});
}
function validateSpace(data){
 const o=data?.state;
 const num=(v,a,b)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<a||v>b)throw Error('Invalid numeric parameter');return v;};
 if(data?.format!=='space-field@1'||!o||!Array.isArray(o.masses)||o.masses.length>8||!Array.isArray(o.particles)||o.particles.length>MAX_PARTICLES)throw Error('Unsupported Space Field file');
 const displays={};for(const k of ['grid','dots','masses','vectors','trails']){if(typeof o.display?.[k]!=='boolean')throw Error('Invalid display option');displays[k]=o.display[k];}
 const masses=o.masses.map(m=>({x:num(m.x,-400,W+400),y:num(m.y,-400,H+400),radius:num(m.radius,45,360),strength:num(m.strength,.05,.84)}));
 const particles=o.particles.map(p=>{const q={x:num(p.x,0,W),y:num(p.y,0,H),vx:num(p.vx,-360,360),vy:num(p.vy,-360,360)};if(Math.hypot(q.vx,q.vy)>360.00001)throw Error('Invalid initial velocity');return q;});
 return {spacing:num(o.spacing,16,80),pull:num(o.pull,0,30000),timeScale:num(o.timeScale,.25,3),seed:Math.round(num(o.seed,0,2147483647)),count:Math.round(num(o.count,1,MAX_PARTICLES)),display:displays,masses,particles};
}
const PRESETS={"flyby":{"spacing":32,"pull":12500,"timeScale":1,"seed":42,"count":24,"display":{"grid":true,"dots":true,"masses":true,"vectors":true,"trails":true},"masses":[{"x":480,"y":320,"radius":165,"strength":0.72}],"particles":[{"x":48,"y":152,"vx":125,"vy":2},{"x":48,"y":230,"vx":125,"vy":0},{"x":48,"y":405,"vx":125,"vy":-1},{"x":48,"y":488,"vx":125,"vy":-2}]},"binary":{"spacing":30,"pull":17500,"timeScale":1,"seed":42,"count":24,"display":{"grid":true,"dots":true,"masses":true,"vectors":true,"trails":true},"masses":[{"x":320,"y":265,"radius":170,"strength":0.47},{"x":650,"y":385,"radius":175,"strength":0.47}],"particles":[{"x":40,"y":125,"vx":140,"vy":15},{"x":40,"y":240,"vx":140,"vy":8},{"x":40,"y":390,"vx":140,"vy":-2},{"x":40,"y":525,"vx":140,"vy":-12},{"x":900,"y":100,"vx":-130,"vy":55},{"x":900,"y":560,"vx":-130,"vy":-55}]},"orbit":{"spacing":28,"pull":14500,"timeScale":1,"seed":42,"count":24,"display":{"grid":true,"dots":true,"masses":true,"vectors":true,"trails":true},"masses":[{"x":480,"y":320,"radius":165,"strength":0.77}],"particles":[{"x":480,"y":180,"vx":145,"vy":0},{"x":480,"y":215,"vx":170,"vy":0},{"x":480,"y":250,"vx":190,"vy":0}]},"swarm":{"spacing":35,"pull":18000,"timeScale":1,"seed":42,"count":24,"display":{"grid":true,"dots":true,"masses":true,"vectors":true,"trails":true},"masses":[{"x":300,"y":200,"radius":150,"strength":0.35},{"x":650,"y":250,"radius":165,"strength":0.35},{"x":470,"y":470,"radius":180,"strength":0.35}],"particles":[{"x":257.1106573054567,"y":81.11252633854747,"vx":-61.449531421844405,"vy":-32.42776861191752},{"x":368.094177399762,"y":44.88506481051445,"vx":-54.876018176179464,"vy":18.872551851610766},{"x":816.4323351765051,"y":606.8878796882927,"vx":60.373048091382465,"vy":-79.67423892377336},{"x":607.8008518042043,"y":529.6445887163281,"vx":-45.18763518059736,"vy":-31.32339102508307},{"x":156.188818202354,"y":581.0512003861368,"vx":127.09115154927657,"vy":-65.20396964511404},{"x":525.4575329320505,"y":134.69960026443005,"vx":-69.87746415461065,"vy":-22.746060981574878},{"x":878.8094963366166,"y":506.4705685712397,"vx":76.3663325786472,"vy":112.81723040897676},{"x":450.2300609322265,"y":65.20882900804281,"vx":103.06733162326496,"vy":14.63907855232674},{"x":776.9642380485311,"y":520.2926288358867,"vx":-36.53905683504692,"vy":-78.82652249943197},{"x":557.0911607192829,"y":433.9103502035141,"vx":-29.81758112114488,"vy":-120.41102645935815},{"x":921.2587028229609,"y":290.85665272548795,"vx":53.957545266327344,"vy":38.138375495944175},{"x":432.64075447339565,"y":103.66064731031656,"vx":12.975702324240583,"vy":-109.54342612489596},{"x":754.1796536603943,"y":255.85860123857856,"vx":15.99118115600881,"vy":73.20019613441804},{"x":47.17627414036542,"y":191.22367449104786,"vx":-71.54812174008961,"vy":122.79094832665966},{"x":890.2902695769444,"y":141.7651873268187,"vx":75.30100736531985,"vy":-78.88514183442769},{"x":333.01297393161803,"y":212.30991911143064,"vx":105.04411414214933,"vy":110.96202831207255},{"x":122.67545810434967,"y":564.4779383949935,"vx":31.77784226300111,"vy":-87.00341233111456},{"x":669.0542428242043,"y":207.86546424031258,"vx":74.24562861341497,"vy":68.49638757304088},{"x":135.63716778997332,"y":171.24725880101323,"vx":-96.6325530301615,"vy":-74.0797907334667},{"x":471.6119170607999,"y":151.6110511496663,"vx":17.251908471886793,"vy":120.13878068384709},{"x":823.6397006968036,"y":503.8364923559129,"vx":-44.757568427681036,"vy":-129.8449417917169},{"x":391.4765926497057,"y":118.8311418145895,"vx":73.2066375259851,"vy":74.40333417970511},{"x":616.5050249034539,"y":602.9359848238528,"vx":-113.66009896752547,"vy":57.049392989939655},{"x":417.2379378648475,"y":56.412981413304806,"vx":120.14038001106356,"vy":63.371974486148936}]},"uniform":{"spacing":32,"pull":12500,"timeScale":1,"seed":42,"count":24,"display":{"grid":true,"dots":true,"masses":true,"vectors":true,"trails":true},"masses":[],"particles":[{"x":70,"y":110,"vx":120,"vy":30},{"x":80,"y":330,"vx":125,"vy":0},{"x":70,"y":530,"vx":120,"vy":-30}]}};
const MARKUP="<aside class=\"space-panel\">\n<div class=\"section\"><div class=\"heading\">Space composition</div><div class=\"row\"><label for=\"sp-preset\">Preset</label><select id=\"sp-preset\"><option value=\"flyby\">Flybys</option><option value=\"binary\">Binary mass</option><option value=\"orbit\">Orbit study</option><option value=\"swarm\">Swarm</option><option value=\"uniform\">Uniform space</option><option value=\"custom\">Custom</option></select></div><div id=\"sp-global\" class=\"section\"></div><small id=\"sp-normalization\"></small></div><hr>\n<div class=\"section\"><div class=\"heading\">Placement tool</div><div class=\"space-tools\"><button id=\"sp-tool-mass\" aria-pressed=\"true\">Mass</button><button id=\"sp-tool-particle\" aria-pressed=\"false\">Particle</button></div><small id=\"sp-hint\">Click to place a mass; drag a mass to move it.</small></div>\n<div class=\"section\"><div class=\"heading\">Masses <span id=\"sp-mass-count\"></span></div><div id=\"sp-mass-list\" class=\"source-buttons\"></div><div id=\"sp-mass-controls\" class=\"section\"></div></div><hr>\n<div class=\"section\"><div class=\"heading\">Particles <span id=\"sp-particle-count\"></span></div><div id=\"sp-particle-list\" class=\"source-buttons\"></div><div id=\"sp-particle-controls\" class=\"section\"></div><div class=\"row\"><label for=\"sp-seed\">Seed</label><input id=\"sp-seed\" type=\"number\" min=\"0\" max=\"2147483647\" style=\"width:88px\"></div><div class=\"row\"><label for=\"sp-count\">Random count</label><input id=\"sp-count\" type=\"number\" min=\"1\" max=\"48\" style=\"width:88px\"></div><small>Use Commands to populate random particles or remove selections.</small></div><hr>\n<div class=\"section\"><div class=\"heading\">Display</div><label class=\"row\">Grid <input type=\"checkbox\" id=\"sp-show-grid\"></label><label class=\"row\">Points <input type=\"checkbox\" id=\"sp-show-dots\"></label><label class=\"row\">Masses <input type=\"checkbox\" id=\"sp-show-masses\"></label><label class=\"row\">Initial vectors <input type=\"checkbox\" id=\"sp-show-vectors\"></label><label class=\"row\">Trails <input type=\"checkbox\" id=\"sp-show-trails\"></label></div>\n<div class=\"notice\" id=\"sp-notice\" aria-live=\"polite\"></div></aside>\n<section class=\"work\"><div class=\"workhead\"><span>Space / 960 × 640</span><span class=\"chip\">Density-gradient simulation</span></div><div class=\"stage\"><svg id=\"sp-board\" class=\"space-board\" viewBox=\"0 0 960 640\" role=\"img\" aria-label=\"Deformed spatial grid with draggable masses, particle start positions and velocity vectors\"><defs><marker id=\"sp-arrow\" viewBox=\"0 0 10 10\" refX=\"8\" refY=\"5\" markerWidth=\"5\" markerHeight=\"5\" orient=\"auto-start-reverse\"><path d=\"M0 0 L10 5 L0 10\" fill=\"var(--accent)\"/></marker></defs><g id=\"sp-grid\" class=\"space-grid\"></g><g id=\"sp-dots\" class=\"space-dots\"></g><g id=\"sp-trails\" class=\"space-trail\"></g><g id=\"sp-current\" class=\"space-current\"></g><g id=\"sp-handles\"></g></svg></div>\n<div class=\"workfoot\"><div class=\"transport\"><button id=\"sp-play\" aria-pressed=\"false\">Play</button><button id=\"sp-step\">Step</button><button id=\"sp-reset\">Reset</button><small id=\"sp-time\">0.00 s</small></div><small id=\"sp-stats\" aria-live=\"off\"></small></div></section>";
FieldLab.register({id:'space-field',title:'Space Field',format:'space-field@1',notes:[["Principle","Imagine space as a regular grid of reference points. Each mass pulls those points inwards, compressing the grid nearby. The displayed lines and dots are samples of exactly the same deformation map; changing display resolution does not change the motion."],["Compression and density","For a reference point q and a mass at c, the displacement is −a(q−c)/√(1+|q−c|²/R²), where a is compression strength and R is influence radius. Contributions are added. If their total strength exceeds 0.86 they are proportionally scaled to keep the map invertible and prevent folded grid cells. Multiple masses are specified in reference space and their displayed handles are deformed positions."],["Motion rule","The local spatial density is the reciprocal of the deformation Jacobian determinant, ρ = 1/det(J), evaluated at the inverse-mapped location. Particles accelerate along the gradient of log density in the displayed space, scaled by the attraction setting. They retain their velocity, so they can bend, swing past masses, oscillate or orbit-like paths can emerge. The grid is the source of the motion, not an illustration of an independent gravity law."],["Simulation","Velocity Verlet integration uses a fixed 1/120 s timestep; playback speed does not change the underlying rule. Particles are independent test bodies, with no mutual gravity, collisions, friction or automatic capture. They stop at the viewport boundary; each run is limited to 60 simulated seconds. Editing a mass or initial particle resets the run. Step advances four fixed steps (1/30 s)."],["Interaction","Use Mass to place or drag an attractor. Use Particle and drag from the start position to define an initial velocity; drag the start or vector tip to edit. Select any item in the side panel to adjust its parameters. Commands can replace particles with seeded random positions and directions, export the drawing or trails, and save the initial conditions as JSON. This is a speculative generative model, not general relativity or physically calibrated gravity."]],mount(root,api){

const clone=o=>JSON.parse(JSON.stringify(o)), $=id=>root.querySelector('#'+id), ns='http://www.w3.org/2000/svg', clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), ANG=Math.PI/180,VECTOR=.55;
root.innerHTML=MARKUP;
let state=clone(PRESETS.flyby),field=makeField(state.masses),massIndex=0,particleIndex=0,tool='mass',particles=[],ticks=0,playing=false,last=null,accumulator=0,frame=0,drag=null,fieldDirty=true,gridDirty=true,handlesDirty=true,dynamicDirty=true,visible=true,gridLines=[],gridDots=[];
function node(tag,attrs){const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;}
function report(s){$('sp-notice').textContent=s;}
const fixed=n=>Number(n).toFixed(2);
function path(points){return points.map((p,i)=>(i?'L':'M')+fixed(p[0])+' '+fixed(p[1])).join(' ');}
function request(){if(visible&&!frame)frame=requestAnimationFrame(loop);}
function updateField(){if(fieldDirty){field=makeField(state.masses);fieldDirty=false;gridDirty=true;handlesDirty=true;const scaled=field.scale<.999;$('sp-normalization').textContent=scaled?'Combined compression scaled to '+Math.round(field.scale*100)+'% to avoid folding.':'Density follows the grid compression.';}}
function renderGrid(){gridDirty=false;updateField();const spacing=state.spacing,sample=Math.min(7,spacing/4),pad=field.pad+spacing*2;
 const x0=Math.floor(-pad/spacing)*spacing,x1=Math.ceil((W+pad)/spacing)*spacing,y0=Math.floor(-pad/spacing)*spacing,y1=Math.ceil((H+pad)/spacing)*spacing;
 gridLines=[];gridDots=[];
 const line=(a,b,f)=>{let ps=[];const n=Math.ceil((b-a)/sample);for(let i=0;i<=n;i++)ps.push(field.evaluate(...f(a+(b-a)*i/n)).slice(0,2));gridLines.push(ps);};
 for(let x=x0;x<=x1;x+=spacing)line(y0,y1,y=>[x,y]);
 for(let y=y0;y<=y1;y+=spacing)line(x0,x1,x=>[x,y]);
 for(let y=y0;y<=y1;y+=spacing)for(let x=x0;x<=x1;x+=spacing){const p=field.evaluate(x,y);if(p[0]>=0&&p[0]<=W&&p[1]>=0&&p[1]<=H)gridDots.push(p.slice(0,2));}
 const gf=document.createDocumentFragment(),df=document.createDocumentFragment();
 for(const l of gridLines)gf.append(node('path',{d:path(l)}));for(const [x,y] of gridDots)df.append(node('circle',{cx:x,cy:y,r:1.45}));
 $('sp-grid').replaceChildren(gf);$('sp-dots').replaceChildren(df);display();
}
function label(g,x,y,text){const n=node('text',{x,y,class:'space-label'});n.textContent=text;g.append(n);}
function renderHandles(){handlesDirty=false;updateField();const g=$('sp-handles');g.replaceChildren();
 if(state.display.masses)state.masses.forEach((m,i)=>{const [x,y]=field.evaluate(m.x,m.y);if(i===massIndex&&tool==='mass'){const ring=[];for(let j=0;j<=72;j++){let a=j*Math.PI/36;ring.push(field.evaluate(m.x+m.radius*Math.cos(a),m.y+m.radius*Math.sin(a)).slice(0,2));}g.append(node('path',{d:path(ring),class:'space-radius'}));}g.append(node('circle',{cx:x,cy:y,r:7,class:'space-mass'+(i===massIndex&&tool==='mass'?' selected':''),'data-kind':'mass','data-index':i}));label(g,x+10,y-9,'M'+(i+1));});
 if(state.display.vectors)state.particles.forEach((p,i)=>{const x2=p.x+p.vx*VECTOR,y2=p.y+p.vy*VECTOR,sel=i===particleIndex&&tool==='particle';g.append(node('path',{d:'M'+p.x+' '+p.y+' L'+x2+' '+y2,class:'space-vector','marker-end':'url(#sp-arrow)',opacity:sel?1:.65}),node('circle',{cx:p.x,cy:p.y,r:sel?5:4,class:'space-start','data-kind':'start','data-index':i}),node('circle',{cx:x2,cy:y2,r:sel?4.5:3,class:'space-end','data-kind':'end','data-index':i}));if(sel)label(g,p.x+8,p.y-8,'P'+(i+1));});
}
function addPoint(p){const last=p.trail[p.trail.length-1];if(last&&Math.hypot(last[0]-p.x,last[1]-p.y)<.02)return;p.trail.push([p.x,p.y]);p.d+=(p.trail.length===1?'M':' L')+fixed(p.x)+' '+fixed(p.y);}
function reset(){setPlaying(false);ticks=0;particles=state.particles.map(p=>{const v={...p,active:true,trail:[],d:''};addPoint(v);return v;});dynamicDirty=true;request();}
function display(){for(const k of ['grid','dots','trails'])$('sp-'+k).style.display=state.display[k]?'':'none';}
function renderDynamic(){dynamicDirty=false;const tf=document.createDocumentFragment(),cf=document.createDocumentFragment();for(const p of particles){if(p.trail.length>1)tf.append(node('path',{d:p.d}));if(p.active)cf.append(node('circle',{cx:p.x,cy:p.y,r:2.8}));}$('sp-trails').replaceChildren(tf);$('sp-current').replaceChildren(cf);$('sp-time').textContent=(ticks*DT).toFixed(2)+' s';$('sp-stats').textContent=particles.filter(p=>p.active).length+' / '+particles.length+' active · '+gridDots.length+' grid points';display();}
function advance(n){updateField();for(let i=0;i<n&&ticks<MAX_TICKS&&particles.some(p=>p.active);i++){ticks++;for(const p of particles){if(!p.active)continue;const stopped=particleStep(p,field,state.pull,DT);if(stopped||ticks%4===0||ticks===MAX_TICKS)addPoint(p);}}dynamicDirty=true;if(ticks>=MAX_TICKS||!particles.some(p=>p.active))setPlaying(false);request();}
function loop(now){frame=0;updateField();if(playing){if(last!==null)accumulator+=Math.min(.1,(now-last)/1000)*state.timeScale;last=now;const n=Math.min(36,Math.floor(accumulator/DT));if(n){accumulator-=n*DT;advance(n);}}if(gridDirty)renderGrid();if(handlesDirty)renderHandles();if(dynamicDirty)renderDynamic();if(playing)request();}
function setPlaying(v){playing=Boolean(v&&ticks<MAX_TICKS&&particles.some(p=>p.active));last=null;accumulator=0;$('sp-play').textContent=playing?'Pause':'Play';$('sp-play').setAttribute('aria-pressed',String(playing));if(playing)request();}
function changed(kind){$('sp-preset').value='custom';if(kind==='mass'){fieldDirty=true;gridDirty=true;handlesDirty=true;reset();}else if(kind==='particle'||kind==='pull'){handlesDirty=true;reset();}else if(kind==='grid'){gridDirty=true;}request();}
function slider(parent,key,title,min,max,step,read,write){const div=document.createElement('div'),lab=document.createElement('label'),out=document.createElement('span'),inp=document.createElement('input');div.className='control';inp.type='range';inp.id=parent+'-'+key;inp.min=min;inp.max=max;inp.step=step;lab.htmlFor=inp.id;lab.textContent=title;out.className='value';lab.append(out);div.append(lab,inp);$(parent).append(div);const sync=()=>{let v=read();inp.disabled=v==null;out.textContent=v==null?'—':Number(v).toFixed(step<.1?2:step<1?1:0);if(v!=null)inp.value=v;};inp.oninput=()=>{write(Number(inp.value));sync();};return sync;}
const globalSync=[
 slider('sp-global','spacing','Grid spacing',16,80,1,()=>state.spacing,v=>{state.spacing=v;changed('grid');}),
 slider('sp-global','pull','Density attraction',0,30000,500,()=>state.pull,v=>{state.pull=v;changed('pull');}),
 slider('sp-global','time','Playback speed',.25,3,.25,()=>state.timeScale,v=>{state.timeScale=v;changed('time');})
];
const massSync=[
 slider('sp-mass-controls','strength','Compression',.05,.84,.01,()=>state.masses[massIndex]?.strength,v=>{if(state.masses[massIndex]){state.masses[massIndex].strength=v;changed('mass');}}),
 slider('sp-mass-controls','radius','Influence radius',45,360,1,()=>state.masses[massIndex]?.radius,v=>{if(state.masses[massIndex]){state.masses[massIndex].radius=v;changed('mass');}})
];
function setVelocity(speed,angle){const p=state.particles[particleIndex];if(!p)return;p.vx=speed*Math.cos(angle*ANG);p.vy=speed*Math.sin(angle*ANG);changed('particle');}
const particleSync=[
 slider('sp-particle-controls','speed','Initial speed',0,360,1,()=>{const p=state.particles[particleIndex];return p?Math.hypot(p.vx,p.vy):null;},v=>{const p=state.particles[particleIndex];if(p)setVelocity(v,Math.atan2(p.vy,p.vx)/ANG);}),
 slider('sp-particle-controls','angle','Direction °',-180,180,1,()=>{const p=state.particles[particleIndex];return p?Math.atan2(p.vy,p.vx)/ANG:null;},v=>{const p=state.particles[particleIndex];if(p)setVelocity(Math.hypot(p.vx,p.vy),v);})
];
function syncSelection(){for(const [kind,index,items] of [['mass',massIndex,state.masses],['particle',particleIndex,state.particles]]){const box=$('sp-'+kind+'-list');box.replaceChildren();items.forEach((p,i)=>{const b=document.createElement('button');b.textContent=(kind==='mass'?'M':'P')+(i+1);b.setAttribute('aria-pressed',String(i===index&&tool===kind));b.onclick=()=>{if(kind==='mass')massIndex=i;else particleIndex=i;setTool(kind);};box.append(b);});$('sp-'+kind+'-count').textContent=items.length+'/'+(kind==='mass'?8:MAX_PARTICLES);}massSync.forEach(f=>f());particleSync.forEach(f=>f());handlesDirty=true;request();}
function setTool(kind){tool=kind;for(const k of ['mass','particle'])$('sp-tool-'+k).setAttribute('aria-pressed',String(k===tool));$('sp-hint').textContent=tool==='mass'?'Click to place a mass; drag a mass to move it.':'Drag from an empty location to define a particle and its initial velocity.';syncSelection();}
function sync(){globalSync.forEach(f=>f());$('sp-seed').value=state.seed;$('sp-count').value=state.count;for(const k of Object.keys(state.display))$('sp-show-'+k).checked=state.display[k];massIndex=Math.max(0,Math.min(massIndex,state.masses.length-1));particleIndex=Math.max(0,Math.min(particleIndex,state.particles.length-1));setTool(tool);fieldDirty=true;gridDirty=true;handlesDirty=true;reset();}
$('sp-preset').onchange=()=>{const s=PRESETS[$('sp-preset').value];if(s){state=clone(s);massIndex=particleIndex=0;sync();}};
$('sp-tool-mass').onclick=()=>setTool('mass');$('sp-tool-particle').onclick=()=>setTool('particle');
for(const k of Object.keys(state.display))$('sp-show-'+k).onchange=()=>{state.display[k]=$('sp-show-'+k).checked;handlesDirty=true;dynamicDirty=true;display();request();};
$('sp-seed').onchange=()=>{state.seed=clamp(Math.round(Number($('sp-seed').value)||0),0,2147483647);$('sp-seed').value=state.seed;};
$('sp-count').onchange=()=>{state.count=clamp(Math.round(Number($('sp-count').value)||1),1,MAX_PARTICLES);$('sp-count').value=state.count;};
$('sp-play').onclick=()=>setPlaying(!playing);$('sp-step').onclick=()=>{setPlaying(false);advance(4);};$('sp-reset').onclick=reset;
function moveMass(i,x,y){updateField();const q=field.inverse(x,y,i),m=state.masses[i];m.x=clamp(q[0],-400,W+400);m.y=clamp(q[1],-400,H+400);changed('mass');}
function addMass(x=480,y=320){if(state.masses.length>=8){report('Maximum eight masses.');return false;}state.masses.push({x,y,radius:150,strength:.55});massIndex=state.masses.length-1;fieldDirty=true;moveMass(massIndex,x,y);setTool('mass');return true;}
function addParticle(x=80,y=320,vx=110,vy=0){if(state.particles.length>=MAX_PARTICLES){report('Maximum '+MAX_PARTICLES+' particles.');return false;}state.particles.push({x,y,vx,vy});particleIndex=state.particles.length-1;changed('particle');setTool('particle');return true;}
function point(e){const svg=$('sp-board'),p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(svg.getScreenCTM().inverse());return [clamp(q.x,0,W),clamp(q.y,0,H)];}
const board=$('sp-board');
board.addEventListener('pointerdown',e=>{if(e.button!==0)return;const hit=e.target.closest('[data-kind]'),[x,y]=point(e);let kind,index;
 if(hit){kind=hit.dataset.kind;index=Number(hit.dataset.index);if(kind==='mass'){massIndex=index;setTool('mass');}else{particleIndex=index;setTool('particle');}setPlaying(false);}
 else if(tool==='mass'){if(!addMass(x,y))return;kind='mass';index=massIndex;}
 else{if(!addParticle(x,y,0,0))return;kind='end';index=particleIndex;}
 drag={id:e.pointerId,kind,index};board.setPointerCapture(e.pointerId);e.preventDefault();
});
board.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const [x,y]=point(e),{kind,index}=drag;
 if(kind==='mass'){moveMass(index,x,y);}
 else{const p=state.particles[index];if(kind==='start'){p.x=x;p.y=y;}else{const vx=(x-p.x)/VECTOR,vy=(y-p.y)/VECTOR,k=Math.min(1,360/Math.max(1e-12,Math.hypot(vx,vy)));p.vx=vx*k;p.vy=vy*k;}particleSync.forEach(f=>f());changed('particle');}
});
for(const e of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(e,ev=>{if(drag?.id===ev.pointerId)drag=null;});
function flush(){updateField();if(gridDirty)renderGrid();if(handlesDirty)renderHandles();if(dynamicDirty)renderDynamic();}
function trailPoints(p){const pts=p.trail.slice(),last=pts[pts.length-1];if(!last||Math.hypot(last[0]-p.x,last[1]-p.y)>.02)pts.push([p.x,p.y]);return pts;}
function exportSVG(){flush();let out='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 640" width="960" height="640"><defs><clipPath id="frame"><rect width="960" height="640"/></clipPath></defs><g clip-path="url(#frame)">';
 if(state.display.grid)out+='<g id="grid" fill="none" stroke="#b8bdb8" stroke-width=".7">'+gridLines.map(l=>'<path d="'+path(l)+'"/>').join('')+'</g>';
 if(state.display.dots)out+='<g id="points" fill="#777f77">'+gridDots.map(([x,y])=>'<circle cx="'+fixed(x)+'" cy="'+fixed(y)+'" r="1.45"/>').join('')+'</g>';
 if(state.display.trails)out+='<g id="trajectories" fill="none" stroke="#242824" stroke-width="1.45">'+particles.map(trailPoints).filter(l=>l.length>1).map(l=>'<path d="'+path(l)+'"/>').join('')+'</g>';
 if(state.display.masses)out+='<g id="masses" fill="#242824">'+state.masses.map(m=>{const [x,y]=field.evaluate(m.x,m.y);return '<circle cx="'+fixed(x)+'" cy="'+fixed(y)+'" r="4"/>';}).join('')+'</g>';
 api.download('space-field.svg',out+'</g></svg>','image/svg+xml');
}
function exportDXF(){let out=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1015','0','ENDSEC','0','SECTION','2','TABLES','0','TABLE','2','LAYER','70','1','0','LAYER','2','TRAJECTORIES','70','0','62','7','6','CONTINUOUS','0','ENDTAB','0','ENDSEC','0','SECTION','2','ENTITIES'];
 for(const l of particles.map(trailPoints).filter(l=>l.length>1)){out.push('0','LWPOLYLINE','100','AcDbEntity','8','TRAJECTORIES','100','AcDbPolyline','90',String(l.length),'70','0');for(const [x,y] of l)out.push('10',fixed(x),'20',fixed(H-y));}out.push('0','ENDSEC','0','EOF');api.download('space-field-trajectories.dxf',out.join('\r\n')+'\r\n','application/dxf');
}
const commands=[
 ['Add mass',()=>addMass()],['Add particle',()=>addParticle()],
 ['Remove selected mass',()=>{if(state.masses.length){state.masses.splice(massIndex,1);massIndex=Math.max(0,Math.min(massIndex,state.masses.length-1));changed('mass');syncSelection();}}],
 ['Remove selected particle',()=>{if(state.particles.length){state.particles.splice(particleIndex,1);particleIndex=Math.max(0,Math.min(particleIndex,state.particles.length-1));changed('particle');syncSelection();}}],
 ['Populate random particles (replace)',()=>{state.particles=seededParticles(state.seed,state.count);particleIndex=0;changed('particle');setTool('particle');}],
 ['Clear particles',()=>{state.particles=[];particleIndex=0;changed('particle');syncSelection();}],
 ['Play / pause simulation',()=>setPlaying(!playing)],['Step simulation',()=>{setPlaying(false);advance(4);}],['Reset simulation',reset],
 ['Export SVG drawing',exportSVG],['Export DXF trajectories',exportDXF],
 ['Reset to default study',()=>{state=clone(PRESETS.flyby);$('sp-preset').value='flyby';massIndex=particleIndex=0;sync();}]
];
sync();
return {commands,snapshot:()=>({format:'space-field@1',state:clone(state)}),load(data){state=validateSpace(data);massIndex=particleIndex=0;$('sp-preset').value='custom';sync();},resume(){visible=true;request();},suspend(){visible=false;setPlaying(false);drag=null;if(frame)cancelAnimationFrame(frame);frame=0;}};

}});
})();
