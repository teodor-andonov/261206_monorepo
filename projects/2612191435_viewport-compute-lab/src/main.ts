import {EditorState,Transaction} from '@codemirror/state';
import {EditorView,lineNumbers,keymap,highlightActiveLine} from '@codemirror/view';
import {history,historyKeymap,isolateHistory,redo,undo,indentWithTab} from '@codemirror/commands';
import {javascript} from '@codemirror/lang-javascript';
import {syntaxHighlighting,defaultHighlightStyle} from '@codemirror/language';
import {type V,kind,minus,unit} from './geometry.ts';
import {type Edit,type Entry,type Gizmo,type Model,portFor,numericSlot,addDeclaration,handlesFor,ops,parse,replace,spliceSource,numberText,operationOwner} from './model.ts';
import {lineSource,facadeSource} from './seeds.ts';
import {studySeed} from './study-seed.ts';
import {guidePosition,nearGuide,type StudyGrid} from './study.ts';
import {drawReview} from './study-sheet.ts';
import type {Assessment} from './study-review.ts';
import type {MemberSet} from './study-assembly.ts';
import {grids,lookup,type StudyFocus} from './study-scene.ts';
import {type Pick,makeViewport} from './viewport.ts';
import './style.css';

const root=document.querySelector<HTMLDivElement>('#app')!;
root.innerHTML=`<header>
  <div class="brand" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10 9-5m-9 5L3 7m9 5v10"/></svg></div>
  <h1>Viewport Compute Lab</h1>
  <span class="spacer"></span>
  <select id="demo" aria-label="Demo"><option value="lines">Geometry study</option><option value="facade">Façade study</option><option value="guided">Guide-driven façade</option></select>
  <button id="undo" aria-label="Undo" title="Undo">↶</button><button id="redo" aria-label="Redo" title="Redo">↷</button>
  <button id="review-toggle" aria-pressed="false" hidden>Review</button>
  <button id="source-toggle" aria-expanded="false" aria-controls="source">Source</button>
  <button id="command">Commands <span class="keyboard">K</span></button>
</header>
<div id="stage"><div class="scene-column">
  <div id="viewport"><div class="viewport-caption caps">Perspective</div>
    <div id="pickbar" hidden><span id="pick-text"></span><span class="spacer"></span><button id="apply-members" hidden>Apply picks</button><button id="cancel-pick">Cancel</button></div>
    <div id="hint" class="viewport-hint">Click a shape to inspect it. Drag empty space to orbit.</div>
  </div><section id="review" aria-label="Façade review page" hidden></section><div id="source" hidden aria-label="Model source"></div>
</div><aside aria-label="Model inspector">
  <div class="index"><div class="index-head"><div class="caps" id="index-label">Model</div><button id="definitions" aria-pressed="false" hidden>All definitions</button></div><div id="entry-list" role="listbox" aria-label="Named model objects"></div></div>
  <div class="inspect" id="inspect"></div>
</aside></div>
<footer><span class="caps" id="footer-label">Source</span><span id="status" role="status" aria-live="polite"></span></footer>
<dialog id="palette" aria-label="Command palette"><input id="filter" aria-label="Find command" placeholder="Find a command…"><div class="choices" id="choices"></div></dialog>
<input id="open-file" type="file" accept=".ts,.txt,.lab" hidden>`;

const $=<E extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<E>(s)!;
const mk=<K extends keyof HTMLElementTagNameMap>(tag:K,content='',cls='')=>{
  const e=document.createElement(tag);e.textContent=content;if(cls)e.className=cls;return e;
};
const button=(title:string,run:()=>void,cls='')=>{const e=mk('button',title,cls);e.type='button';e.onclick=run;return e;};
const addCmd=(box:HTMLElement,text:string,run:()=>void)=>box.append(button(text,run));
const viewHost=$('#viewport'), inspector=$('#inspect'), sourceHost=$('#source'), status=$('#status'), list=$('#entry-list');
const palette=$<HTMLDialogElement>('#palette'), filter=$<HTMLInputElement>('#filter');
let model=parse(lineSource), selection:Pick={name:'span'}, activeHandle:number|undefined, valid=true, dragStart:string|undefined;
let dragMoved=false,reviewOpen=false,showDefinitions=false,traceAssessment:string|undefined;
let showInputsFor='';
const studyFocus:StudyFocus={guides:false,edges:true,vertices:false};
const steps:Record<string,string>={assemble:'Overview',guideGrid:'Grid',opaqueFaces:'Panel types',edgeRule:'Fin rule',pickEdges:'Hand-picked fins',framing:'Mullions & transoms',capping:'Top cap'};
const partLabels={glazed:'Glazed panel',opaque:'Opaque panel',mullion:'Mullion',transom:'Transom',fin:'Fin',cap:'Top cap'};
let rules:Gizmo[]=[], nameOnNextEdit:string|undefined, cachedMessage='', handsOff=false, toastTimer:number|undefined;
type Targeting={prompt:string,names:Set<string>,apply:(name:string)=>void};
let picking:Targeting|undefined;
let memberPick:{name:string;grid:string;mode:MemberSet['kind'];ids:Set<string>}|undefined;
type Bind={name:string,index:number};
let commandDraft:{op:string,args:(string|undefined)[],index:number,bind?:Bind}|undefined;
let paletteBind:Bind|undefined;
let liveScene:ReturnType<typeof makeViewport>|undefined;
function statusLine(message:string,error=false){
  status.textContent=message;status.className=error?'error':'ok';
}
function notice(message:string,error=false){
  clearTimeout(toastTimer);statusLine(message,error);
  if(valid)toastTimer=window.setTimeout(()=>{if(valid)statusLine(cachedMessage);},3300);
}
const editorTheme=EditorView.theme({
  '&':{background:'var(--well)',color:'var(--ink)',height:'100%',fontSize:'12px'},
  '.cm-gutters':{background:'var(--shell)',color:'var(--muted)',borderColor:'var(--border)'},
  '.cm-content':{caretColor:'var(--ink)'},
  '.cm-activeLine,.cm-activeLineGutter':{background:'var(--hover)'}
});
const editor=new EditorView({parent:sourceHost,state:EditorState.create({doc:lineSource,extensions:[
  lineNumbers(),highlightActiveLine(),editorTheme,keymap.of([indentWithTab,...historyKeymap]),history(),
  javascript({typescript:true}),syntaxHighlighting(defaultHighlightStyle),
  EditorView.updateListener.of(update=>{if(update.docChanged&& !handsOff)refresh();})
]})});

function showSource(show:boolean){
  sourceHost.hidden=!show;$<HTMLButtonElement>('#source-toggle').setAttribute('aria-expanded',String(show));
  if(show)editor.requestMeasure();
}
function fileSave(){
  const blob=new Blob([editor.state.doc.toString()],{type:'text/plain'});
  const url=URL.createObjectURL(blob);
  const a=mk('a');a.href=url;a.download='viewport-model.ts';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  notice('Downloaded viewport-model.ts');
}
function loadSource(text:string,facade=false){
  if(text.length>100000){notice('Model exceeds the 100 KB prototype limit.',true);return;}
  picking=undefined;memberPick=undefined;commandDraft=undefined;activeHandle=undefined;selection={name:''};reviewOpen=false;traceAssessment=undefined;showDefinitions=false;showInputsFor='';
  Object.assign(studyFocus,{guides:false,edges:true,vertices:false,gridOnly:false});
  handsOff=true;
  editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:text},annotations:[isolateHistory.of('full'),Transaction.userEvent.of('input.open')]});
  handsOff=false;refresh();
  const guided=grids(model).length>0;
  liveScene?.frame(facade||guided||[...model.entries.values()].some(e=>e.op==='panelize'),guided);
}
function commit(edits:Edit[],next?:string):boolean{
  if(!valid||!edits.length)return false;
  const before=editor.state.doc.toString(), sorted=[...edits].sort((a,b)=>a.from-b.from);
  if(before===spliceSource(before,sorted))return false;
  try{parse(spliceSource(before,sorted));}
  catch(e){notice(e instanceof Error?e.message:String(e),true);return false;}
  nameOnNextEdit=next;
  editor.dispatch({changes:sorted,annotations:[isolateHistory.of('full'),Transaction.userEvent.of('input.viewport')]});
  return true;
}
function choose(p:Pick){
  if(memberPick){
    if(p.name!==memberPick.grid||!p.member?.startsWith(memberPick.mode==='faceSet'?'F/':'U/'))return;
    if(memberPick.ids.has(p.member))memberPick.ids.delete(p.member);else memberPick.ids.add(p.member);
    render();return;
  }
  if(picking){
    if(!picking.names.has(p.name)){notice('Pick a compatible input from the highlighted choices.',true);return;}
    const current=picking;picking=undefined;current.apply(p.name);render();return;
  }
  if(selection.name!==p.name){studyFocus.gridOnly=false;showInputsFor='';}
  selection=p;activeHandle=undefined;render();
}
function setHandle(i:number){
  if(!valid||picking||!rules[i])return;
  activeHandle=activeHandle===i?undefined:i;render();
}
function activeEntry(){return model.entries.get(selection.name);}
function revealSource(e:Entry){
  showSource(true);editor.dispatch({selection:{anchor:e.from,head:e.to},scrollIntoView:true});editor.focus();
}
function startRewire(e:Entry,i:number){
  memberPick=undefined;
  const port=portFor(e.def!,i)!;
  const names=new Set([...model.entries.values()].filter(x=>x.name!==e.name&&port.kinds.includes(kind(x.value))).map(x=>x.name));
  if(!names.size){notice('No compatible named inputs. Add one in the source or Commands.',true);return;}
  commandDraft=undefined;activeHandle=undefined;
  picking={prompt:'Pick '+port.label.toLowerCase()+' for '+e.name,names,apply:name=>{
    const current=model.entries.get(e.name);
    if(current && current.op===e.op)commit([replace(current.args[i],name)],e.name);
  }};
  render();
}
function refresh(){
  memberPick=undefined;
  clearTimeout(toastTimer);
  liveScene?.cancel();dragStart=undefined;const before=model;
  try{model=parse(editor.state.doc.toString());valid=true;}
  catch(e){valid=false;picking=undefined;commandDraft=undefined;activeHandle=undefined;
    statusLine('Last valid scene · '+(e instanceof Error?e.message:String(e)),true);render();return;}
  if(nameOnNextEdit){if(selection.name!==nameOnNextEdit)selection={name:nameOnNextEdit};nameOnNextEdit=undefined;}
  const entry=activeEntry();
  if(!entry)selection={name:[...model.entries.values()].find(x=>x.op==='assemble')?.name??(model.entries.has('span')?'span':model.entries.keys().next().value??'')};
  if(selection.cell!==undefined){
    const old=before.entries.get(selection.name)?.value,now=entry?.value;
    if(typeof old!=='object'||old.kind!=='panels'||typeof now!=='object'||now.kind!=='panels'
      ||old.rows!==now.rows||old.columns!==now.columns)
      selection={name:selection.name};
  }
  if(picking){picking=undefined;commandDraft=undefined;}
  $<HTMLSelectElement>('#demo').value=grids(model).length?'guided':[...model.entries.values()].some(e=>e.op==='panelize')?'facade':'lines';
  cachedMessage='Valid model · '+model.entries.size+' definitions';
  statusLine(cachedMessage);render();
}

function relatedInputs(entry:Entry|undefined){
  const sources=new Set<string>();
  function visit(e:Entry|undefined){for(const a of e?.args??[])if(a.target&&!sources.has(a.target)){sources.add(a.target);visit(model.entries.get(a.target));}}
  visit(entry);return sources;
}
function showModelScene(m:Model,gizmoRules=rules){
  const kindName=m.entries.get(selection.name)?.value;
  const traced=traceAssessment?m.entries.get(traceAssessment)?.value:undefined;
  const highlight=typeof traced==='object'&&traced.kind==='assessment'?traced.flagged:undefined;
  if(typeof kindName!=='object'||kindName.kind!=='studyGrid')studyFocus.gridOnly=false;
  const overlay=typeof kindName==='object'&&(kindName.kind==='baySet'||kindName.kind==='divisionSet');
  liveScene?.draw(m,selection,gizmoRules,activeHandle,relatedInputs(m.entries.get(selection.name)),
    memberPick?new Set([memberPick.grid]):picking?.names,{...studyFocus,highlight,guides:studyFocus.guides||overlay,memberMode:memberPick?{kind:memberPick.mode,ids:memberPick.ids}:undefined});
}
function editHandles(m:Model,e:Entry):Gizmo[]{
  const g=e.value;const grid=grids(m)[0]?.grid;
  if(grid&&typeof g==='object'&&(g.kind==='bayGuide'||g.kind==='divisionGuide')){
    const slot=numericSlot(m,e.args[0]);if(!slot)return [];
    const position=guidePosition(grid.loft,g);
    const before=guidePosition(grid.loft,{...g,at:Math.max(0,g.at-.01)});
    const after=guidePosition(grid.loft,{...g,at:Math.min(1,g.at+.01)});
    return [{label:'Slide guide',mode:'length',position,direction:unit(minus(after,before)),
      edits:p=>[replace(slot,numberText(nearGuide(grid.loft,g,p)))]}];
  }
  return handlesFor(m,e);
}
function insertBay(e:Entry){
  const grid=e.value as StudyGrid,setName=e.args[1].target;
  const list=setName?model.entries.get(setName):undefined;
  if(!list?.args.length)return;
  const bays=grid.bays;let i=Math.floor((bays.length-1)/2);
  const selected=selection.member?lookup(grid,selection.member):undefined;
  if(selected&&'corners' in selected)i=bays.findIndex(b=>b.name===selected.guides[0]);
  if(i<0||i>=bays.length-1)i=0;
  const at=(bays[i].at+bays[i+1].at)/2;
  const {name,edit}=addDeclaration(model,'bayGuide',[numberText(at),'1'],list);
  const end=list.args.at(-1)!.to;
  commit([edit,{from:end,to:end,insert:', '+name}],name);
}
function editMembers(e:Entry,s:MemberSet){
  if(!valid)return;
  activeHandle=undefined;picking=undefined;
  memberPick={name:e.name,grid:s.gridName,mode:s.kind,ids:new Set([...s.ids,...s.missing])};render();
}
function storeMembers(e:Entry,ids:string[]){
  const arg=e.args[0],end=e.args.at(-1)!.to;
  const current=e.args.slice(1).map(a=>a.text);
  const next=ids.map(id=>JSON.stringify(id));
  if(current.every((item,i)=>item===next[i])){
    const tail=next.slice(current.length);
    if(tail.length)commit([{from:end,to:end,insert:', '+tail.join(', ')}],e.name);
  }else commit([{from:arg.to,to:end,insert:next.length?', '+next.join(', '):''}],e.name);
}
function render(){
  const pageEntry=[...model.entries.values()].find(e=>typeof e.value==='object'&&e.value.kind==='studyPage');
  const page=pageEntry?.value;
  const review=$('#review');
  $('#review-toggle').hidden=!page;
  $('#review-toggle').setAttribute('aria-pressed',String(Boolean(page)&&reviewOpen));
  review.hidden=!page||!reviewOpen;viewHost.hidden=!review.hidden;
  if(!review.hidden&&typeof page==='object'&&page.kind==='studyPage')
    drawReview(review,page,name=>choose({name}),()=>{
      traceAssessment=page.assessmentName;reviewOpen=false;
      const panels=[...model.entries.values()].find(e=>e.value===page.assessment.flatness.panels);
      if(panels)selection={name:panels.name};
      activeHandle=undefined;render();notice(page.assessment.flagged.size+' glazing panels highlighted.');
    });
  const e=activeEntry(),owner=e?operationOwner(model,e.name):undefined;
  rules=e&&owner&&valid?editHandles(model,owner):[];
  if(activeHandle!==undefined&&!rules[activeHandle])activeHandle=undefined;
  const generated=e?.value&&typeof e.value==='object'&&e.value.kind==='panels'?e.value:undefined;
  const entryList=[...model.entries.values()];
  list.replaceChildren();
  const guided=grids(model).length>0, simple=guided&&!showDefinitions;
  $('#index-label').textContent=guided?'Façade':'Model';
  $('#definitions').hidden=!guided;
  $('#definitions').setAttribute('aria-pressed',String(showDefinitions));
  $('#definitions').textContent=showDefinitions?'Simple list':'All definitions';
  const names=picking?entryList.filter(x=>picking!.names.has(x.name)):
    simple?Object.keys(steps).flatMap(op=>entryList.filter(x=>x.op===op)):
    entryList.filter(x=>x.def||x.args[0].target===undefined);
  for(const item of names){
    const b=button('',()=>choose({name:item.name}),'entry');
    b.setAttribute('aria-label',item.name+' '+kind(item.value));
    b.setAttribute('role','option');b.setAttribute('aria-selected',String(item.name===e?.name));
    b.title=item.def?.label??kind(item.value);
    if(simple&&!picking){b.textContent=steps[item.op??'']??item.name;b.setAttribute('aria-label',b.textContent);}
    else b.append(mk('span',item.name,'id'),mk('span',kind(item.value),'kind'));
    list.append(b);
  }
  inspector.replaceChildren();inspector.append(mk('div',picking?'Pick an input':'Inspector','caps'));
  if(!e){inspector.append(mk('p','No definitions yet. Use Commands or edit the source.','quiet'));}
  if(e){
    const role=typeof e.value==='object'&&e.value.kind==='studyParts'
      ? e.value.pieces.find(p=>p.id===selection.member)?.role : undefined;
    inspector.append(mk('h2',simple?(role?partLabels[role]:steps[e.op??'']??e.name):e.name));
    if(!simple)inspector.append(mk('p',e.def?'Made by '+e.def.label:e.args[0].target?'Named reference':'Source value','quiet'));
    if(simple&&e.op==='assemble'){
      inspector.append(mk('p','Select a part in 3D to inspect it. To change the façade, choose Grid, Panel types or Fin rule.','quiet'));
      inspector.append(mk('p','Orange fins come from a rule and hand-picked edges. Review opens the flatness sheet.','quiet'));
    }
    if(simple&&(e.op==='fins'||e.op==='edgeRule'||e.op==='pickEdges')){
      const generator=e.op==='fins'?e:[...model.entries.values()].find(x=>x.op==='fins'&&x.args[0].target===e.name);
      const size=generator?.args[1].target;
      if(size)inspector.append(button('Edit fin depth',()=>choose({name:size})));
    }
    if(simple&&e.name==='finDepth')inspector.append(mk('p','Fin projection in metres. Applies to rule-based and hand-picked fins.','quiet'));
    if(generated){
      inspector.append(mk('p',generated.items.length+' panels · one shared depth rule','readout panel-count'));
      const cell=selection.cell===undefined?undefined:generated.items[selection.cell];
      if(cell)inspector.append(mk('p','Cell '+(cell.row+1)+' / '+(cell.col+1)+' · u '+numberText(cell.u)+' · v '+numberText(cell.v)+' · depth '+numberText(cell.depth),'readout cell-readout'));
      else inspector.append(mk('p','Click a panel to inspect its evaluated depth.','quiet'));
      const field=e.args[1].target?model.entries.get(e.args[1].target!):undefined;
      if(field&&typeof field.value==='object'&&field.value.kind==='field')
        inspector.append(mk('p',field.name+' · '+(field.value.mode==='distance'?'world-space distance':'local surface U'),'readout field-readout'));
    }
    if(typeof e.value==='object'&&e.value.kind==='grid')inspector.append(mk('p',e.value.columns+' × '+e.value.rows+' · '+e.value.cells.length+' cells','readout'));
    if(typeof e.value==='object'&&e.value.kind==='line'){
      const l=e.value;const coords=(point:V)=>point.map(numberText).join(', ');
      inspector.append(mk('p',coords(l.a)+' → '+coords(l.b),'readout id coordinates'));
    }
    if(typeof e.value==='object'&&e.value.kind==='assessment'){
      const a=e.value;
      inspector.append(mk('p',a.flagged.size+' over '+numberText(a.cutoff)+' mm · '+a.unavailable+' unavailable','readout'));
    }
    if(traceAssessment&&grids(model).length){
      inspector.append(button('Clear analysis highlight',()=>{traceAssessment=undefined;render();}));
    }
    if(typeof e.value==='object'&&(e.value.kind==='faceSet'||e.value.kind==='edgeSet')){
      const s=e.value;
      inspector.append(mk('p',s.ids.length+' matches'+(s.missing.length?' · '+s.missing.length+' unresolved':''),'readout member-count'));
      if(e.op==='opaqueFaces'||e.op==='pickEdges'){
        const edit=button(e.op==='opaqueFaces'?'Pick opaque faces':'Pick fin edges',()=>editMembers(e,s));
        edit.disabled=!valid||Boolean(memberPick);inspector.append(edit);
        if(s.missing.length){
          inspector.append(mk('p','Unresolved: '+s.missing.join(' · '),'readout unresolved'));
          inspector.append(button('Remove unresolved references',()=>storeMembers(e,s.ids)));
        }
      }
    }
    if(typeof e.value==='object'&&e.value.kind==='studyParts'){
      const s=e.value,part=s.pieces.find(p=>p.id===selection.member);
      inspector.append(mk('p',s.pieces.length+' generated pieces','readout piece-count'));
      if(part){
        inspector.append(mk('p',part.role+' · '+part.source,'readout part-source'));
        const a=[...model.entries.values()].map(x=>x.value).find((v):v is Assessment=>typeof v==='object'&&v.kind==='assessment'&&v.flatness.panels.gridName===s.gridName);
        if(part.role==='glazed'&&a){
          const n=a.flatness.measurements.get(part.source);
          inspector.append(mk('p',n==null?'Flatness unavailable':'Flatness '+numberText(n)+' mm · '+(a.flagged.has(part.source)?'over cutoff':'within cutoff'),'readout part-flatness'));
        }
        if(part.role!=='cap')inspector.append(button('Trace grid member',()=>choose({name:s.gridName,member:part.source})));
        else {
          for(const guide of part.source.split('/').slice(1))inspector.append(button('Guide '+guide,()=>choose({name:guide})));
          const loft=model.entries.get(s.gridName)?.args[0].target;
          const upper=loft?model.entries.get(loft)?.args[1].target:undefined;
          if(upper)inspector.append(button('Trace upper rail',()=>choose({name:upper})));
        }
      }
    }
    if(typeof e.value==='object'&&e.value.kind==='studyGrid'){
      const g=e.value;
      inspector.append(mk('p',(g.bays.length-1)+' bays · '+g.faces.length+' faces · '+g.edges.length+' shared edges','readout topology-count'));
      const member=selection.member?lookup(g,selection.member):undefined;
      if(member){
        inspector.append(mk('p',member.id,'readout id member-id'));
        if('faces' in member)inspector.append(mk('p',member.faces.length+' incident faces','quiet'));
        for(const guide of member.guides)inspector.append(button('Guide '+guide,()=>choose({name:guide})));
      }
      if(valid){
        const toggle=button(studyFocus.gridOnly?'Show assembly':'Inspect cells',()=>{studyFocus.gridOnly=!studyFocus.gridOnly;render();});
        inspector.append(toggle,button('Insert bay guide',()=>insertBay(e)));
      }
    }
    if(guided&&(!simple||studyFocus.gridOnly)){
      const overlay=mk('div','','handle-list');
      for(const [key,title] of [['guides','Guides'],['edges','Edges'],['vertices','Vertices']] as const){
        const control=button(title,()=>{studyFocus[key]=!studyFocus[key];render();});
        control.setAttribute('aria-pressed',String(studyFocus[key]));overlay.append(control);
      }
      inspector.append(overlay);
    }
    const hasInputs=e.args.some(a=>a.target!==undefined);
    if(simple&&hasInputs){
      const open=showInputsFor===e.name;
      const reveal=button(open?'Hide inputs':'Show inputs',()=>{showInputsFor=open?'':e.name;render();});
      reveal.setAttribute('aria-expanded',String(open));inspector.append(reveal);
    }
    e.args.forEach((a,i)=>{
      if(simple&&showInputsFor!==e.name&&(a.target||((e.op==='opaqueFaces'||e.op==='pickEdges')&&i>0)))return;
      const port=e.def?portFor(e.def,i):undefined,label=port?.label??'Value';
      const row=mk('div','','port');row.append(mk('span',label));
      const inputValue=a.target?model.entries.get(a.target)?.value:e.def?undefined:e.value;
      if(e.op==='edgeRule'&&i===1&&!a.target){
        const select=mk('select');select.setAttribute('aria-label','Rule');
        for(const [name,label] of [['none','None'],['primary','Primary vertical edges'],['all','All vertical edges']]){
          const option=mk('option',label);option.value=name;select.append(option);
        }
        select.value=a.text.slice(1,-1);select.disabled=!valid;
        select.onchange=()=>commit([replace(a,JSON.stringify(select.value))],e.name);row.append(select);
      }else if(a.target){
        const follow=button(a.target,()=>choose({name:a.target!}),'reference id');
        follow.setAttribute('aria-label','Follow '+label+' '+a.target);row.append(follow);
      }else if(port?.kinds.every(k=>k==='number'||k==='string')||typeof inputValue!=='object'){
        const f=mk('input');const numeric=port?port.kinds.includes('number')&&typeof port.fallback!=='string':typeof inputValue==='number';
        f.type=numeric?'number':'text';f.step='any';
        f.value=numeric?a.text.replaceAll('_','').replace(/^-\s+/,'-'):(a.text.startsWith('"')||a.text.startsWith("'")?a.text.slice(1,-1):a.text);
        f.setAttribute('aria-label',label);f.disabled=!valid;
        const apply=()=>{
          if(numeric&&(!f.value.trim()||!Number.isFinite(Number(f.value)))){f.value=a.text;return;}
          if(!commit([replace(a,numeric?numberText(Number(f.value)):JSON.stringify(f.value))],e.name))f.value=numeric?a.text:f.defaultValue;
        };
        f.defaultValue=f.value;f.addEventListener('change',apply);f.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();f.blur();}});
        row.append(f);
      }else row.append(mk('span',a.text,'id'));
      if(port?.pick||a.target&&port){
        const b=button('Pick',()=>startRewire(e,i),'pick');b.disabled=!valid||Boolean(picking);b.setAttribute('aria-label','Pick source for '+label);row.append(b);
      }
      inspector.append(row);
    });
    if(e.op==='panelize'){
      const add=button('New depth field…',()=>openCommands({name:e.name,index:1}));
      add.disabled=!valid||Boolean(picking);inspector.append(add);
    }
    if(valid&&rules.length){
      const group=mk('div','','handle-list');
      rules.forEach((g,i)=>{const b=button(g.label,()=>setHandle(i));
        b.setAttribute('aria-pressed',String(i===activeHandle));group.append(b);});
      inspector.append(group);
    }else if(e.op==='intersection')inspector.append(mk('p','Derived geometry. Follow a plane input to change it.','quiet'));
    inspector.append(button('Show in source',()=>{if(valid)revealSource(e);else showSource(true);}));
  }
  $('#pickbar').hidden=!picking&&!memberPick;
  $('#apply-members').hidden=!memberPick;
  if(memberPick)$('#pick-text').textContent=(memberPick.mode==='faceSet'?'Pick opaque faces':'Pick vertical edges')+' · '+memberPick.ids.size+' selected';
  if(picking)$('#pick-text').textContent=picking.prompt+' · click in the scene or Model list';
  $('#hint').textContent=activeHandle===undefined?'Click a shape to inspect it. Drag empty space to orbit.':'Drag the gizmo to edit its source input. Esc cancels.';
  showModelScene(model);liveScene?.useGizmo(valid&&!picking&&!memberPick&&activeHandle!==undefined?rules[activeHandle]:undefined);
}
function onDrag(phase:'start'|'preview'|'end'|'cancel',p:V,d:V){
  if(phase==='cancel'){dragStart=undefined;showModelScene(model);return;}
  if(!valid||activeHandle===undefined||!rules[activeHandle])return;
  if(phase==='start'){dragStart=model.source;dragMoved=false;return;}
  if(dragStart!==editor.state.doc.toString())return;
  const edits=rules[activeHandle].edits(p,d);
  if(phase==='preview'){
    dragMoved=true;
    try{const draft=parse(spliceSource(model.source,edits));showModelScene(draft,editHandles(draft,operationOwner(draft,selection.name)??activeEntry()!));}
    catch{/* Keep the previous valid preview until the pointer returns to valid geometry. */}
  }else{
    dragStart=undefined;if(!dragMoved||!commit(edits,selection.name))render();
  }
}
try{liveScene=makeViewport(viewHost,choose,setHandle,onDrag);}
catch{viewHost.prepend(mk('p','This browser could not start WebGL. The source and inspector are still usable.','viewport-hint'));}

function continueCommand(){
  const draft=commandDraft;if(!draft)return;
  const def=ops[draft.op];
  while(draft.index<def.inputs.length&&draft.args[draft.index]!==undefined)draft.index++;
  if(draft.index>=def.inputs.length){
    commandDraft=undefined;picking=undefined;
    const target=draft.bind?model.entries.get(draft.bind.name):undefined;
    const {name,edit}=addDeclaration(model,draft.op,draft.args as string[],target);
    if(target&&draft.bind)commit([edit,replace(target.args[draft.bind.index],name)],target.name);
    else commit([edit],name);
    render();return;
  }
  const index=draft.index,port=def.inputs[index];
  const names=new Set([...model.entries.values()].filter(e=>port.kinds.includes(kind(e.value))).map(e=>e.name));
  if(!names.size){commandDraft=undefined;picking=undefined;render();notice('No '+port.kinds.join(' or ')+' available for '+port.label+'.',true);return;}
  picking={prompt:def.label+' · pick '+port.label.toLowerCase(),names,apply:name=>{
    draft.args[index]=name;draft.index++;continueCommand();
  }};
  render();
}
function startCommand(op:string,bind?:Bind){
  memberPick=undefined;
  if(!valid){notice('Fix the source error before making viewport edits.',true);return;}
  const args=ops[op].inputs.map(a=>a.fallback===undefined?undefined:JSON.stringify(a.fallback));
  const e=activeEntry(),first=ops[op].inputs.findIndex((p,i)=>p.pick&&args[i]===undefined);
  if(e&&first!==-1&&ops[op].inputs[first].kinds.includes(kind(e.value)))args[first]=e.name;
  activeHandle=undefined;commandDraft={op,args,index:0,bind};continueCommand();
}
const actions:{label:string,tag:string,run:()=>void}[]=[
  {label:'Open model source…',tag:'File',run:()=>$<HTMLInputElement>('#open-file').click()},
  {label:'Download model source',tag:'File',run:fileSave},
  {label:'Frame demo',tag:'View',run:()=>liveScene?.frame($<HTMLSelectElement>('#demo').value!=='lines',grids(model).length>0)},
  ...Object.entries(ops).map(([op,def])=>({label:def.label,tag:def.group,run:()=>startCommand(op)}))
];
function filterCommands(){
  const q=filter.value.toLowerCase().trim(),choices=$('#choices');choices.replaceChildren();
  const available=paletteBind?['distanceField','gradientField'].map(op=>({
    label:ops[op].label,tag:'Depth field',run:()=>startCommand(op,paletteBind)
  })):actions;
  for(const action of available.filter(a=>(a.label+' '+a.tag).toLowerCase().includes(q))){
    const b=button('',()=>{palette.close();action.run();});
    b.append(mk('span',action.label),mk('span',action.tag,'kind'));choices.append(b);
  }
  if(!choices.children.length)choices.append(mk('p','No commands match.','quiet'));
}
function openCommands(bind?:Bind){
  if(palette.open)return;
  paletteBind=bind;filter.value='';filterCommands();palette.showModal();filter.focus();
}
filter.oninput=filterCommands;
filter.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$<HTMLButtonElement>('#choices button')?.click();}};
$('#review-toggle').onclick=()=>{reviewOpen=!reviewOpen;activeHandle=undefined;memberPick=undefined;picking=undefined;commandDraft=undefined;render();};
$('#definitions').onclick=()=>{showDefinitions=!showDefinitions;render();};
$('#source-toggle').onclick=()=>showSource(Boolean(sourceHost.hidden));
$('#command').onclick=()=>openCommands();$('#undo').onclick=()=>undo(editor);$('#redo').onclick=()=>redo(editor);
$<HTMLSelectElement>('#demo').onchange=()=>{
  const demo=$<HTMLSelectElement>('#demo').value,facade=demo!=='lines';
  loadSource(demo==='guided'?studySeed:facade?facadeSource:lineSource,facade);
  if(facade&&demo!=='guided'){selection={name:'panels'};render();}
  notice('Opened '+(facade?'façade':'geometry')+' study · undo to restore the previous source');
};
$('#apply-members').onclick=()=>{
  if(!memberPick)return;
  const e=model.entries.get(memberPick.name),ids=[...memberPick.ids];memberPick=undefined;
  if(e)storeMembers(e,ids);render();
};
$('#cancel-pick').onclick=()=>{picking=undefined;memberPick=undefined;commandDraft=undefined;render();};
$<HTMLInputElement>('#open-file').onchange=async(e)=>{
  const file=(e.target as HTMLInputElement).files?.[0];if(!file)return;
  (e.target as HTMLInputElement).value='';
  if(file.size>100000){notice('Model exceeds the 100 KB prototype limit.',true);return;}
  try{loadSource(await file.text());}catch{notice('Could not read the selected source file.',true);}
};
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!palette.open){liveScene?.cancel();picking=undefined;memberPick=undefined;commandDraft=undefined;render();}
  const typed=(e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]');
  if((e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey||!typed))&&!palette.open){e.preventDefault();openCommands();}
  if(!typed&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
    e.preventDefault();if(e.shiftKey)redo(editor);else undo(editor);
  }
});
const media=matchMedia('(prefers-color-scheme: dark)');
function theme(){
  try{document.documentElement.dataset.theme=localStorage.getItem('testlab-theme')??(media.matches?'dark':'light');}
  catch{document.documentElement.dataset.theme=media.matches?'dark':'light';}
  liveScene?.theme();render();
}
media.addEventListener('change',theme);window.addEventListener('testlab:themechange',theme);
theme();
if(new URLSearchParams(location.search).get('study')==='guided')loadSource(studySeed,true);
else refresh();
