import type {Files,Evaluation} from './portable-eval.ts';
import {validateProject,readFolder,writeFolder,syncDirection,sameFiles,type Folder,type Snapshot} from './project-folder.ts';
import {starterFiles,newProjectFiles,stressProjectFiles} from './portable-files.ts';
import {makeViewport,pickContains,type Pick} from './viewport.ts';
import {definitions,replaceSpan,editArgument,editDisplay,overrideMember,uniqueName,appendCommand,type Argument} from './portable-source.ts';
import {renderPage,viewMarks,viewSettings} from './portable-page.ts';
import {length,sub,unit,mul,memberAt,memberEntries,pathKey,keyPath,hasGeometry,isMemberSelection,selectionEntries,type Member,type Command,type Port,type Primitive,type V,type PageItem} from '../portable-project/core.ts';
import type {Gizmo} from './viewport.ts';
import {EditorState} from '@codemirror/state';
import {EditorView,lineNumbers,highlightActiveLine} from '@codemirror/view';
import {javascript} from '@codemirror/lang-javascript';
import {syntaxHighlighting,HighlightStyle} from '@codemirror/language';
import {tags} from '@lezer/highlight';
import {commandIcon} from './command-icons.ts';
import './style.css';
import './portable.css';
import './dependency.css';
import {dependencyGraph,depthColor,colorHex,type Graph} from './dependency-graph.ts';
import {addGraphEdges} from './dependency-graph-ui.ts';
import type {Mark} from './portable-page.ts';
import {traceModel} from './trace-model.ts';
const root=document.querySelector<HTMLElement>('#app')!;
root.innerHTML=`<header><h1>Dependency Navigation Lab</h1><button id="dependency-mode" aria-pressed="false">Scan</button><button id="trace-mode" aria-pressed="false">Trace</button><span class="spacer"></span><select id="representation" aria-label="Active representation"><option value="">Model</option></select><button id="run">Run</button><button id="undo">Undo</button><button id="redo">Redo</button><select id="sample" aria-label="Load example"><option value="">Examples</option><option value="commands">Command examples</option><option value="stress">6,000 panels</option></select><button id="new">New project</button><button id="open">Open project</button><button id="save">Save project</button><button id="export">Export project</button><button id="zoom" title="Frame selection or fit visible geometry (F)">Zoom</button><button id="isolate-mode" aria-pressed="false">Isolate</button><button id="source-toggle">Source</button><button id="command">Commands</button><button id="inspector-toggle">Inspector</button></header>
<div id="stage"><section id="palette"><div class="caps">Commands</div><input id="filter" placeholder="Find command" aria-label="Find command"><div id="choices" class="choices"></div></section><div id="left-resize" class="split vertical" role="separator" tabindex="0"></div>
<div class="scene-column"><div id="viewport"><div class="viewport-caption caps">Perspective</div><div id="dependency-bar" hidden></div><div id="pickbar" hidden></div><div id="isolation-bar" hidden><strong>Isolation active</strong><button id="exit-isolate">Exit isolation</button></div><div class="viewport-hint">Click a result to inspect it. Orbit with drag.</div></div><section id="review" hidden></section><div id="source-resize" class="split horizontal" role="separator" tabindex="0"></div><div id="source"><div class="source-top"><select id="file-select" aria-label="Source file"></select><button id="download-file">Download file</button></div><div id="code" aria-label="Project source"></div></div></div>
<div id="right-resize" class="split vertical" role="separator" tabindex="0"></div><aside id="model-sidebar"><div class="index"><div class="index-head"><div class="caps">Explorer</div><label><input type="checkbox" id="visible-only"> Visible only</label></div><div class="dep-index-head"><button id="graph-toggle" aria-pressed="false">Graph</button><select id="graph-scope" aria-label="Graph scope"><option value="">All definitions</option></select></div><div id="entry-list" role="listbox"></div></div><div id="explorer-resize" class="split horizontal" role="separator" tabindex="0"></div><div id="inspect" class="inspect"></div></aside></div><footer><span class="caps">Project</span><span id="status" role="status"></span><span class="spacer"></span><span id="attached-folder" aria-label="Project folder">No folder</span></footer><dialog id="sync-choice"><form method="dialog"><h2>Both sources changed</h2><p>Choose which version to keep. App changes overwrite matching project files only; unrelated folder files are preserved.</p><div class="portable-actions"><button value="push">Push app changes</button><button value="pull">Pull folder changes</button><button value="cancel">Cancel</button></div></form></dialog>`;
const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;return x};
const button=(text:string,run:()=>void,cls='')=>{const b=el('button',text,cls);b.onclick=run;return b};
type Draft={descriptor:Command;name:string;args:string[];pending:Record<string,V>};
type PickTarget={port:Port;index:number;edit?:string};
let representation='';
let placementSelection:number|undefined;
let multi:Pick[]=[];
let files:Files={...starterFiles},filename='project.ts',model:Evaluation={values:{},commands:[],display:[],groups:{}},selection:Pick={name:'panels'},worker:Worker|undefined,revision=0,ready=false,first=true,busy=false;
let draft:Draft|undefined,pickTarget:PickTarget|undefined,preview:Evaluation|undefined,revealed=new Set<string>(),isolated=false,movePoint=false,undoStack:Files[]=[],redoStack:Files[]=[],lastRun:Files={...files};
const code=$('#code'),fileSelect=$<HTMLSelectElement>('#file-select');
let syncingEditor=false;
const projectHighlight=HighlightStyle.define([
 {tag:[tags.keyword,tags.operatorKeyword,tags.modifier],color:'var(--syntax-keyword)'},
 {tag:[tags.string,tags.special(tags.string)],color:'var(--syntax-string)'},
 {tag:[tags.number,tags.bool,tags.null],color:'var(--syntax-number)'},
 {tag:[tags.comment,tags.lineComment,tags.blockComment],color:'var(--syntax-comment)',fontStyle:'italic'},
 {tag:[tags.function(tags.variableName),tags.function(tags.propertyName),tags.definition(tags.variableName)],color:'var(--syntax-function)'},
 {tag:[tags.typeName,tags.className,tags.namespace],color:'var(--syntax-type)'},
 {tag:[tags.variableName,tags.propertyName,tags.name],color:'var(--ink)'},
 {tag:[tags.operator,tags.punctuation,tags.bracket],color:'var(--muted)'}
]);
const editor=new EditorView({parent:code,state:EditorState.create({doc:files[filename],extensions:[lineNumbers(),highlightActiveLine(),javascript({typescript:true}),syntaxHighlighting(projectHighlight),EditorView.theme({'&':{background:'var(--well)',color:'var(--ink)',height:'100%',fontSize:'12px'},'.cm-gutters':{background:'var(--shell)',color:'var(--muted)',borderColor:'var(--border)'},'.cm-activeLine,.cm-activeLineGutter':{background:'var(--hover)'}}),EditorView.updateListener.of(u=>{if(u.docChanged&&!syncingEditor){files[filename]=u.state.doc.toString();ready=false;draft=undefined;pickTarget=undefined;preview=undefined;status('Source changed – Run to evaluate');render()}})]})});
function updateEditor(value:string){syncingEditor=true;editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:value}});syncingEditor=false}
const source=()=>files['project.ts'];
function status(text:string,error=false){$('#status').textContent=text;$('#status').className=error?'error':'ok'}
function setFiles(next:Files,focus=filename){files={...next};filename=Object.hasOwn(files,focus)?focus:'project.ts';fileSelect.replaceChildren(...Object.keys(files).map(k=>{const o=el('option',k);o.value=k;return o}));fileSelect.value=filename;updateEditor(files[filename]??'');}
function current(name:string){return model.values[name]}
type DepMode='normal'|'scan'|'trace'|'edit';
let depMode:DepMode='normal',graphEnabled=false,graphBefore=false,scanLevel=0,scanCumulative=false,depContext=false,graphScope='';
let traceAnchor:Pick={name:''},traceDirection:'upstream'|'downstream'='upstream',traceRadius=1,graphScopeBefore='',isolationBefore=false,revealBefore=new Set<string>(),pageBefore='';
let cachedGraph:Graph|undefined,graphModel:Evaluation|undefined,graphSource='';
function graph(){const text=lastRun['project.ts']??source();if(!cachedGraph||graphModel!==model||graphSource!==text){cachedGraph=dependencyGraph(text,model);graphModel=model;graphSource=text}return cachedGraph}
let traceCache:ReturnType<typeof traceModel>|undefined,traceCacheModel:Evaluation|undefined,traceCacheKey='';
function traceInfo(){const key=JSON.stringify([traceAnchor,traceDirection,graphSource]);if(!traceCache||traceCacheModel!==model||traceCacheKey!==key){traceCache=traceModel(model,graph(),traceAnchor,traceDirection);traceCacheModel=model;traceCacheKey=key}return traceCache}
function focused(){return depMode==='trace'||depMode==='edit'}
function scopedRows(){const g=graph(),group=model.groups[graphScope];if(focused()){const t=traceInfo();return g.order.filter(n=>t.distance.has(n))}return g.order.filter(n=>!graphScope||group?.includes(n))}
function maxScan(){return Math.max(0,...scopedRows().map(n=>graph().nodes.get(n)?.depth??0))}
function scanNames(){const g=graph();return scopedRows().filter(n=>{const d=g.nodes.get(n)!.depth;return d!==null&&(scanCumulative?d<=scanLevel:d===scanLevel)})}
function dependencyNames(){return depMode==='scan'?new Set(scanNames()):focused()?new Set([...traceInfo().distance].filter(([,d])=>d<=traceRadius).map(([n])=>n)):new Set(scopedRows())}
function setDependencyMode(mode:DepMode){
 if(mode!=='normal'&&depMode==='normal'){graphBefore=graphEnabled;graphScopeBefore=graphScope;isolationBefore=isolated;revealBefore=new Set(revealed);pageBefore=current(representation)?.kind==='page'?representation:'';graphEnabled=true;isolated=false;movePoint=false;revealed.clear()}
 if(mode==='normal'){graphEnabled=graphBefore;graphScope=graphScopeBefore;isolated=isolationBefore&&!!selection.name;revealed=revealBefore;movePoint=false;if(pageBefore&&current(pageBefore))representation=pageBefore;pageBefore=''}
 if(mode!=='normal'&&current(representation)?.kind==='page')representation='';
 depMode=mode;scanLevel=Math.min(scanLevel,maxScan());render();
}
function startTrace(){if(!selection.name){status('Select geometry or a definition to trace',true);return}traceAnchor={...selection};traceDirection='upstream';traceRadius=1;setDependencyMode('trace')}
function stepTrace(delta:number){traceRadius=Math.max(0,Math.min(Math.max(0,...traceInfo().distance.values()),traceRadius+delta));movePoint=false;render()}
function stepScan(delta:number){scanLevel=Math.max(0,Math.min(maxScan(),scanLevel+delta));render()}
function shadeMark(mark:Mark,color:number,opacity:number):Mark{return {...mark,label:opacity<.55?undefined:mark.label,primitive:{...mark.primitive,color,opacity:Math.min(mark.primitive.opacity??1,opacity)}}}
function dependencyMarks(evaluation:Evaluation):Mark[]{
 if(focused())return focusedMarks(evaluation);
 const g=graph(),active=scanNames(),inactive=depContext?scopedRows().filter(n=>!active.includes(n)):[];
 return marks(evaluation,[...active,...inactive]).map(m=>{const on=active.includes(m.pick.name);return shadeMark(m,on?depthColor(g.nodes.get(m.pick.name)?.depth??null):0x8a8d92,on?1:.12)})
}
function traceColor(distance:number){return [0x4298e3,0x22b3a2,0x81ad54,0xd7af51,0xd5825d,0xb08bc4,0x9a9bb3][Math.min(6,distance)]}
function focusedMarks(evaluation:Evaluation):Mark[]{
 const t=traceModel(evaluation,graph(),traceAnchor,traceDirection);if(t.missing)return [];
 const names=[...t.distance].filter(([,d])=>d<=traceRadius).sort((a,b)=>a[1]-b[1]).map(([n])=>n);
 const main=viewMarks(evaluation,{objects:names,camera:'axon',colors:{}},t.limits).map(m=>{const d=t.distance.get(m.pick.name)??traceRadius;return shadeMark(m,traceColor(d),Math.max(.42,1-d*.10))});
 // Real local guide segments: only the four edges of the actual generated cell. Each picks its named source guide.
 if(t.local&&traceDirection==='upstream'){
  const cell=memberAt(evaluation.values[t.local.cellSource],[t.local.cellId]),q=cell?.geometry.find(p=>p.type==='quad')?.points;
  if(q?.length===4){const ends=[[0,3],[1,2],[0,1],[3,2]];for(const [n,i] of t.local.guidePaths){const d=t.distance.get(n);if(d!==undefined&&d<=traceRadius){const [a,b]=ends[i];main.push({pick:{name:n},primitive:{type:'line',points:[q[a],q[b]],color:traceColor(d)},label:n})}}}
 }
 if(depContext){
  const contextNames=shownNames().filter(n=>!names.includes(n)&&!evaluation.values[n]?.members?.length&&evaluation.values[n]?.kind!=='selection');
  main.push(...marks(evaluation,contextNames).map(m=>shadeMark(m,0x979797,.12)));
  // Show other outputs of the selected collection in Edit, sampled locally for the large fixture.
  if(depMode==='edit'&&traceAnchor.member){const root=evaluation.values[traceAnchor.name],members=root?.members??[],path=keyPath(traceAnchor.member),at=members.findIndex(m=>m.id===path[0]);if(at>=0){const nearby=members.length>200?members.slice(Math.max(0,at-12),at+13):members;const paths=nearby.filter(m=>m.id!==path[0]).map(m=>[m.id]);main.push(...viewMarks(evaluation,{objects:[traceAnchor.name],camera:'axon',colors:{}},new Map([[traceAnchor.name,paths]])).map(m=>shadeMark(m,0x9ba0a5,.30)))}}
 }
 return main;
}
function renderTraceBar(bar:HTMLElement){
 const t=traceInfo(),max=Math.max(0,...t.distance.values());traceRadius=Math.min(traceRadius,max);
 const targetName=traceAnchor.name+(traceAnchor.member?' / '+keyPath(traceAnchor.member).join(' / '):'');
 const target=el('span',targetName,'dep-target');target.title=targetName;
 const upstream=button('Inputs',()=>{traceDirection='upstream';traceRadius=1;render()});const downstream=button('Consumers',()=>{traceDirection='downstream';traceRadius=1;render()});
 upstream.setAttribute('aria-pressed',String(traceDirection==='upstream'));downstream.setAttribute('aria-pressed',String(traceDirection==='downstream'));
 const prev=button('−',()=>stepTrace(-1));prev.setAttribute('aria-label','Fewer levels');prev.disabled=traceRadius===0;
 const next=button('+',()=>stepTrace(1));next.setAttribute('aria-label','More levels');next.disabled=traceRadius===max;
 const distance=el('output','Distance '+traceRadius+' / '+max);distance.id='trace-level';
 const slider=el('input');slider.type='range';slider.min='0';slider.max=String(max);slider.value=String(traceRadius);slider.setAttribute('aria-label','Dependency distance');slider.onchange=()=>{traceRadius=Number(slider.value);movePoint=false;render()};
 const context=button(depContext?'Context on':'Context off',()=>{depContext=!depContext;render()});context.setAttribute('aria-pressed',String(depContext));
 const edit=button(depMode==='edit'?'Done editing':'Edit controls',()=>{if(depMode==='edit'){movePoint=false;setDependencyMode('trace')}else if(!t.missing){traceDirection='upstream';depContext=true;movePoint=false;setDependencyMode('edit')}});edit.setAttribute('aria-pressed',String(depMode==='edit'));edit.disabled=t.missing;downstream.disabled=depMode==='edit';
 bar.append(el('strong',depMode==='edit'?'Edit':'Trace'),target,button('Trace selected',startTrace),upstream,downstream,prev,slider,next,distance,context,edit,button('Exit',()=>setDependencyMode('normal')));
 const note=t.missing?'Target no longer resolves. Select a new target.':t.local&&traceDirection==='upstream'?'Local cell '+t.local.cellId+' • '+(t.local.guideNames.join(', ')||'generated guide sets')+' • shared inputs shown by definition':traceAnchor.member?'Definition-level consumers/inputs; exact member influence not established.':'Definition-level trace; branches shown by distance from target.';
 const legend=el('div','','dep-legend');for(let d=0;d<=traceRadius;d++){const item=el('span',d===0?'Target':String(d)+' hop'+(d===1?'':'s'));const chip=el('i','','dep-chip');chip.style.background=colorHex(traceColor(d));item.prepend(chip);legend.append(item)}
 if(t.aggregate.size)legend.append(el('span','Collections = aggregate rows'));bar.append(legend,el('small',note,'dep-note'));if(depMode==='edit'){const controls=handles();const area=el('div','','dep-focus-controls');area.append(el('small',controls.length+' editable handles • choose a control or click a handle in 3D','quiet'));for(const [i,h] of controls.entries()){const b=button(h.owner+': '+h.label,()=>{activeHandle=i;movePoint=true;if(h.owner){selection={name:h.owner};multi=[]}render()});b.setAttribute('aria-pressed',String(movePoint&&activeHandle===i));area.append(b)}bar.append(area)}
}

function renderDependencyBar(){
 const bar=$('#dependency-bar');bar.hidden=depMode==='normal';bar.replaceChildren();$('#dependency-mode').setAttribute('aria-pressed',String(depMode==='scan'));$('#dependency-mode').textContent=depMode==='scan'?'Exit scan':'Scan';$('#trace-mode').setAttribute('aria-pressed',String(focused()));$('#trace-mode').textContent=focused()?'Exit trace':'Trace';
 $('#graph-toggle').setAttribute('aria-pressed',String(graphEnabled));
 const scope=$<HTMLSelectElement>('#graph-scope');const groups=['',...Object.keys(model.groups)];if(!groups.includes(graphScope))graphScope='';
 if([...scope.options].map(o=>o.value).join('|')!==groups.join('|')){scope.replaceChildren(...groups.map(g=>{const o=el('option',g||'All definitions');o.value=g;return o}))}scope.value=graphScope;scope.disabled=focused();
 $('.viewport-hint').textContent=depMode==='normal'?'Scan construction · pick geometry → Trace → Edit controls':depMode==='scan'?'Arrow keys step levels · F frames visible geometry':depMode==='edit'?'Choose a control · drag to preview · release to commit · Esc cancels':'Pick a row or geometry to inspect · Trace selected changes the target';
 if(bar.hidden)return;if(focused()){renderTraceBar(bar);return}
 const count=maxScan();scanLevel=Math.min(scanLevel,count);
 const first=button('⏮',()=>{scanLevel=0;render()});first.setAttribute('aria-label','First level');const prev=button('‹',()=>stepScan(-1));prev.setAttribute('aria-label','Previous level');const next=button('›',()=>stepScan(1));next.setAttribute('aria-label','Next level');const last=button('⏭',()=>{scanLevel=count;render()});last.setAttribute('aria-label','Last level');
 first.disabled=prev.disabled=scanLevel===0;next.disabled=last.disabled=scanLevel===count;
 const output=el('output','Level '+scanLevel+' / '+count);output.id='dep-level';const slider=el('input');slider.type='range';slider.min='0';slider.max=String(count);slider.value=String(scanLevel);slider.setAttribute('aria-label','Computational depth');slider.onchange=()=>{scanLevel=Number(slider.value);render()};
 const cumulative=button(scanCumulative?'Cumulative':'One level',()=>{scanCumulative=!scanCumulative;render()});cumulative.setAttribute('aria-pressed',String(scanCumulative));
 const context=button(depContext?'Context on':'Context off',()=>{depContext=!depContext;render()});context.setAttribute('aria-pressed',String(depContext));
 bar.append(el('strong','Scan'),first,prev,slider,next,last,output,cumulative,context,button('Exit',()=>setDependencyMode('normal')));
 const legend=el('div','','dep-legend');for(let d=0;d<=count;d++){const item=el('span',String(d));const chip=el('i','','dep-chip');chip.style.background=colorHex(depthColor(d));item.prepend(chip);legend.append(item)}legend.append(el('span','? partial / unresolved'));bar.append(legend,el('small',scanNames().length+' definitions • arrows step through computation, not height','dep-note'));
}

function activeView(){return viewSettings(current(representation))}
function shownNames(){return activeView()?.objects??model.display}
function changeVisible(text:string,names:string[]){return activeView()?editArgument(text,representation,0,JSON.stringify([...new Set(names)])):editDisplay(text,names)}
function openRepresentation(name:string){if(depMode!=='normal')setDependencyMode('normal');placementSelection=undefined;representation=name;isolated=false;revealed.clear();movePoint=false;if(name&&current(name)){selection={name};multi=[]}render();const view=activeView();if(view)viewport.setCamera(view.camera)}
function descriptor(name:string){const def=definitions(source()).get(name);return model.commands.find(c=>c.name===def?.command)}
const samePick=(a:Pick,b:Pick)=>a.name===b.name&&a.member===b.member;
function selectedPicks(){return selection.name?[selection,...multi]:[]}
function clearSelection(){selection={name:''};multi=[];movePoint=false;revealed.clear();isolated=false;render()}
function choose(p:Pick,additive=false){if(pickTarget){const port=pickTarget.port;
 if(port.kind==='memberKeys'){
  const target=pickTarget,owner=target.edit?definitions(source()).get(target.edit)?.args[0]?.ref:draft?.args[0];
  if(!p.member||p.name!==owner){status('Pick a member of '+owner,true);return}
  const old=target.edit?definitions(source()).get(target.edit)?.args[target.index]?.literal:JSON.parse(draft?.args[target.index]??'[]');
  const paths=Array.isArray(old)?[...old]:[];const path=keyPath(p.member);if(!paths.some(q=>pathKey(q)===pathKey(path)))paths.push(path);
  pickTarget=undefined;if(target.edit){void commit(editArgument(source(),target.edit,target.index,JSON.stringify(paths)),{name:target.edit})}
  else if(draft){draft.args[target.index]=JSON.stringify(paths);preview=undefined;render();queuePreview()}return
 }
 if(current(p.name)&&compatible(p.name,port)){onPickReference(p.name);return}status('Choose a compatible '+port.label,true);return}if(additive){const list=selectedPicks(),at=list.findIndex(x=>samePick(x,p));if(at>=0)list.splice(at,1);else list.push(p);selection=list[0]??{name:''};multi=list.slice(1);if(!selection.name)isolated=false}
else{selection=p;multi=[];revealed.clear()}
if(depMode==='scan'){const d=graph().nodes.get(p.name)?.depth;if(d!=null&&!scanNames().includes(p.name))scanLevel=d}if(focused()){const d=traceInfo().distance.get(p.name);if(d!==undefined)traceRadius=Math.max(traceRadius,d)}activeHandle=0;movePoint=false;if(depMode==='edit'){const i=handles().findIndex(h=>h.owner===p.name);if(i>=0){activeHandle=i;movePoint=true}}render()}
function compatible(name:string,port:Port){const g=current(name);return !!g&&(!port.accept?.length||port.accept.includes(g.kind));}
function marks(evaluation:Evaluation,visible:string[]){return viewMarks(evaluation,{objects:visible,camera:'axon',colors:{}})}
function memberFor(p:Pick){const v=current(p.name);return v&&p.member?memberAt(v,keyPath(p.member)):undefined}
function expandedPicks(){
 return selectedPicks().flatMap(p=>{
  const v=current(p.name);if(!v||!isMemberSelection(v))return [p];
  const owner=Object.entries(model.values).find(([,value])=>value===v.target)?.[0];return owner?selectionEntries(v).map(({path})=>({name:owner,member:pathKey(path)})):[p];
 })
}
type HandlePlan=Gizmo&{owner?:string;rewrite:(p:V,d:V)=>string};
let activeHandle=0,dragPreview:Evaluation|undefined,dragGeneration=0,dragPlan:HandlePlan|undefined;
const numeric=(n:number)=>String(Number(n.toFixed(4)));
function handlesFor(name:string):HandlePlan[]{
 const v=current(name),cmd=descriptor(name),def=definitions(source()).get(name);
 if(!v||!cmd||!def)return [];
 const coord=(target:string,p:V)=>{let next=source();for(let i=0;i<3;i++)next=editArgument(next,target,i,numeric(p[i]));return next};
 const position=(target:string):V|undefined=>{const value=current(target);return value?.geometry?.[0]?.points.at(-1)};
 const validCoords=(target:string)=>definitions(source()).get(target)?.args.length===3&&definitions(source()).get(target)!.args.every(a=>typeof a.literal==='number');
 const shape=v.geometry?.find(p=>p.type==='line'),origin=shape?.points[0],end=shape?.points.at(-1),direction=origin&&end&&length(sub(end,origin))>0?unit(sub(end,origin)):undefined;
 const plans:HandlePlan[]=[];
 if(cmd.handle&&validCoords(name)&&position(name)){const pos=position(name)!;plans.push({label:cmd.handle==='point'?'Move point':'Rotate vector',mode:cmd.handle==='point'?'point':'vector',position:cmd.handle==='point'?pos:[0,0,0],direction:cmd.handle==='vector'?unit(pos):undefined,rewrite:(p,d)=>coord(name,cmd.handle==='point'?p:mul(d,length(pos)))})}
 for(const rule of cmd.handles??[]){const arg=def.args[rule.argument],target=arg?.ref;
  if(rule.mode==='point'&&target&&validCoords(target)&&position(target))plans.push({label:rule.label,mode:'point',position:position(target)!,rewrite:p=>coord(target,p)});
  if(rule.mode==='vector'&&target&&validCoords(target)&&position(target)&&origin&&direction)plans.push({label:rule.label,mode:'vector',position:origin,direction,rewrite:(_,d)=>coord(target,mul(d,length(position(target)!)))});
  if(rule.mode==='length'&&typeof arg?.literal==='number'&&origin&&end&&direction)plans.push({label:rule.label,mode:'length',position:end,direction,rewrite:p=>editArgument(source(),name,rule.argument,numeric(Math.max(.05,sub(p,origin).reduce((s,n,i)=>s+n*direction[i],0))))});
 }
 return plans.map(p=>({...p,owner:name}))
}
function handles():HandlePlan[]{
 if(depMode!=='edit')return selection.member||multi.length?[]:handlesFor(selection.name);
 const result:HandlePlan[]=[],seen=new Set<string>();const names=[...traceInfo().distance].filter(([,d])=>d<=traceRadius).map(([n])=>n);
 // Prefer point owners over their duplicate handles on derived curves, retain other declared controls.
 names.sort((a,b)=>Number(current(b)?.kind==='point')-Number(current(a)?.kind==='point'));
 for(const name of names)for(const plan of handlesFor(name)){const key=JSON.stringify([plan.mode,plan.position,plan.direction]);if(!seen.has(key)){seen.add(key);result.push(plan)}}return result;
}
let dragWorker:Worker|undefined,dragInFlight=false,dragPending:{text:string;session:number}|undefined;
function dragEvaluate(next:Files):Promise<Evaluation>{
 return new Promise((resolve,reject)=>{
  const w=dragWorker??=new Worker(new URL('./portable-worker.ts',import.meta.url),{type:'module'});
  const timeout=window.setTimeout(()=>{w.terminate();if(dragWorker===w)dragWorker=undefined;reject(Error('Preview timed out'))},12000);
  w.onmessage=e=>{clearTimeout(timeout);if(e.data.error)reject(Error(e.data.error));else resolve(e.data.result)};
  w.onerror=e=>{clearTimeout(timeout);w.terminate();if(dragWorker===w)dragWorker=undefined;reject(Error(e.message))};
  w.postMessage(next);
 });
}
function paintDrag(result:Evaluation){
 const selected=expandedPicks(),visibleNames=[...new Set(isolated?selected.map(p=>p.name):[...shownNames(),...revealed])];
 if(focused()){viewport.drawPrimitives(focusedMarks(result),selected[0],undefined,[],undefined,new Set(),selected.slice(1),true);return;}
 const liveView=viewSettings(result.values[representation]);let draw=liveView?viewMarks(result,{...liveView,objects:visibleNames}):marks(result,visibleNames);
 if(isolated)draw=draw.filter(m=>selected.some(p=>pickContains(p,m.pick)));
 viewport.drawPrimitives(draw,selected[0],undefined,[],undefined,new Set(),selected.slice(1));
}
async function pumpDrag(){
 if(dragInFlight||!dragPending)return;
 const next=dragPending;dragPending=undefined;dragInFlight=true;
 try{const r=await dragEvaluate({...files,'project.ts':next.text});
  if(next.session===dragGeneration&&dragPlan){dragPreview=r;paintDrag(r);status('Live preview — release to commit')}
 }catch{}finally{dragInFlight=false;if(dragPending)window.setTimeout(()=>void pumpDrag(),16)}
}
const viewport=makeViewport($('#viewport'),choose,i=>{activeHandle=i;movePoint=true;if(depMode==='edit'){const owner=handles()[i]?.owner;if(owner){selection={name:owner};multi=[]}}render()},(phase,p,d)=>{
 if(phase==='start'){dragGeneration++;dragPlan=handles()[activeHandle];dragPending=undefined;return}
 if(phase==='cancel'){dragGeneration++;dragPending=undefined;dragPlan=undefined;dragPreview=undefined;render();status('Live edit cancelled; source unchanged');return}
 if(!dragPlan||!ready)return;
 try{const next=dragPlan.rewrite(p,d);
  if(phase==='preview'){dragPending={text:next,session:dragGeneration};void pumpDrag()}
  else{dragGeneration++;dragPending=undefined;dragPlan=undefined;dragPreview=undefined;void commit(next,selection)}
 }catch(e){status(String(e),true)}
},p=>{
 if(!draft||!pickTarget||!pickTarget.port.accept?.includes('point'))return;
 const name=uniqueName(source()+Object.keys(draft.pending).join(' '),'point');draft.pending[name]=p;onPickReference(name);
},()=>{if(!draft&&!pickTarget)clearSelection()},p=>{if(draft||pickTarget)return;selection=p;multi=[];activeHandle=0;movePoint=true;render()});
function onPickReference(name:string){const target=pickTarget!;pickTarget=undefined;preview=undefined;if(target.edit){try{void commit(editArgument(source(),target.edit,target.index,name),{name:target.edit})}catch(e){status(String(e),true)}}else if(draft){draft.args[target.index]=name;nextPick();render();queuePreview()}}
function nextPick(){if(!draft)return;const i=draft.descriptor.ports.findIndex((p,i)=>p.kind==='reference'&&!draft!.args[i]);pickTarget=i>=0?{port:draft.descriptor.ports[i],index:i}:undefined}
let previewTimer=0,previewGeneration=0;
function queuePreview(){clearTimeout(previewTimer);const generation=++previewGeneration;if(draft&&draft.args.every(Boolean))previewTimer=window.setTimeout(()=>void previewDraft(generation),100)}
function start(c:Command){if(!ready||busy)return;if(depMode!=='normal')setDependencyMode('normal');movePoint=false;draft={descriptor:c,name:uniqueName(source(),c.name),args:c.ports.map(p=>p.kind==='objects'?'['+selectedPicks().filter(x=>!x.member&&compatible(x.name,p)).map(x=>x.name).join(', ')+']':p.kind==='reference'?'':p.default===undefined?'':JSON.stringify(p.default)),pending:{}};
 const keys=c.ports.findIndex(p=>p.kind==='memberKeys');
 if(keys>=0&&selection.name&&compatible(selection.name,c.ports[0])){draft.args[0]=selection.name;draft.args[keys]=JSON.stringify(selectedPicks().filter(p=>p.name===selection.name&&p.member).map(p=>keyPath(p.member!)))}
 preview=undefined;nextPick();render();queuePreview()
}
function cancel(){clearTimeout(previewTimer);previewGeneration++;draft=undefined;pickTarget=undefined;preview=undefined;render()}
function rawInput(port:Port,text:string):string{
 if(port.kind==='number'){if(text.trim()===''||!Number.isFinite(Number(text)))throw Error('Enter a finite number');return String(Number(text))}
 if(port.kind==='string')return JSON.stringify(text);
 if(['json','references','placements','guides'].includes(port.kind))return JSON.stringify(JSON.parse(text));
 return text;
}
function inputControl(port:Port,value:string,update:(text:string)=>void,opts:{editable:boolean;pick:()=>void;follow?:()=>void;pending?:string[];mixed?:boolean;batch?:boolean;guideSet?:string;memberRoot?:string}){
 const box=el('div','','portable-edit'),label=el('label',port.label);box.append(label);
 if(port.kind==='reference'){
  const select=el('select');select.setAttribute('aria-label',port.label);const empty=el('option','Choose…');empty.value='';select.append(empty);
  const names=[...Object.keys(model.values).filter(n=>compatible(n,port)),...(opts.pending??[])];for(const name of new Set(names)){const o=el('option',name);o.value=name;select.append(o)}
  if(value&&!names.includes(value)){const o=el('option',value+' (expression)');o.value=value;select.append(o)}
  select.value=opts.mixed?'':value;select.disabled=!opts.editable;select.onchange=()=>{if(select.value)update(select.value)};box.append(select);
  const actions=el('div','','portable-actions');const pick=button('Pick '+port.label,opts.pick);pick.disabled=!opts.editable;if(!opts.batch)actions.append(pick);if(opts.follow)actions.append(button('Follow '+port.label,opts.follow));box.append(actions);
 }else if(port.kind==='memberKeys'){
  let paths:string[][]=[];try{paths=JSON.parse(value)||[]}catch{}
  if(!Array.isArray(paths))paths=[];
  const owner=opts.memberRoot?current(opts.memberRoot):undefined;
  paths.forEach((path,i)=>{
   const row=el('div','','selected-member-row'),name=el('span',path.join(' / '));
   if(owner&&!memberAt(owner,path))name.classList.add('error');
   const remove=button('Remove',()=>update(JSON.stringify(paths.filter((_,j)=>i!==j))));remove.disabled=!opts.editable;row.append(name,remove);box.append(row)
  });
  const pick=button('Pick member',opts.pick);pick.disabled=!opts.editable||!owner;box.append(pick);
  if(!paths.length)box.append(el('small','Pick generated members in the viewport.','quiet'));
 }else if(port.kind==='guideRefs'){
  const names=value.trim().slice(1,-1).split(',').map(n=>n.trim()).filter(Boolean);
  const writeList=(next:string[])=>update('['+next.join(', ')+']');
  const positions=()=>names.map(n=>Number(current(n)?.properties?.at));
  const defs=definitions(source());
  const changePosition=(n:string,at:number)=>{try{void commit(editArgument(source(),n,1,String(at)),selection)}catch(e){status(String(e),true)}};
  names.forEach((n,i)=>{
   const row=el('div','','guide-ref-row'),p=current(n)?.properties,link=button(String(p?.id??n),()=>followInput(n));link.title='Follow '+n;
   const pos=el('input');pos.type='number';pos.min='0';pos.max='1';pos.step='.01';pos.value=String(p?.at??'');pos.setAttribute('aria-label','Guide '+n+' position');
   pos.disabled=!opts.editable||!opts.guideSet||typeof defs.get(n)?.args[1]?.literal!=='number';
   pos.onchange=()=>changePosition(n,Number(pos.value));
   const swap=(delta:number)=>{const j=i+delta,other=names[j];if(!opts.guideSet)return;try{
    let next=source(),a=positions();next=editArgument(next,n,1,String(a[j]));next=editArgument(next,other,1,String(a[i]));const list=[...names];[list[i],list[j]]=[list[j],list[i]];
    next=editArgument(next,opts.guideSet,0,'['+list.join(', ')+']');void commit(next,selection)
   }catch(e){status(String(e),true)}};
   const up=button('↑',()=>swap(-1)),down=button('↓',()=>swap(1)),remove=button('×',()=>writeList(names.filter((_,j)=>j!==i)));
   up.title='Move '+n+' earlier';down.title='Move '+n+' later';remove.title='Remove guide '+n;
   up.disabled=!opts.editable||!opts.guideSet||i===0;down.disabled=!opts.editable||!opts.guideSet||i===names.length-1;remove.disabled=!opts.editable||names.length<=2;
   row.append(link,pos,up,down,remove);box.append(row)
  });
  const available=Object.keys(model.values).filter(n=>compatible(n,port)&&!names.includes(n));
  if(available.length){const list=el('select');list.setAttribute('aria-label','Add existing guide');const blank=el('option','Add existing guide…');blank.value='';list.append(blank);
   for(const n of available){const opt=el('option',n);opt.value=n;list.append(opt)}
   list.disabled=!opts.editable;list.onchange=()=>{if(list.value)writeList([...names,list.value].sort((a,b)=>Number(current(a).properties?.at)-Number(current(b).properties?.at)))};box.append(list)
  }
  if(opts.guideSet){const add=button('Add guide',()=>{try{
   const d=definitions(source()).get(opts.guideSet!)!;const at=positions();let i=1;for(let j=2;j<at.length;j++)if(at[j]-at[j-1]>at[i]-at[i-1])i=j;
   const operation=port.accept?.[0]??'bayGuide',id=uniqueName(source(),operation);
   const value=(at[i]+at[i-1])/2;const name=JSON.stringify(id);
   const list=[...names];list.splice(i,0,id);
   let next=replaceSpan(source(),d.args[0],'['+list.join(', ')+']');next=next.slice(0,d.from)+'export const '+id+' = '+operation+'('+name+', '+value+');\n'+next.slice(d.from);
   void commit(next,selection)
  }catch(e){status(String(e),true)}});add.disabled=!opts.editable||names.length<2;box.append(add)}
 }else if(port.kind==='objects'){
  const chosen=new Set(value.trim().slice(1,-1).split(',').map(n=>n.trim()).filter(Boolean));
  const emit=()=>update('['+[...chosen].join(', ')+']');
  for(const name of Object.keys(model.values).filter(n=>compatible(n,port))){
   const lab=el('label'),input=el('input');input.type='checkbox';input.checked=chosen.has(name);input.disabled=!opts.editable;
   input.setAttribute('aria-label',port.label+' '+name);input.onchange=()=>{if(input.checked)chosen.add(name);else chosen.delete(name);emit()};lab.append(input,document.createTextNode(' '+name));box.append(lab)
  }
 }else if(port.kind==='references'){
  let values:string[]=[];try{values=JSON.parse(value)}catch{};const chosen=new Set(Array.isArray(values)?values:[]);
  for(const [name,v] of Object.entries(model.values)){if(!hasGeometry(v))continue;const lab=el('label'),input=el('input');input.type='checkbox';input.checked=chosen.has(name);input.disabled=!opts.editable;input.setAttribute('aria-label',port.label+' '+name);input.onchange=()=>{if(input.checked)chosen.add(name);else chosen.delete(name);update(JSON.stringify([...chosen]))};lab.append(input,document.createTextNode(' '+name));box.append(lab)}
  }else if(port.kind==='guides'){
  let guides:{id:string;at:number}[]=[];try{guides=JSON.parse(value)}catch{}
  if(!Array.isArray(guides))guides=[];
  const emit=()=>update(JSON.stringify(guides));
  guides.forEach((g,i)=>{const row=el('div','','guide-row');
   const id=el('input');id.value=g.id;id.setAttribute('aria-label','Guide '+(i+1)+' ID');id.disabled=!opts.editable;id.onchange=()=>{g.id=id.value;emit()};
   const pos=el('input');pos.type='number';pos.min='0';pos.max='1';pos.step='.01';pos.value=String(g.at);pos.setAttribute('aria-label','Guide '+g.id+' position');pos.disabled=!opts.editable;pos.onchange=()=>{g.at=Number(pos.value);emit()};
   function move(increment:number){const j=i+increment;const a=guides[i],b=guides[j];guides[i]={...b,at:a.at};guides[j]={...a,at:b.at};emit()}
   const up=button('↑',()=>move(-1));up.title='Move '+g.id+' earlier';up.disabled=!opts.editable||i===0;const down=button('↓',()=>move(1));down.title='Move '+g.id+' later';down.disabled=!opts.editable||i===guides.length-1;
   const del=button('×',()=>{guides.splice(i,1);emit()});del.title='Remove guide '+g.id;del.disabled=!opts.editable||guides.length<=2;
   row.append(id,pos,up,down,del);box.append(row);
  });
  const add=button('Add guide',()=>{let i=1;for(let j=2;j<guides.length;j++)if(guides[j].at-guides[j-1].at>guides[i].at-guides[i-1].at)i=j;let at=(guides[i].at+guides[i-1].at)/2,n=1;while(guides.some(g=>g.id==='guide'+n))n++;guides.splice(i,0,{id:'guide'+n,at});emit()});add.disabled=!opts.editable||guides.length<2;box.append(add);
 }else if(port.kind==='placements'){
  let items:PageItem[]=[];try{items=JSON.parse(value)}catch{};if(!Array.isArray(items))items=[];
  const emit=()=>update(JSON.stringify(items));
  items.forEach((item,i)=>{const row=el('div','','placement-editor');row.classList.toggle('placement-selected',placementSelection===i);row.append(el('strong',item.type+' '+(item.ref??'')));
   if(item.type==='text'){const input=el('input');input.value=item.text??'';input.setAttribute('aria-label','Placement '+(i+1)+' text');input.disabled=!opts.editable;input.onchange=()=>{item.text=input.value;emit()};row.append(input)}
   else{const select=el('select');select.setAttribute('aria-label','Placement '+(i+1)+' reference');for(const [n,v] of Object.entries(model.values))if(v.kind===item.type){const o=el('option',n);o.value=n;select.append(o)}select.value=item.ref??'';select.disabled=!opts.editable;select.onchange=()=>{item.ref=select.value;emit()};row.append(select)}
   const coords=el('div','','placement-coords');for(const key of ['x','y','w','h']as const){const input=el('input');input.type='number';input.step='0.01';input.value=String(item[key]);input.setAttribute('aria-label','Placement '+(i+1)+' '+key);input.disabled=!opts.editable;input.onchange=()=>{item[key]=Number(input.value);emit()};const lab=el('label',key);lab.append(input);coords.append(lab)}row.append(coords);
   const remove=button('Remove placement '+(i+1),()=>{items.splice(i,1);emit()});remove.disabled=!opts.editable;row.append(remove);box.append(row)});
  const actions=el('div','','portable-actions');for(const kind of ['view','table','text']as const){const ref=Object.entries(model.values).find(([,v])=>v.kind===kind)?.[0];const b=button('Add '+kind+' placement',()=>{items.push({type:kind,...(kind==='text'?{text:'Text'}:{ref}),x:.05,y:.05,w:.4,h:.3});emit()});b.disabled=!opts.editable||kind!=='text'&&!ref;actions.append(b)}box.append(actions);
 }else if(port.options){
  const select=el('select');select.setAttribute('aria-label',port.label);for(const option of port.options){const o=el('option',option);o.value=option;select.append(o)}try{select.value=JSON.parse(value)}catch{select.value=value}select.disabled=!opts.editable;select.onchange=()=>update(JSON.stringify(select.value));box.append(select)
 }else{
  const input=el('input');input.setAttribute('aria-label',port.label);input.type=port.kind==='number'?'number':'text';input.step='any';
  try{input.value=port.kind==='string'?JSON.parse(value):value}catch{input.value=value}
  if(opts.mixed){input.value='';input.placeholder='Mixed'}input.disabled=!opts.editable;input.onchange=()=>{try{update(rawInput(port,input.value))}catch(e){status(String(e),true)}};box.append(input)
 }
 return box
}
function followInput(name:string){choose({name});if(!shownNames().includes(name)){revealed.add(name);render()}}
function renderBatch(host:HTMLElement){
 const picks=selectedPicks(),defs=definitions(source());host.append(el('h2',picks.length+' selected'),el('p',picks.map(p=>p.name+(p.member?' / '+p.member:'')).join(', '),'quiet'));
 const sources=picks.map(p=>({p,cmd:descriptor(p.name),def:defs.get(p.name),member:memberFor(p)}));
 const section=el('div','','portable-edit');section.append(el('div','Common editable inputs','caps'));host.append(section);
 if(sources.every(x=>x.member&&x.p.member&&keyPath(x.p.member).length===1&&x.cmd?.memberOverride)){
   const target=sources[0].cmd!.memberOverride!;
   if(sources.every(x=>x.cmd!.memberOverride!.property===target.property&&x.def?.args[x.cmd!.memberOverride!.argument]?.literal&&typeof x.def.args[x.cmd!.memberOverride!.argument].literal==='object')){
    const values=sources.map(x=>x.member!.properties[target.property]);const field=el('input');field.type='number';field.step='any';field.setAttribute('aria-label',target.label);field.value=values.every(v=>v===values[0])?String(values[0]):'';field.placeholder='Mixed';field.disabled=!ready||busy;
    field.onchange=()=>{try{if(!field.value.trim())return;let next=source();for(const x of sources)next=overrideMember(next,x.p.name,x.cmd!.memberOverride!.argument,x.member!.id,Number(field.value));void commit(next,selection)}catch(e){status(String(e),true)}};
    section.append(el('label',target.label),field);return
   }
 }
 if(sources.some(x=>x.p.member||!x.cmd||!x.def)){section.append(el('p','No common supported inputs.','quiet'));return}
 const first=sources[0];for(const [i,p] of first.cmd!.ports.entries()){
  if(!['number','string','reference'].includes(p.kind)||p.options)continue;
  const matched=sources.map(x=>{const j=x.cmd!.ports.findIndex(q=>q.label===p.label&&q.kind===p.kind&&!q.options&&JSON.stringify(q.accept??[])===JSON.stringify(p.accept??[]));return {name:x.p.name,index:j,arg:x.def!.args[j]}});
  if(matched.some(x=>!x.arg?.editable||(p.kind==='reference'?!x.arg.ref:x.arg.literal===undefined||typeof x.arg.literal!==p.kind)))continue;
  const mixed=matched.some(x=>x.arg.text!==matched[0].arg.text);
  section.append(inputControl(p,matched[0].arg.text,text=>{try{let next=source();for(const x of matched)next=editArgument(next,x.name,x.index,text);void commit(next,selection)}catch(e){status(String(e),true)}},{editable:ready&&!busy,pick:()=>{},mixed,batch:true}));
 }
 if(section.children.length===1)section.append(el('p','No common supported inputs.','quiet'));
}
function renderInspector(){
 const inspector=$('#inspect');inspector.replaceChildren(el('div',draft?'Creating':'Inspector','caps'));
 if(draft){const d=draft;const form=el('div');form.id='command-form';form.append(el('h2',d.descriptor.label));
 const name=el('input');name.setAttribute('aria-label','Object name');name.value=d.name;name.onchange=()=>{d.name=name.value;preview=undefined;queuePreview()};form.append(el('label','Name'),name);
 d.descriptor.ports.forEach((p,i)=>form.append(inputControl(p,d.args[i],v=>{d.args[i]=v;preview=undefined;nextPick();render();queuePreview()},{editable:true,memberRoot:p.kind==='memberKeys'?d.args[0]:undefined,pick:()=>{pickTarget={port:p,index:i};render()},pending:p.accept?.includes('point')?Object.keys(d.pending):[]})));
 const actions=el('div','','portable-actions');actions.append(button('Apply',()=>void applyDraft(),'primary'),button('Cancel',cancel));form.append(actions);inspector.append(form);return
 }
 if(multi.length){renderBatch(inspector);return}
 const v=current(selection.name);if(!v){inspector.append(el('p','Select geometry or a definition to inspect its inputs.','quiet'));return;}const member=memberFor(selection),def=definitions(source()).get(selection.name),cmd=descriptor(selection.name);
 const path=selection.member?keyPath(selection.member):[],nav=el('nav','','containment-nav');nav.setAttribute('aria-label','Containment');
 const crumb=(label:string,p:Pick)=>button(label,()=>choose(p),'breadcrumb');
 nav.append(crumb(selection.name,{name:selection.name}));
 for(let i=0;i<path.length;i++){nav.append(el('span','›','quiet'),crumb(path[i],{name:selection.name,member:pathKey(path.slice(0,i+1))}))}
 const children=(member??v).members??[];
 if(children.length){
  const menu=el('div','','child-list');menu.hidden=true;
  const toggle=button('›',()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden))},'breadcrumb child-toggle');toggle.setAttribute('aria-label','Choose child');toggle.setAttribute('aria-expanded','false');
  const search=el('input');search.placeholder='Filter children';search.setAttribute('aria-label','Filter children');menu.append(search);
  const list=el('div','','child-options');
  const updateChildren=()=>{const q=search.value.trim().toLowerCase(),matched=children.filter(c=>(c.id+' '+c.kind).toLowerCase().includes(q));list.replaceChildren(...matched.slice(0,80).map(c=>button(c.id,()=>choose({name:selection.name,member:pathKey([...path,c.id])}))));if(matched.length>80)list.append(el('small','Showing 80 of '+matched.length+'; filter to find a member.','quiet'))};
  search.oninput=updateChildren;updateChildren();menu.append(list);nav.append(toggle,menu);
 }
 inspector.append(nav,el('h2',member?member.id:selection.name),el('p',member?.kind??v.kind,'quiet'));
 if(member){const producer=Object.entries(model.values).find(([n,val])=>n!==selection.name&&memberEntries(val).some(e=>e.member===member));if(producer){const entry=memberEntries(producer[1]).find(e=>e.member===member)!;inspector.append(button('Follow '+producer[0],()=>choose({name:producer[0],member:pathKey(entry.path)})))}}
  if(def&&!cmd&&def.value.editable&&['number','string','boolean'].includes(v.kind)&&typeof def.value.literal!=='undefined'){
  const input=el('input');input.setAttribute('aria-label','Value');input.value=String(def.value.literal);input.disabled=!ready;
  input.onchange=()=>{try{const value=v.kind==='number'?Number(input.value):v.kind==='boolean'?input.value==='true':input.value;if(v.kind==='number'&&!Number.isFinite(value))throw Error('Not a finite number');void commit(replaceSpan(source(),def.value,JSON.stringify(value)),selection)}catch(e){status(String(e),true)}};inspector.append(input);
 }
 if(def&&cmd){if(!member){inspector.append(el('div','Inputs · '+cmd.label,'caps'));
 cmd.ports.forEach((p,i)=>{const a=def.args[i];if(!a)return;
 if(v.kind==='view'&&p.kind==='references'){inspector.append(el('p','Displayed objects: use Explorer visibility checkboxes.','quiet'));return;}
 const editable=ready&&!busy&&a.editable&&(p.kind==='reference'?!!a.ref:(p.kind==='objects'||p.kind==='guideRefs')?!!a.refs:a.literal!==undefined);
 inspector.append(inputControl(p,p.kind==='reference'?(a.ref??a.text):a.text,v=>{try{void commit(editArgument(source(),selection.name,i,v),selection)}catch(e){status(String(e),true)}},{editable,guideSet:p.kind==='guideRefs'?selection.name:undefined,memberRoot:p.kind==='memberKeys'?def.args[0]?.ref:undefined,pick:()=>{pickTarget={port:p,index:i,edit:selection.name};render()},follow:a.ref&&current(a.ref)?()=>followInput(a.ref!):undefined}));if(!editable){inspector.append(el('small','Computed or unsupported expression · read-only','quiet'));if(a.ref&&current(a.ref)&&p.kind!=='reference')inspector.append(button('Follow '+p.label,()=>followInput(a.ref!)))}});
 }
 const override=cmd.memberOverride;if(member&&path.length===1&&override){const a=def.args[override.argument],allowed=ready&&!busy&&!!a?.literal&&typeof a.literal==='object'&&!Array.isArray(a.literal);const field=el('input');field.type='number';field.step='any';field.setAttribute('aria-label',override.label);field.value=String(member.properties[override.property]??'');field.disabled=!allowed;
 const onChange=()=>{if(!field.value.trim()){status('Use Clear override to restore rule',true);return}try{void commit(overrideMember(source(),selection.name,override.argument,member.id,Number(field.value)),selection)}catch(e){status(String(e),true)}};field.onchange=onChange;const section=el('div','','portable-edit');section.append(el('label',override.label),field,button('Clear override',()=>{try{void commit(overrideMember(source(),selection.name,override.argument,member.id,undefined),selection)}catch(e){status(String(e),true)}}));inspector.append(section)}
 handles().forEach((h,i)=>{if(depMode==='edit'&&h.owner!==selection.name)return;const b=button(movePoint&&activeHandle===i?'Stop '+h.label.toLowerCase():h.label,()=>{movePoint=!(movePoint&&activeHandle===i);activeHandle=i;render()});b.disabled=!ready;inspector.append(b)})
 }
 const consumers=[...definitions(source()).values()].filter(d=>d.args.some(a=>a.ref===selection.name||a.refs?.includes(selection.name))).map(d=>d.name);if(!member&&consumers.length){inspector.append(el('div','Used by','caps'));for(const n of consumers)inspector.append(button(n,()=>choose({name:n})))}
 if(member?.source)inspector.append(el('p','Source member: '+member.source,'quiet'));
 const properties=member?.properties??v.properties??{};const result=el('details','','results');result.append(el('summary','Results'));
 const normalized=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
 for(const [k,val] of Object.entries(properties)){if(cmd?.ports.some((p,i)=>normalized(p.label)===normalized(k)&&def?.args[i]?.literal===val))continue;
 const row=el('div','','readout');row.append(el('strong',k+' '),el('span',typeof val==='object'?JSON.stringify(val):String(val)));result.append(row)}
 if(result.children.length>1)inspector.append(result);
 const actions=el('div','','portable-actions');if(v.kind==='view'||v.kind==='page')actions.append(button('Open '+v.kind,()=>openRepresentation(selection.name)));inspector.append(actions)

}
function render(){
 const renderStarted=performance.now();
 const rep=$<HTMLSelectElement>('#representation');rep.replaceChildren();const free=el('option','Model');free.value='';rep.append(free);
 for(const [name,v] of Object.entries(model.values))if(v.kind==='view'||v.kind==='page'){const o=el('option',v.kind+' · '+name);o.value=name;rep.append(o)}
 if(representation&&!current(representation))representation='';rep.value=representation;
 const previewValue=draft&&preview?.values[draft.name];const pageActive=!pickTarget&&(previewValue?previewValue.kind==='page':current(representation)?.kind==='page');$('#viewport').hidden=pageActive;$('#review').hidden=!pageActive;if(pageActive){
  const previewPage=previewValue?.kind==='page'&&preview&&draft;const pageName=previewPage?draft!.name:representation;
  const def=definitions(source()).get(pageName),cmd=descriptor(pageName),index=cmd?.ports.findIndex(p=>p.kind==='placements')??-1;
  const editable=!previewPage&&ready&&!busy&&index>=0&&Array.isArray(def?.args[index]?.literal);
  const selectPlacement=(i:number)=>{selection={name:pageName};multi=[];placementSelection=i;render()};
  renderPage($('#review'),previewPage?preview!:model,pageName,n=>{if(current(n)?.kind==='view')openRepresentation(n);else choose({name:n})},choose,editable?{
   selected:placementSelection,select:selectPlacement,edit:(i,item)=>{
    try{const items=[...def!.args[index].literal as PageItem[]];items[i]=item;selection={name:pageName};multi=[];placementSelection=i;void commit(editArgument(source(),pageName,index,JSON.stringify(items)),selection).then(success=>{if(!success)render()})}catch(e){status(String(e),true);render()}
   }
  }:undefined)
 }
 const list=$('#entry-list'),savedScroll=list.scrollTop;list.replaceChildren();renderDependencyBar();
 const graphActive=dependencyNames(),g=graph();const content=graphEnabled?el('div','','graph-content'):list;list.classList.toggle('graph-list',graphEnabled);if(graphEnabled)list.append(content);
 const visible=new Set(shownNames());const names=Object.keys(model.values);const grouped=new Set<string>();
 function row(name:string){if(!current(name)||grouped.has(name)||!graphEnabled&&$<HTMLInputElement>('#visible-only').checked&&!visible.has(name))return;grouped.add(name);const v=current(name);
 const wrapper=el('div','','explorer-row');wrapper.dataset.definition=name;if(graphEnabled){const node=g.nodes.get(name);wrapper.dataset.inputs=node?.inputs.join(',')??'';wrapper.classList.toggle('dep-active',graphActive.has(name));wrapper.classList.toggle('dep-dim',!graphActive.has(name));wrapper.style.setProperty('--dep-color',colorHex(depthColor(node?.depth??null)));wrapper.title=node?.incomplete?'Some source dependencies are unresolved or unsupported.':'';if(focused()){const t=traceInfo(),d=t.distance.get(name);wrapper.dataset.distance=String(d??'');wrapper.dataset.traceKind=t.aggregate.has(name)?'aggregate':t.local?.guideNames.includes(name)||t.local?.cellSource===name||t.local?.producer===name?'local':'shared';wrapper.style.setProperty('--dep-color',colorHex(traceColor(d??0)));wrapper.title+=(t.aggregate.has(name)?' Definition-level aggregate; member influence not resolved.':wrapper.dataset.traceKind==='local'?' Explicit local recipe provenance.':' Definition-level dependency.');}}const b=button('',()=>{},'entry');b.onclick=e=>choose({name},e.ctrlKey||e.metaKey||e.shiftKey);b.ondblclick=()=>{choose({name});activeHandle=0;movePoint=true;render()};b.role='option';b.setAttribute('aria-label',name+' '+v.kind);b.setAttribute('aria-selected',String(selectedPicks().some(p=>p.name===name)));const label=el('span',name,'id');if(graphEnabled){const depth=el('span',String(focused()?traceInfo().distance.get(name)??'?':g.nodes.get(name)?.depth??'?')+(g.nodes.get(name)?.incomplete?'?':''),'dep-index');label.prepend(depth)}b.append(label,el('span',v.kind,'kind'));
 if(hasGeometry(v)){
  const eye=el('input');eye.type='checkbox';eye.checked=visible.has(name);eye.setAttribute('aria-label','Show '+name+' in view');eye.disabled=!ready||busy||current(representation)?.kind==='page';eye.onchange=()=>{try{void commit(changeVisible(source(),eye.checked?[...shownNames(),name]:shownNames().filter(n=>n!==name)),selection)}catch(e){eye.checked=!eye.checked;status(String(e),true)}};wrapper.append(eye)
 }else wrapper.append(el('span','','no-eye'));
 wrapper.append(b);content.append(wrapper);
 
 }

 if(graphEnabled){const rows=scopedRows();rows.forEach(row);addGraphEdges(content,g,rows,graphActive,focused()?n=>traceColor(traceInfo().distance.get(n)??0):undefined)}else{
 for(const [group,entries] of Object.entries(model.groups)){if(!Array.isArray(entries))continue;const subset=entries.filter(n=>names.includes(n)&&(!$<HTMLInputElement>('#visible-only').checked||visible.has(n)));if(subset.length){list.append(el('div',group,'explorer-group'));subset.forEach(row)}}
 const rest=names.filter(n=>!grouped.has(n));if(rest.some(n=>!$<HTMLInputElement>('#visible-only').checked||visible.has(n))){list.append(el('div','Definitions','explorer-group'));rest.forEach(row)}}
 list.scrollTop=savedScroll;renderInspector();
 const choice=$('#choices');choice.replaceChildren();const q=$<HTMLInputElement>('#filter').value.toLowerCase();const categories=new Map<string,Command[]>();for(const c of model.commands.filter(c=>(c.label+' '+c.category).toLowerCase().includes(q))){const a=categories.get(c.category)??[];a.push(c);categories.set(c.category,a)}for(const [category,commands] of categories){choice.append(el('div',category,'caps'));for(const c of commands){const b=button(c.label,()=>start(c),'portable-command');b.prepend(commandIcon(c.name,c.category));b.disabled=!ready||busy;choice.append(b)}}
 const related=new Set(draft?draft.args.filter((a,i)=>draft!.descriptor.ports[i]?.kind==='reference'&&current(a)):definitions(source()).get(selection.name)?.args.flatMap(a=>a.ref?[a.ref]:[])??[]);
 const owner=pickTarget?.port.kind==='memberKeys'?(pickTarget.edit?definitions(source()).get(pickTarget.edit)?.args[0]?.ref:draft?.args[0]):undefined;
 const candidates=pickTarget?new Set(owner?[owner]:Object.keys(model.values).filter(n=>compatible(n,pickTarget!.port))):undefined;
 const selected=expandedPicks();const effective=isolated?selected.map(p=>p.name):[...shownNames(),...revealed];const visibleNames=[...new Set([...(owner?[owner]:[]),...effective,...(draft||pickTarget?related:[]),...candidates??[]])];let draw=depMode!=='normal'&&!draft&&!pickTarget?[]:activeView()?viewMarks(model,{...activeView()!,objects:visibleNames}):marks(model,visibleNames);
 if(isolated&&!draft&&!pickTarget)draw=draw.filter(m=>selected.some(p=>pickContains(p,m.pick)));
 if(preview&&draft){const projected=viewSettings(preview.values[draft.name]);draw=projected?viewMarks(preview,projected):draw.concat(marks(preview,[...Object.keys(draft.pending),draft.name]))}
 if(draft)for(const [name,p] of Object.entries(draft.pending))draw.push({pick:{name},primitive:{type:'point',points:[p],color:0xf0a02b},label:name});
 if(depMode!=='normal'&&!draft&&!pickTarget)draw=dependencyMarks(dragPreview??model);
 const rules=handles();const gizmo=movePoint?rules[activeHandle]:undefined;
 if(dragPreview&&depMode==='normal')draw=activeView()?viewMarks(dragPreview,{...activeView()!,objects:visibleNames}):marks(dragPreview,visibleNames);
 if(!pageActive){viewport.drawPrimitives(draw,selected[0],candidates,movePoint||depMode==='edit'?rules:[],movePoint?activeHandle:undefined,depMode==='normal'?related:new Set(),selected.slice(1),depMode!=='normal');viewport.useGizmo(gizmo)}
 $('#isolation-bar').hidden=!isolated;$('#isolate-mode').setAttribute('aria-pressed',String(isolated));
 const bar=$('#pickbar');bar.hidden=!pickTarget&&!draft;bar.replaceChildren();if(!bar.hidden){bar.append(el('span',pickTarget?'Pick '+pickTarget.port.label+(pickTarget.port.accept?.includes('point')?' or click empty ground':''):preview?'Preview ready · Apply to commit':'All required inputs entered · Apply to commit'),el('span','','spacer'),button('Cancel',cancel))}
 for(const id of ['new','open','save','export','sample'])$<HTMLButtonElement>('#'+id).disabled=busy;
 $<HTMLButtonElement>('#undo').disabled=!undoStack.length||busy;$<HTMLButtonElement>('#redo').disabled=!redoStack.length||busy;root.dataset.renderMs=(performance.now()-renderStarted).toFixed(2);
}
function runFiles(next:Files):Promise<Evaluation>{
 const id=++revision;
 return new Promise((resolve,reject)=>{const w=new Worker(new URL('./portable-worker.ts',import.meta.url),{type:'module'});worker=w;
 const end=()=>{clearTimeout(timeout);w.terminate();if(worker===w)worker=undefined};
 const fail=(message:string)=>{end();reject(Error(message))};
 const timeout=window.setTimeout(()=>fail('Project evaluation timed out; last result retained'),12000);
 w.onerror=e=>fail(e.message||'Worker evaluation failed');
 w.onmessage=e=>{if(e.data.error){fail(e.data.error);return}end();resolve(e.data.result)};
 w.postMessage(next);
 });
}
function showResult(result:Evaluation,frame=false){const oldCamera=activeView()?.camera;model=result;ready=true;if(selection.name&&!current(selection.name)){selection={name:''};multi=[];isolated=false}const missing=!!selection.member&&!memberFor(selection);if(missing)selection={name:selection.name};multi=multi.filter(p=>current(p.name)&&(!p.member||memberFor(p)));render();const nextCamera=activeView()?.camera;if(nextCamera&&nextCamera!==oldCamera)viewport.setCamera(nextCamera);if(first||frame){viewport.frameAll();first=false}status('Valid executable project · '+Object.keys(model.values).length+' definitions'+(missing?' · selected member no longer resolves':''))}
async function evaluate(frame=false,record=false){if(busy)return false;busy=true;ready=false;status('Evaluating project…');try{const result=await runFiles(files);if(record&&JSON.stringify(lastRun)!==JSON.stringify(files)){undoStack.push(lastRun);redoStack=[]}lastRun={...files};busy=false;showResult(result,frame);return true}catch(e){busy=false;status(String(e),true);render();return false}}
async function commit(next:string,select=selection){if(busy||!ready){status('Run the source before editing',true);return false}if(next===source())return true;busy=true;status('Evaluating edit…');try{const changed={...files,'project.ts':next};const result=await runFiles(changed);undoStack.push({...files});redoStack=[];setFiles(changed,"project.ts");lastRun={...files};if(!samePick(selection,select))multi=[];selection=select;draft=undefined;preview=undefined;pickTarget=undefined;busy=false;showResult(result);return true}catch(e){busy=false;status(String(e),true);return false}}
function draftSource(){const d=draft!;return appendCommand(source(),d.name,d.descriptor.name,d.args,d.pending)}
async function previewDraft(generation=previewGeneration){if(!draft||busy||!draft.args.every(Boolean))return;const d=draft;try{const candidate=await runFiles({...files,'project.ts':draftSource()});if(generation!==previewGeneration||draft!==d||busy)return;preview=candidate;render();status('Preview only – source unchanged')}catch(e){if(generation===previewGeneration&&draft===d){preview=undefined;render();status(String(e),true)}}}
async function applyDraft(){if(!draft||busy)return;try{const d=draft,raw=draftSource();clearTimeout(previewTimer);previewGeneration++;busy=true;status('Preparing command…');const trial=await runFiles({...files,'project.ts':raw});busy=false;const newObject=trial.values[d.name];const geometry=!!newObject&&!isMemberSelection(newObject)&&hasGeometry(newObject);const names=[...shownNames(),...Object.keys(d.pending),...(geometry?[d.name]:[])];const next=geometry||Object.keys(d.pending).length?changeVisible(raw,names):raw;await commit(next,{name:d.name})}catch(e){busy=false;status(String(e),true)}}
async function history(back:boolean){if(busy)return;const from=back?undoStack:redoStack,to=back?redoStack:undoStack;if(!from.length)return;to.push({...files});setFiles(from.pop()!);cancel();await evaluate()}
function download(name:string,data:string,type='text/plain'){const url=URL.createObjectURL(new Blob([data],{type}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
let folder:Folder|undefined,baseline:Snapshot|undefined,cleanProject:Files={...starterFiles};
const picker=()=> (window as unknown as {showDirectoryPicker?:(options:{mode:'readwrite'})=>Promise<Folder>}).showDirectoryPicker;
function attachFolder(next:Folder|undefined,base?:Snapshot){
 folder=next;baseline=base;cleanProject={...files};$('#attached-folder').textContent=next?next.name:'No folder';
}
function unsaved(){return !sameFiles(files,baseline?.app??cleanProject)}
function allowReplace(){return !unsaved()||confirm('This project has unsaved source changes. Continue without saving? Choose Cancel to save first.')}
function folderPicker(){
 const choose=picker();if(!choose){status('This browser does not support folder access. Use a compatible desktop browser to open, save or export a project.',true);return}
 return choose
}
async function applyFiles(next:Files,reset:boolean){
 const validated=validateProject(next);const result=await runFiles(validated);
 if(reset){depMode='normal';graphEnabled=false;graphScope='';traceAnchor={name:''};undoStack=[];redoStack=[];representation='';selection={name:''};multi=[];revealed.clear();isolated=false;placementSelection=undefined}
 else{undoStack.push({...files});redoStack=[]}
 draft=undefined;pickTarget=undefined;preview=undefined;movePoint=false;setFiles(validated,'project.ts');lastRun={...files};showResult(result,reset)
}
$<HTMLSelectElement>('#sample').onchange=async e=>{const select=e.target as HTMLSelectElement,key=select.value;select.value='';if(!key||busy||!allowReplace())return;try{busy=true;status('Loading example.');await applyFiles(key==='stress'?stressProjectFiles():starterFiles,true);attachFolder(undefined)}catch(e){status(String(e),true)}finally{busy=false;render()}};
$('#new').onclick=async()=>{
 if(busy||!allowReplace())return;
 try{busy=true;await applyFiles(newProjectFiles(),true);attachFolder(undefined);status('New executable project · ready to create')}
 catch(e){status(String(e),true)}finally{busy=false;render()}
};
$('#open').onclick=async()=>{
 if(busy||!allowReplace())return;
 const choose=folderPicker();if(!choose)return;
 if(!confirm('Only open project code you trust. This runs editable TypeScript in a browser worker.'))return;
 try{const dir=await choose({mode:'readwrite'});if(busy)return;busy=true;status('Opening project folder…');const disk=validateProject(await readFolder(dir));await applyFiles(disk,true);attachFolder(dir,{app:{...files},disk:{...disk}});status('Opened project folder: '+dir.name)}
 catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))status(String(e),true)}finally{busy=false;render()}
};
$('#download-file').onclick=()=>download(filename,files[filename]);
async function copyProject(attach:boolean){
 if(busy)return;const choose=folderPicker();if(!choose)return;
 try{const dir=await choose({mode:'readwrite'});if(busy)return;busy=true;
  if(!attach&&folder&&(await dir.isSameEntry(folder)||await folder.resolve(dir))){status('Choose a destination outside the currently connected project folder.',true);return}
  status(attach?'Saving project folder…':'Exporting project source…');
  const previous=await readFolder(dir),desired=validateProject(files);
  if(Object.keys(desired).some(k=>Object.hasOwn(previous,k)&&previous[k]!==desired[k])&&!confirm('Replace matching project files in '+dir.name+'? Other files are preserved.'))return;
  const evaluated=await runFiles(desired);await writeFolder(dir,desired,previous);
  if(attach){const disk=await readFolder(dir);attachFolder(dir,{app:{...desired},disk});lastRun={...files};showResult(evaluated);status('Saved ordinary project files. Run node run.ts in that folder.')}
  else status('Exported runnable project source to '+dir.name+' · current folder unchanged');
 }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))status(String(e),true)}finally{busy=false;render()}
}
function chooseSync():Promise<string>{const dialog=$<HTMLDialogElement>('#sync-choice');return new Promise(resolve=>{dialog.returnValue='cancel';dialog.addEventListener('close',()=>resolve(dialog.returnValue),{once:true});dialog.showModal()})}
async function syncProject(){
 if(!folder||!baseline||busy)return;const dir=folder;busy=true;status('Checking project folder…');
 try{const disk=await readFolder(dir),app={...files};let direction:string=syncDirection(app,disk,baseline);
  if(direction==='choose')direction=await chooseSync();
  if(direction==='cancel')return;
  if(direction==='none'){status('Folder and app unchanged');return}
  if(direction==='pull'){await applyFiles(disk,false);baseline={app:{...files},disk:{...disk}};status('Pulled project files from '+dir.name);return}
  if(direction==='push'){const desired=validateProject(app);const result=await runFiles(desired);await writeFolder(dir,desired,disk);baseline={app:{...desired},disk:await readFolder(dir)};lastRun={...files};showResult(result);status('Pushed project files to '+dir.name)}
 }catch(e){status('Sync failed: '+String(e),true)}finally{busy=false;render()}
}
$('#save').onclick=()=>void(folder?syncProject():copyProject(true));
$('#export').onclick=()=>void copyProject(false);
window.addEventListener('beforeunload',e=>{if(unsaved()){e.preventDefault();e.returnValue=''}});
fileSelect.onchange=()=>{filename=fileSelect.value;updateEditor(files[filename])};
$<HTMLSelectElement>('#representation').onchange=()=>openRepresentation($<HTMLSelectElement>('#representation').value);$('#run').onclick=()=>void evaluate(false,true);$('#filter').oninput=render;$('#visible-only').onchange=render;$('#undo').onclick=()=>void history(true);$('#redo').onclick=()=>void history(false);
$('#dependency-mode').onclick=()=>setDependencyMode(depMode==='scan'?'normal':'scan');$('#trace-mode').onclick=()=>focused()?setDependencyMode('normal'):startTrace();$('#graph-toggle').onclick=()=>{graphEnabled=!graphEnabled;render()};$<HTMLSelectElement>('#graph-scope').onchange=e=>{graphScope=(e.target as HTMLSelectElement).value;scanLevel=0;render()};
window.addEventListener('keydown',e=>{if(depMode!=='normal'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)&&!(e.target as HTMLElement)?.closest('input,textarea,select,.cm-editor,[role=separator],#inspect,#entry-list')){e.preventDefault();const d=['ArrowLeft','ArrowUp'].includes(e.key)?-1:1;if(focused())stepTrace(d);else stepScan(d);return}if(e.key==='Escape'&&depMode!=='normal'&&!draft&&!pickTarget){if(dragPlan){viewport.cancel();return}setDependencyMode('normal');return}if(e.key==='Enter'&&draft&&!busy&&!pickTarget&&draft.args.every(Boolean)&&!(e.target as HTMLElement)?.closest('.cm-editor,textarea,select,dialog,button')){e.preventDefault();(document.activeElement as HTMLElement)?.blur();void applyDraft();return}if(e.key==='Escape'){if(draft||pickTarget)cancel();else{viewport.cancel();clearSelection()}}if(e.key.toLowerCase()==='f'&&!(e.target as HTMLElement)?.closest('textarea,input,select,.cm-editor')){e.preventDefault();viewport.frameAll(expandedPicks())}if((e.ctrlKey||e.metaKey)&&e.key==='z'&&!(e.target as HTMLElement)?.closest('textarea,input,.cm-editor')){e.preventDefault();void history(!e.shiftKey)}});
$('#zoom').onclick=()=>viewport.frameAll(expandedPicks());$('#isolate-mode').onclick=()=>{if(!isolated&&!selection.name)return;isolated=!isolated;render()};$('#exit-isolate').onclick=()=>{isolated=false;render()};
const stage=$('#stage'),palette=$('#palette'),sidebar=$('#model-sidebar'),sourceHost=$('#source');
$('#source-toggle').onclick=()=>{sourceHost.hidden=!sourceHost.hidden;$('#source-resize').hidden=sourceHost.hidden};
$('#command').onclick=()=>{palette.hidden=!palette.hidden;stage.classList.toggle('no-commands',palette.hidden)};
$('#inspector-toggle').onclick=()=>{sidebar.hidden=!sidebar.hidden;stage.classList.toggle('no-inspector',sidebar.hidden)};
function splitter(id:string,axis:'x'|'y',size:()=>number,apply:(v:number)=>void,sign=1){const bar=$(id);let start=0,old=0;bar.onpointerdown=e=>{start=axis==='x'?e.clientX:e.clientY;old=size();bar.setPointerCapture(e.pointerId)};bar.onpointermove=e=>{if(bar.hasPointerCapture(e.pointerId))apply(old+sign*((axis==='x'?e.clientX:e.clientY)-start))};bar.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))apply(size()+sign*(['ArrowLeft','ArrowUp'].includes(e.key)?-20:20))}}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
splitter('#left-resize','x',()=>palette.clientWidth,n=>stage.style.setProperty('--left-size',clamp(n,155,stage.clientWidth*.42)+'px'));
splitter('#right-resize','x',()=>sidebar.clientWidth,n=>stage.style.setProperty('--right-size',clamp(n,200,stage.clientWidth*.48)+'px'),-1);
splitter('#source-resize','y',()=>sourceHost.clientHeight,n=>$('.scene-column').style.setProperty('--source-size',clamp(n,85,420)+'px'),-1);
splitter('#explorer-resize','y',()=>$('.index').clientHeight,n=>sidebar.style.setProperty('--explorer-size',clamp(n,75,sidebar.clientHeight-100)+'px'));
function theme(){document.documentElement.dataset.theme=localStorage.getItem('testlab-theme')??(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');viewport.theme()}
window.addEventListener('testlab:themechange',theme);theme();setFiles(starterFiles);void evaluate(true);
