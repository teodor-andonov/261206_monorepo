import {EditorState,Transaction} from '@codemirror/state';
import {EditorView,lineNumbers,keymap,highlightActiveLine} from '@codemirror/view';
import {history,historyKeymap,isolateHistory,redo,undo,indentWithTab} from '@codemirror/commands';
import {javascript} from '@codemirror/lang-javascript';
import {syntaxHighlighting,defaultHighlightStyle} from '@codemirror/language';
import {type V,kind,minus,unit} from './geometry.ts';
import {type Input,type Edit,type Entry,type Gizmo,type Model,portFor,numericSlot,addDeclaration,handlesFor,ops,parse,replace,spliceSource,numberText,operationOwner} from './model.ts';
import {lineSource,facadeSource} from './seeds.ts';
import {studySeed} from './study-seed.ts';
import {gallerySource,exampleOrder} from './examples.ts';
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
  <h1>Viewport Compute Lab</h1><a class="mode-link" href="./portable.html">Executable projects</a>
  <span class="spacer"></span>
  <select id="demo" aria-label="Demo"><option value="examples">Command examples</option><option value="lines">Geometry study</option><option value="facade">Façade study</option><option value="guided">Guide-driven façade</option></select>
  <button id="undo" aria-label="Undo" title="Undo">↶</button><button id="redo" aria-label="Redo" title="Redo">↷</button>
  <button id="review-toggle" aria-pressed="false" hidden>Review</button>
  <button id="source-toggle" aria-expanded="false" aria-controls="source">Source</button>
  <button id="command" aria-controls="palette" aria-expanded="true" title="Toggle commands (K)">Commands</button>
  <button id="inspector-toggle" aria-controls="model-sidebar" aria-expanded="true" title="Toggle model and inspector">Inspector</button>
</header>
<div id="stage">
<section id="palette" aria-label="Commands">
  <div class="command-head"><div class="caps">Commands</div><input id="filter" aria-label="Find command" placeholder="Find a command"></div>
  <div class="choices" id="choices"></div>
</section><div id="left-resize" class="split vertical" role="separator" tabindex="0" aria-label="Resize commands" aria-orientation="vertical"></div><div class="scene-column">
  <div id="viewport"><div class="viewport-caption caps">Perspective</div>
    <div id="pickbar" hidden><span id="pick-text"></span><span class="spacer"></span><button id="apply-members" hidden>Apply picks</button><button id="cancel-pick">Cancel</button></div>
    <div id="hint" class="viewport-hint">Click a shape to inspect it. Drag empty space to orbit.</div>
  </div><section id="review" aria-label="Façade review page" hidden></section><div id="source-resize" class="split horizontal" role="separator" tabindex="0" aria-label="Resize source" aria-orientation="horizontal" hidden></div><div id="source" hidden aria-label="Model source"></div>
</div><div id="right-resize" class="split vertical" role="separator" tabindex="0" aria-label="Resize inspector" aria-orientation="vertical"></div><aside id="model-sidebar" aria-label="Model inspector">
  <div class="index"><div class="index-head"><div class="caps" id="index-label">Model</div><button id="definitions" aria-pressed="false" hidden>All definitions</button></div><div id="entry-list" role="listbox" aria-label="Named model objects"></div></div>
  <div id="explorer-resize" class="split horizontal" role="separator" tabindex="0" aria-label="Resize explorer" aria-orientation="horizontal"></div><div class="inspect" id="inspect"></div>
</aside></div>
<footer><span class="caps" id="footer-label">Source</span><span id="status" role="status" aria-live="polite"></span></footer>
<input id="open-file" type="file" accept=".ts,.txt,.lab" hidden>`;

const $=<E extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<E>(s)!;
const mk=<K extends keyof HTMLElementTagNameMap>(tag:K,content='',cls='')=>{
  const e=document.createElement(tag);e.textContent=content;if(cls)e.className=cls;return e;
};
const button=(title:string,run:()=>void,cls='')=>{const e=mk('button',title,cls);e.type='button';e.onclick=run;return e;};
const addCmd=(box:HTMLElement,text:string,run:()=>void)=>box.append(button(text,run));
const viewHost=$('#viewport'), inspector=$('#inspect'), sourceHost=$('#source'), status=$('#status'), list=$('#entry-list');
const palette=$('#palette'), filter=$<HTMLInputElement>('#filter');
let demoMode='examples';
let model=parse(lineSource), selection:Pick={name:'span'}, activeHandle:number|undefined, valid=true, dragStart:string|undefined;
let dragMoved=false,reviewOpen=false,showDefinitions=false,traceAssessment:string|undefined;
let showInputsFor='';
const studyFocus:StudyFocus={guides:false,edges:true,vertices:false};
const steps:Record<string,string>={assemble:'Overview',guideGrid:'Grid',opaqueFaces:'Panel types',edgeRule:'Fin rule',pickEdges:'Hand-picked fins',framing:'Mullions & transoms',capping:'Top cap'};
const partLabels={glazed:'Glazed panel',opaque:'Opaque panel',mullion:'Mullion',transom:'Transom',fin:'Fin',cap:'Top cap'};
let rules:Gizmo[]=[], nameOnNextEdit:string|undefined, cachedMessage='', handsOff=false, toastTimer:number|undefined;
type Targeting={prompt:string,names:Set<string>,apply:(name:string)=>void,point?:boolean,index?:number};
let picking:Targeting|undefined;
let memberPick:{name:string;grid:string;mode:MemberSet['kind'];ids:Set<string>}|undefined;
type Bind={name:string,index:number};
type CommandDraft={op:string,args:(string|undefined)[],bind?:Bind,error?:string,points:Map<string,V>};
let commandDraft:CommandDraft|undefined;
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
  sourceHost.hidden=!show;$('#source-resize').hidden=!show;$<HTMLButtonElement>('#source-toggle').setAttribute('aria-expanded',String(show));
  if(show)editor.requestMeasure();
}
function fileSave(){
  const blob=new Blob([editor.state.doc.toString()],{type:'text/plain'});
  const url=URL.createObjectURL(blob);
  const a=mk('a');a.href=url;a.download='viewport-model.ts';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  notice('Downloaded viewport-model.ts');
}
function loadSource(text:string,facade=false,mode?:string){
  demoMode=mode??'';
  if(text.length>100000){notice('Model exceeds the 100 KB prototype limit.',true);return;}
  picking=undefined;memberPick=undefined;commandDraft=undefined;activeHandle=undefined;selection={name:''};reviewOpen=false;traceAssessment=undefined;showDefinitions=false;showInputsFor='';
  Object.assign(studyFocus,{guides:false,edges:true,vertices:false,gridOnly:false});
  handsOff=true;
  editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:text},annotations:[isolateHistory.of('full'),Transaction.userEvent.of('input.open')]});
  handsOff=false;refresh();
  const guided=grids(model).length>0;
  if(demoMode==='examples')liveScene?.frameAll();
  else liveScene?.frame(facade||guided||[...model.entries.values()].some(e=>e.op==='panelize'||e.op==='loft'||e.op==='facade'),guided);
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
  if(picking||commandDraft){picking=undefined;commandDraft=undefined;}
  if(!demoMode)demoMode=model.source.startsWith('// Command examples - one editable model')?'examples':grids(model).length?'guided':[...model.entries.values()].some(e=>e.op==='panelize')?'facade':'lines';
  $<HTMLSelectElement>('#demo').value=demoMode;

  cachedMessage='Valid model · '+model.entries.size+' definitions';
  statusLine(cachedMessage);render();
}

function relatedInputs(entry:Entry|undefined){
  const sources=new Set<string>();
  function visit(e:Entry|undefined){for(const a of e?.args??[])if(a.target&&!sources.has(a.target)){sources.add(a.target);visit(model.entries.get(a.target));}}
  visit(entry);return sources;
}
function showModelScene(m:Model,gizmoRules=rules,pick=selection){
  const kindName=m.entries.get(pick.name)?.value;
  const traced=traceAssessment?m.entries.get(traceAssessment)?.value:undefined;
  const highlight=typeof traced==='object'&&traced.kind==='assessment'?traced.flagged:undefined;
  if(typeof kindName!=='object'||kindName.kind!=='studyGrid')studyFocus.gridOnly=false;
  const overlay=typeof kindName==='object'&&(kindName.kind==='baySet'||kindName.kind==='divisionSet');
  liveScene?.draw(m,pick,gizmoRules,commandDraft?undefined:activeHandle,relatedInputs(m.entries.get(pick.name)),
    memberPick?new Set([memberPick.grid]):picking?.names,{...studyFocus,highlight,guides:studyFocus.guides||overlay,memberMode:memberPick?{kind:memberPick.mode,ids:memberPick.ids}:undefined});
}
function editHandles(m:Model,e:Entry):Gizmo[]{
  const g=e.value;const loft=grids(m)[0]?.grid.loft??[...m.entries.values()].map(e=>e.value).find((v):v is import('./study.ts').Loft=>typeof v==='object'&&v.kind==='loft');
  if(loft&&typeof g==='object'&&(g.kind==='bayGuide'||g.kind==='divisionGuide')){
    const slot=numericSlot(m,e.args[0]);if(!slot)return [];
    const position=guidePosition(loft,g);
    const before=guidePosition(loft,{...g,at:Math.max(0,g.at-.01)});
    const after=guidePosition(loft,{...g,at:Math.min(1,g.at+.01)});
    return [{label:'Slide guide',mode:'length',position,direction:unit(minus(after,before)),
      edits:p=>[replace(slot,numberText(nearGuide(loft,g,p)))]}];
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
  const selectedPage=activeEntry();
  const pageEntry=selectedPage?.op==='reviewPage'?selectedPage:[...model.entries.values()].find(e=>typeof e.value==='object'&&e.value.kind==='studyPage');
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
  const guided=grids(model).length>0, simple=guided&&!showDefinitions&&demoMode!=='examples';
  $('#index-label').textContent=demoMode==='examples'?'Explorer':guided?'Façade':'Model';
  $('#definitions').hidden=!guided||demoMode==='examples';
  $('#definitions').setAttribute('aria-pressed',String(showDefinitions));
  $('#definitions').textContent=showDefinitions?'Simple list':'All definitions';
  const names=picking?entryList.filter(x=>picking!.names.has(x.name)):
    simple?Object.keys(steps).flatMap(op=>entryList.filter(x=>x.op===op)):
    entryList.filter(x=>x.def||x.args[0].target===undefined);
  const sectionStarts=demoMode==='examples'&&!picking?[...model.source.matchAll(/^\/\/ (0[1-4] - .*)$/gm)]:[];
  let sectionIndex=-1;
  for(const item of names){
    const section=sectionStarts.findLastIndex(m=>(m.index??0)<item.from);
    if(section>=0&&section!==sectionIndex){sectionIndex=section;list.append(mk('div',sectionStarts[section][1],'explorer-group'));}
    const b=button('',()=>choose({name:item.name}),'entry');
    b.setAttribute('aria-label',item.name+' '+kind(item.value));
    b.setAttribute('role','option');b.setAttribute('aria-selected',String(item.name===e?.name));
    b.title=item.def?.label??kind(item.value);
    if(simple&&!picking){b.textContent=steps[item.op??'']??item.name;b.setAttribute('aria-label',b.textContent);}
    else b.append(mk('span',item.name,'id'),mk('span',kind(item.value),'kind'));
    list.append(b);
  }
  inspector.replaceChildren();inspector.append(mk('div',commandDraft?'Creating':picking?'Pick an input':'Inspector','caps'));
  if(commandDraft){renderCommandForm();}
  else if(!e){inspector.append(mk('p','No definitions yet. Use Commands or edit the source.','quiet'));}
  if(e&&!commandDraft){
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
      const port=e.def?portFor(e.def,i):undefined;
      renderInputPort(inspector,port,port?.label??'Value',a.text,i,e);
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
  $('#pickbar').hidden=!picking&&!memberPick&&!commandDraft;
  $('#apply-members').hidden=!memberPick;
  if(memberPick)$('#pick-text').textContent=(memberPick.mode==='faceSet'?'Pick opaque faces':'Pick vertical edges')+' · '+memberPick.ids.size+' selected';
  if(picking)$('#pick-text').textContent=picking.prompt+' · click in the scene or Explorer';
  if(commandDraft&&picking?.point)$('#pick-text').textContent+='; or click empty ground to create a point.';
  if(commandDraft&&!picking)$('#pick-text').textContent=ops[commandDraft.op].label+' - set inputs in Inspector, then Apply.';
  $('#cancel-pick').textContent=commandDraft?'Cancel command':'Cancel';
  $('#hint').textContent=activeHandle===undefined?'Click a shape to inspect it. Drag empty space to orbit.':'Drag the gizmo to edit its source input. Esc cancels.';
  if(commandDraft)showDraftPreview();else showModelScene(model);
  liveScene?.useGizmo(valid&&!commandDraft&&!picking&&!memberPick&&activeHandle!==undefined?rules[activeHandle]:undefined);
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
try{liveScene=makeViewport(viewHost,choose,setHandle,onDrag,p=>{if(commandDraft&&picking?.point)createDraftPoint(p);});}
catch{viewHost.prepend(mk('p','This browser could not start WebGL. The source and inspector are still usable.','viewport-hint'));}

function setCommands(show:boolean){
  palette.hidden=!show;$('#command').setAttribute('aria-expanded',String(show));
  $('#stage').classList.toggle('no-commands',!show);
}
function setInspector(show:boolean){
  $('#model-sidebar').hidden=!show;$('#inspector-toggle').setAttribute('aria-expanded',String(show));
  $('#stage').classList.toggle('no-inspector',!show);
}
function loadGallery(){
  paletteBind=undefined;filter.value='';loadSource(gallerySource,false,'examples');
  selection={name:'span'};render();filterCommands();liveScene?.frameAll();
}
function draftWithPoints(d:CommandDraft){
  const declared=[...d.points].map(([name,p])=>'const '+name+' = point('+p.map(numberText).join(', ')+');\n').join('');
  return declared?parse(model.source+'\n'+declared):model;
}
function candidatesFor(kinds:import('./geometry.ts').Kind[],bind?:Bind){
  const m=commandDraft?draftWithPoints(commandDraft):model;
  return [...m.entries.values()].filter(e=>e.name!==bind?.name&&kinds.includes(kind(e.value)));
}
function commandEdits(d:CommandDraft){
  const target=d.bind?model.entries.get(d.bind.name):undefined;
  const {name,edit}=addDeclaration(model,d.op,d.args as string[],target);
  const points=[...d.points].filter(([key])=>d.args.includes(key)).map(([key,p])=>'const '+key+' = point('+p.map(numberText).join(', ')+');\n').join('');
  const insertion={...edit,insert:(points?'\n'+points:'')+edit.insert};
  return {name,next:target?.name??name,edits:target&&d.bind?[insertion,replace(target.args[d.bind.index],name)]:[insertion]};
}
function showDraftPreview(){
  const d=commandDraft;if(!d)return;
  let preview=draftWithPoints(d), pick:Pick=selection,ready=false;
  if(d.args.every(a=>a!==undefined&&a.trim())){
    try{const {name,edits}=commandEdits(d);preview=parse(spliceSource(model.source,edits));pick={name};ready=true;}
    catch{/* Invalid or incomplete draft never changes the committed scene. */}
  }
  if(!picking&&ready)$('#pick-text').textContent=ops[d.op].label+' - Preview ready. Apply to create or edit the inputs.';
  showModelScene(preview,[],pick);
}
function nextCommandInput(){
  const d=commandDraft;if(!d)return;
  const i=d.args.findIndex((arg,i)=>arg===undefined&&portFor(ops[d.op],i)?.pick);
  if(i>=0)commandPick(i,false);else picking=undefined;
}
function startCommand(op:string,bind?:Bind){
  memberPick=undefined;picking=undefined;activeHandle=undefined;reviewOpen=false;
  if(!valid){notice('Fix the source error before making viewport edits.',true);return;}
  const def=ops[op],args=def.inputs.map(p=>p.fallback===undefined?undefined:JSON.stringify(p.fallback));
  if(op==='point'){const e=activeEntry();if(e&&typeof e.value==='object'&&e.value.kind==='point')args[0]=numberText(e.value.p[0]+1);}
  commandDraft={op,args,bind,points:new Map()};setInspector(true);nextCommandInput();render();filterCommands();
}
function cancelCommand(){
  commandDraft=undefined;picking=undefined;paletteBind=undefined;render();filterCommands();
}
function setDraftArg(i:number,value:string|undefined,advance=true){
  const d=commandDraft;if(!d)return;
  d.args[i]=value;d.error=undefined;
  if(advance&&picking?.index===i){picking=undefined;nextCommandInput();}
}
function commandPick(i:number,redraw=true){
  const d=commandDraft;if(!d)return;
  const port=i>=0?portFor(ops[d.op],i)!:undefined;
  const names=new Set(port?candidatesFor(port.kinds,d.bind).map(x=>x.name):[]);
  setInspector(true);
  picking={prompt:ops[d.op].label+' - '+(port?'pick '+port.label:'pick location on ground'),names,index:i,
    point:i<0||Boolean(port?.kinds.includes('point')),
    apply:name=>{if(commandDraft!==d)return;setDraftArg(i,name,false);nextCommandInput();}
  };
  if(redraw)render();
}
function createDraftPoint(p:V){
  const d=commandDraft,i=picking?.index;if(!d||i===undefined)return;
  if(i<0){d.args=p.map(numberText);picking=undefined;render();return;}
  let n=1,name='point'+n;
  while(model.entries.has(name)||d.points.has(name))name='point'+(++n);
  d.points.set(name,p);setDraftArg(i,name,false);picking=undefined;nextCommandInput();render();
}
function applyCommand(){
  const d=commandDraft;if(!d||!valid)return;
  if(d.args.some(a=>a===undefined||!a.trim())){d.error='Choose or enter every input before applying.';render();return;}
  const {name,next,edits}=commandEdits(d);
  try{parse(spliceSource(model.source,edits));}
  catch(e){d.error=e instanceof Error?e.message:String(e);render();return;}
  commandDraft=undefined;picking=undefined;paletteBind=undefined;
  if(commit(edits,next)){notice('Created '+name+'.');}
  render();filterCommands();
}
const enumOptions:Record<string,[string,string][]>={Orientation:[['XY','XY'],['XZ','XZ'],['YZ','YZ']],Rule:[['none','None'],['primary','Primary vertical edges'],['all','All vertical edges']],Camera:[['front','front'],['axon','axon']],Colors:[['material','material'],['type','type'],['flatness','flatness']]};
// Both creation and editing render the same port rows. Only their write target differs.
function renderInputPort(host:HTMLElement,port:Input|undefined,label:string,value:string|undefined,i:number,e?:Entry){
  const d=e?undefined:commandDraft;
  const target=e?e.args[i]?.target:value&&candidatesFor(port?.kinds??[],d?.bind).some(x=>x.name===value)?value:undefined;
  const row=mk('div','','port');row.dataset.port=label;
  if(d&&picking?.index===i)row.classList.add('active-port');
  row.append(mk('span',label));
  const literal=port?port.kinds.some(k=>k==='number'||k==='string'):typeof e?.value!=='object';
  const opts=port?candidatesFor(port.kinds,d?.bind):[];
  const write=(arg:string|undefined)=>{if(d){setDraftArg(i,arg);render();}else if(arg!==undefined&&e)commit([replace(e.args[i],arg)],e.name);};
  const chooseReference=Boolean(d&&port&&(port.pick||!literal||opts.length));
  if(chooseReference){
    const select=mk('select');select.setAttribute('aria-label','Command input '+label);
    const option=(v:string,name:string)=>{const item=mk('option',name);item.value=v;select.append(item);};
    option('','Choose '+port!.kinds.join(' / '));if(literal)option('@literal','Enter a value');
    opts.forEach(x=>option(x.name,x.name+' ('+kind(x.value)+')'));
    select.value=target??(literal&&value!==undefined?'@literal':'');
    select.onchange=()=>write(select.value==='@literal'?JSON.stringify(port!.fallback??(port!.kinds.includes('number')?0:'')):select.value||undefined);
    row.append(select);
    if(!opts.length&&!literal)row.append(mk('small',port!.kinds.includes('point')?'Pick empty ground to create a point.':'No compatible input yet. Create one first.','quiet port-help'));
  }else if(e&&target){
    const follow=button(target,()=>choose({name:target}),'reference id');follow.setAttribute('aria-label','Follow '+label+' '+target);row.append(follow);
  }
  if(literal&&!target&&(!chooseReference||value!==undefined)){
    const numeric=port?port.kinds.includes('number')&&typeof port.fallback!=='string':typeof e?.value==='number';
    const options=enumOptions[label];let f:HTMLInputElement|HTMLSelectElement;
    if(options){f=mk('select');for(const [v,t] of options){const item=mk('option',t);item.value=v;f.append(item);}}
    else {f=mk('input');f.type=numeric?'number':'text';f.step='any';}
    try{f.value=numeric?(value??'').replaceAll('_','').replace(/^-\s+/,'-'):JSON.parse(value??'""');}catch{f.value=(value??'').replace(/^['"]|['"]$/g,'');}
    f.setAttribute('aria-label',d?(chooseReference?'Command value ':'Command input ')+label:label);
    f.disabled=!valid;if(chooseReference)f.classList.add('port-literal');
    const val=()=>numeric?(f.value.trim()&&Number.isFinite(Number(f.value))?numberText(Number(f.value)):undefined):JSON.stringify(f.value);
    if(d)f.oninput=()=>{setDraftArg(i,val(),false);showDraftPreview();};
    else {
      const original=f.value;
      f.addEventListener('change',()=>{const arg=val();if(arg===undefined){f.value=original;return;}write(arg);});
      f.addEventListener('keydown',ev=>{if((ev as KeyboardEvent).key==='Enter'){ev.preventDefault();f.blur();}});
    }
    row.append(f);
  }
  if(port&&(port.pick||target||d&&opts.length)){
    const b=button('Pick',()=>d?commandPick(i):startRewire(e!,i),'pick');b.disabled=!valid||!opts.length&&!port.kinds.includes('point');
    b.setAttribute('aria-label',(d?'Pick command input ':'Pick source for ')+label);row.append(b);
  }
  if(d&&i>=ops[d.op].inputs.length)row.append(button('Remove',()=>{d.args.splice(i,1);picking=undefined;nextCommandInput();render();}));
  host.append(row);
}
function renderCommandForm(){
  const d=commandDraft;if(!d)return;
  const host=mk('div','','command-form');host.id='command-form';inspector.append(host);
  const def=ops[d.op];host.append(mk('h2',def.label),mk('p','New construct - not saved until Apply. Pick an input or choose its name.','quiet'));
  if(d.op==='point')host.append(button('Pick location',()=>commandPick(-1)));
  d.args.forEach((arg,i)=>{const port=portFor(def,i)!;renderInputPort(host,port,port.label,arg,i);});
  if(def.extra)host.append(button('Add '+def.extra.label,()=>{d.args.push(def.extra!.fallback===undefined?undefined:JSON.stringify(def.extra!.fallback));nextCommandInput();render();}));
  if(d.error)host.append(mk('p',d.error,'error command-error'));
  const controls=mk('div','','command-controls');
  const apply=button('Apply',applyCommand,'primary');apply.disabled=!valid;controls.append(apply,button('Cancel command',cancelCommand));host.append(controls);
}

const actions:{label:string,tag:string,op?:string,run:()=>void}[]=[
  ...exampleOrder.map(op=>({label:ops[op].label,tag:ops[op].group,op,run:()=>startCommand(op)})),
  ...Object.entries(ops).filter(([op])=>!exampleOrder.includes(op as typeof exampleOrder[number])).map(([op,def])=>({label:def.label,tag:def.group,op,run:()=>startCommand(op)})),
  {label:'Open model source.',tag:'File',run:()=>$<HTMLInputElement>('#open-file').click()},
  {label:'Download model source',tag:'File',run:fileSave},
  {label:'Frame demo',tag:'View',run:()=>demoMode==='examples'?liveScene?.frameAll():liveScene?.frame($<HTMLSelectElement>('#demo').value!=='lines',grids(model).length>0)}
];
function filterCommands(){
  const q=filter.value.toLowerCase().trim(),choices=$('#choices');choices.replaceChildren();
  const available=paletteBind?['distanceField','gradientField'].map(op=>({
    label:ops[op].label,tag:'Depth field',run:()=>startCommand(op,paletteBind)
  })):actions;
  for(const action of available.filter(a=>(a.label+' '+a.tag).toLowerCase().includes(q))){
    const b=button('',()=>action.run());
    b.append(mk('span',action.label),mk('span',action.tag,'kind'));choices.append(b);
  }
  if(!choices.children.length)choices.append(mk('p','No commands match.','quiet'));
}
function openCommands(bind?:Bind){
  commandDraft=undefined;picking=undefined;paletteBind=bind;filter.value='';
  setCommands(true);filterCommands();render();filter.focus();
}
filter.oninput=filterCommands;
filter.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$<HTMLButtonElement>('#choices button')?.click();}};
$('#inspector-toggle').onclick=()=>setInspector(Boolean($('#model-sidebar').hidden));
function splitter(id:string,axis:'x'|'y',initial:()=>number,apply:(n:number)=>void,direction=1){
  const bar=$(id);
  let start=0,original=0;
  bar.addEventListener('pointerdown',e=>{e.preventDefault();start=axis==='x'?e.clientX:e.clientY;original=initial();bar.setPointerCapture(e.pointerId);});
  bar.addEventListener('pointermove',e=>{if(bar.hasPointerCapture(e.pointerId))apply(original+direction*((axis==='x'?e.clientX:e.clientY)-start));});
  bar.addEventListener('keydown',e=>{
    const key=axis==='x'?(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0):(e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0);
    if(key){e.preventDefault();apply(initial()+key*direction*20);}
  });
}
const stage=$('#stage'), sidebar=$('#model-sidebar'), sceneColumn=$('.scene-column');
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
splitter('#left-resize','x',()=>palette.clientWidth,n=>stage.style.setProperty('--left-size',clamp(n,155,Math.min(440,stage.clientWidth*.42))+'px'));
splitter('#right-resize','x',()=>sidebar.clientWidth,n=>stage.style.setProperty('--right-size',clamp(n,200,Math.min(520,stage.clientWidth*.48))+'px'),-1);
splitter('#source-resize','y',()=>sourceHost.clientHeight,n=>{sceneColumn.style.setProperty('--source-size',clamp(n,85,sceneColumn.clientHeight*.72)+'px');editor.requestMeasure();},-1);
splitter('#explorer-resize','y',()=>$('.index').clientHeight,n=>sidebar.style.setProperty('--explorer-size',clamp(n,75,sidebar.clientHeight-100)+'px'));

$('#review-toggle').onclick=()=>{reviewOpen=!reviewOpen;activeHandle=undefined;memberPick=undefined;picking=undefined;commandDraft=undefined;render();};
$('#definitions').onclick=()=>{showDefinitions=!showDefinitions;render();};
$('#source-toggle').onclick=()=>showSource(Boolean(sourceHost.hidden));
$('#command').onclick=()=>setCommands(Boolean(palette.hidden));$('#undo').onclick=()=>undo(editor);$('#redo').onclick=()=>redo(editor);
$<HTMLSelectElement>('#demo').onchange=()=>{
  const demo=$<HTMLSelectElement>('#demo').value,facade=demo!=='lines';
  if(demo==='examples'){loadGallery();return;}
  paletteBind=undefined;filter.value='';
  loadSource(demo==='guided'?studySeed:facade?facadeSource:lineSource,facade,demo);filterCommands();
  if(facade&&demo!=='guided'){selection={name:'panels'};render();}
  notice('Opened '+(facade?'façade':'geometry')+' study · undo to restore the previous source');
};
$('#apply-members').onclick=()=>{
  if(!memberPick)return;
  const e=model.entries.get(memberPick.name),ids=[...memberPick.ids];memberPick=undefined;
  if(e)storeMembers(e,ids);render();
};
$('#cancel-pick').onclick=()=>{if(commandDraft){cancelCommand();return;}picking=undefined;memberPick=undefined;render();};
$<HTMLInputElement>('#open-file').onchange=async(e)=>{
  const file=(e.target as HTMLInputElement).files?.[0];if(!file)return;
  (e.target as HTMLInputElement).value='';
  if(file.size>100000){notice('Model exceeds the 100 KB prototype limit.',true);return;}
  try{loadSource(await file.text());}catch{notice('Could not read the selected source file.',true);}
};
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){liveScene?.cancel();picking=undefined;memberPick=undefined;cancelCommand();}
  const typed=(e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]');
  if((e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey||!typed)) ){e.preventDefault();setCommands(true);filter.focus();}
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
if(new URLSearchParams(location.search).get('study')==='guided'){loadSource(studySeed,true,'guided');filterCommands();}
else loadGallery();
if(matchMedia('(max-width: 720px)').matches&&demoMode!=='examples')setCommands(false);
