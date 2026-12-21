import type {Files,Evaluation} from './portable-eval.ts';
import {starterFiles} from './portable-files.ts';
import {makeViewport,type Pick} from './viewport.ts';
import type {Value,Primitive} from '../portable-project/runtime.ts';
import './style.css';
import './portable.css';
const root=document.querySelector<HTMLElement>('#app')!;
root.innerHTML=`<header><h1>Executable projects</h1><a class="mode-link" href="./index.html">Command examples</a><span class="spacer"></span><button id="run">Run</button><button id="open">Open project</button><button id="save">Download project</button><button id="folder">Save folder</button><button id="source-toggle">Source</button><button id="command">Commands</button><button id="inspector-toggle">Inspector</button></header>
<div id="stage"><section id="palette"><div class="caps">Commands</div><input id="filter" placeholder="Find command" aria-label="Find command"><div id="choices" class="choices"></div></section><div id="left-resize" class="split vertical" role="separator" tabindex="0"></div>
<div class="scene-column"><div id="viewport"><div class="viewport-caption caps">Perspective</div><div id="pickbar" hidden></div><div class="viewport-hint">Click a result to inspect it. Orbit with drag.</div></div><section id="review" hidden></section><div id="source-resize" class="split horizontal" role="separator" tabindex="0"></div><div id="source"><div class="source-top"><select id="file-select" aria-label="Source file"></select><button id="download-file">Download file</button></div><textarea id="code" spellcheck="false" aria-label="Project source"></textarea></div></div>
<div id="right-resize" class="split vertical" role="separator" tabindex="0"></div><aside id="model-sidebar"><div class="index"><div class="index-head"><div class="caps">Explorer</div><label><input type="checkbox" id="visible-only"> Visible only</label></div><div id="entry-list" role="listbox"></div></div><div id="explorer-resize" class="split horizontal" role="separator" tabindex="0"></div><div id="inspect" class="inspect"></div></aside></div><footer><span class="caps">Project</span><span id="status" role="status"></span></footer><input id="open-file" type="file" accept=".json,.ts,.md" multiple hidden>`;
const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;return x};
const button=(text:string,run:()=>void,cls='')=>{const b=el('button',text,cls);b.onclick=run;return b};
let files:Files={...starterFiles},filename='project.ts',model:Evaluation={values:{},commands:[],display:[],groups:{}},selection:Pick={name:'panels'},worker:Worker|undefined,revision=0,ready=false,first=true;
const code=$<HTMLTextAreaElement>('#code'),fileSelect=$<HTMLSelectElement>('#file-select');
function status(text:string,error=false){$('#status').textContent=text;$('#status').className=error?'error':'ok'}
function setFiles(next:Files){files={...next};filename='project.ts';fileSelect.replaceChildren(...Object.keys(files).map(k=>{const o=el('option',k);o.value=k;return o}));fileSelect.value=filename;code.value=files[filename]??'';}
function setSource(text:string){files[filename]=text;code.value=text}
function current(name:string){return model.values[name]}
function choose(p:Pick){selection=p;render()}
function marks(visible:string[],selected=selection):{pick:Pick;primitive:Primitive;label?:string}[]{
 const result:{pick:Pick;primitive:Primitive;label?:string}[]=[];
 for(const name of visible){const v=current(name);if(!v)continue;v.geometry?.forEach((primitive,i)=>result.push({pick:{name},primitive,label:primitive.type!=='quad'&&i===0?name:undefined}));
 for(const member of v.members??[])member.geometry?.forEach(primitive=>result.push({pick:{name,member:member.id},primitive}));}
 return result;
}
const viewport=makeViewport($('#viewport'),choose,()=>{},()=>{});
function render(){
 const list=$('#entry-list');list.replaceChildren();
 const visible=new Set(model.display);const names=Object.keys(model.values);const grouped=new Set<string>();
 function row(name:string){if(!current(name)||grouped.has(name)||$<HTMLInputElement>('#visible-only').checked&&!visible.has(name))return;grouped.add(name);const v=current(name);const b=button('',()=>choose({name}),'entry');b.role='option';b.setAttribute('aria-label',name+' '+v.kind);b.setAttribute('aria-selected',String(selection.name===name));b.append(el('span',name,'id'),el('span',visible.has(name)?'●':'○','kind'));list.append(b);
 if(selection.name===name&&v.members)for(const member of v.members){const m=button(member.id,()=>choose({name,member:member.id}),'portable-member');m.setAttribute('aria-pressed',String(selection.member===member.id));list.append(m)}
 }
 for(const [group,entries] of Object.entries(model.groups)){if(!Array.isArray(entries))continue;const subset=entries.filter(n=>names.includes(n)&&(!$<HTMLInputElement>('#visible-only').checked||visible.has(n)));if(subset.length){list.append(el('div',group,'explorer-group'));subset.forEach(row)}}
 const rest=names.filter(n=>!grouped.has(n));if(rest.some(n=>!$<HTMLInputElement>('#visible-only').checked||visible.has(n))){list.append(el('div','Definitions','explorer-group'));rest.forEach(row)}
 const inspector=$('#inspect');inspector.replaceChildren(el('div','Inspector','caps'));
 const v=current(selection.name);if(v){const member=v.members?.find(m=>m.id===selection.member);inspector.append(el('h2',member?selection.name+' / '+member.id:selection.name),el('p',member?.kind??v.kind,'quiet'));for(const [k,val] of Object.entries(member?.properties??v.properties??{})){const row=el('div','','readout');row.append(el('strong',k+' '),el('span',typeof val==='object'?JSON.stringify(val):String(val)));inspector.append(row)}}
 const choice=$('#choices');choice.replaceChildren();const q=$<HTMLInputElement>('#filter').value.toLowerCase();for(const c of model.commands.filter(c=>(c.label+' '+c.category).toLowerCase().includes(q))){const b=button(c.label,()=>status('Command previews arrive in the next editing slice.'),'portable-command');choice.append(b)}
 viewport.drawPrimitives(marks(model.display),selection);
}
function evaluate(frame=false):Promise<boolean>{
 const id=++revision;worker?.terminate();ready=false;status('Evaluating project…');
 return new Promise(resolve=>{const w=new Worker(new URL('./portable-worker.ts',import.meta.url),{type:'module'});worker=w;
 const end=(ok:boolean)=>{clearTimeout(timeout);w.terminate();if(worker===w)worker=undefined;resolve(ok)};
 const fail=(message:string)=>{if(id===revision){status(message,true);ready=false}end(false)};
 const timeout=window.setTimeout(()=>fail('Project evaluation timed out; last result retained'),12000);
 w.onerror=e=>fail(e.message||'Worker evaluation failed');
 w.onmessage=e=>{if(id!==revision){end(false);return}if(e.data.error){fail(e.data.error);return}model=e.data.result;ready=true;if(!current(selection.name))selection={name:Object.keys(model.values)[0]??''};render();if(first||frame){viewport.frameAll();first=false}status('Valid executable project · '+Object.keys(model.values).length+' definitions');end(true)};
 w.postMessage(files);
 });
}
function download(name:string,data:string,type='text/plain'){const url=URL.createObjectURL(new Blob([data],{type}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function validate(next:unknown):Files{if(!next||typeof next!=='object'||Array.isArray(next))throw Error('Invalid project files');const f=next as Files;if(!f['project.ts']||Object.entries(f).some(([name,value])=>!(/^[A-Za-z0-9_-]+\.(ts|json|md)$/.test(name))||typeof value!=='string'))throw Error('Project requires project.ts and safe local filenames');return f}
$('#open').onclick=()=>{if(confirm('Only open project code you trust. This runs editable TypeScript in a browser worker.'))$<HTMLInputElement>('#open-file').click()};
$<HTMLInputElement>('#open-file').onchange=async e=>{const picked=Array.from((e.target as HTMLInputElement).files??[]);try{if(picked.length===1&&picked[0].name.endsWith('.json'))setFiles(validate(JSON.parse(await picked[0].text()).files));else setFiles(validate(Object.fromEntries(await Promise.all(picked.map(async f=>[f.name,await f.text()])))));await evaluate(true)}catch(err){status(String(err),true)}};
$('#save').onclick=()=>download('compute-project.json',JSON.stringify({format:1,files},null,2),'application/json');
$('#download-file').onclick=()=>download(filename,files[filename]);
$('#folder').onclick=async()=>{try{const picker=(window as unknown as {showDirectoryPicker?:()=>Promise<any>}).showDirectoryPicker;if(!picker){status('Folder access unavailable; download the project archive or files.',true);return}const dir=await picker();for(const [name,contents] of Object.entries(validate(files))){const file=await dir.getFileHandle(name,{create:true});const stream=await file.createWritable();await stream.write(contents);await stream.close()}status('Saved ordinary project files. Run node run.ts in that folder.')}catch(e){status(String(e),true)}};
fileSelect.onchange=()=>{filename=fileSelect.value;code.value=files[filename]};
code.oninput=()=>{files[filename]=code.value;ready=false;status('Source changed · Run to evaluate')};
$('#run').onclick=()=>void evaluate();$('#filter').oninput=render;$('#visible-only').onchange=render;
const stage=$('#stage'),palette=$('#palette'),sidebar=$('#model-sidebar'),source=$('#source');
$('#source-toggle').onclick=()=>{source.hidden=!source.hidden;$('#source-resize').hidden=source.hidden};
$('#command').onclick=()=>{palette.hidden=!palette.hidden;stage.classList.toggle('no-commands',palette.hidden)};
$('#inspector-toggle').onclick=()=>{sidebar.hidden=!sidebar.hidden;stage.classList.toggle('no-inspector',sidebar.hidden)};
function splitter(id:string,axis:'x'|'y',size:()=>number,apply:(v:number)=>void,sign=1){const bar=$(id);let start=0,old=0;bar.onpointerdown=e=>{start=axis==='x'?e.clientX:e.clientY;old=size();bar.setPointerCapture(e.pointerId)};bar.onpointermove=e=>{if(bar.hasPointerCapture(e.pointerId))apply(old+sign*((axis==='x'?e.clientX:e.clientY)-start))};bar.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))apply(size()+sign*(['ArrowLeft','ArrowUp'].includes(e.key)?-20:20))}}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
splitter('#left-resize','x',()=>palette.clientWidth,n=>stage.style.setProperty('--left-size',clamp(n,155,stage.clientWidth*.42)+'px'));
splitter('#right-resize','x',()=>sidebar.clientWidth,n=>stage.style.setProperty('--right-size',clamp(n,200,stage.clientWidth*.48)+'px'),-1);
splitter('#source-resize','y',()=>source.clientHeight,n=>$('.scene-column').style.setProperty('--source-size',clamp(n,85,420)+'px'),-1);
splitter('#explorer-resize','y',()=>$('.index').clientHeight,n=>sidebar.style.setProperty('--explorer-size',clamp(n,75,sidebar.clientHeight-100)+'px'));
function theme(){document.documentElement.dataset.theme=localStorage.getItem('testlab-theme')??(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');viewport.theme()}
window.addEventListener('testlab:themechange',theme);theme();setFiles(starterFiles);void evaluate(true);

