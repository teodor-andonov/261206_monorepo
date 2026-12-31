import {publishSet} from '../portable-project/publish-set.ts';
import {browserPng} from './publication-raster.ts';
import {showPublishDialog} from './ui/publish-dialog.tsx';
import {importPayload,type RhinoMember} from '../portable-project/rhino-reference.ts';
import {decodeAssets,browserRhino} from './rhino-browser.ts';
import {export3dm,type ExportRequest} from '../portable-project/rhino-export.ts';
import type {ProjectFiles as Files,Evaluation} from './portable-eval.ts';
import {validateProject,readFolder,writeFolder,syncDirection,sameFiles,sameFile,type Folder,type Snapshot} from './project-folder.ts';
import {SMLIB_PACKAGE,SMLIB_VERSION} from './smlib-host.ts';
import {starterProjectFiles,newProjectFiles,boundaryProjectFiles,smlibProjectFiles} from './portable-files.ts';
import {makeViewport,pickContains,picksOverlap,type Pick} from './viewport.ts';
import {definitions,replaceSpan,editArgument,argumentAt,editArgumentPath,editDisplay,editVisibility,overrideMember,uniqueName,appendCommand,type Argument,type PendingPoint} from './portable-source.ts';
import {viewMarks,viewSettings,markOccurrences,mergeMarks,projectionMetrics,type Mark} from './portable-page.ts';
import {renderPage,AddressedTable} from './ui/page-view';
import {length,add,sub,unit,mul,dot,sample,memberAt,memberEntries,pathKey,keyPath,hasGeometry,isMemberSelection,selectionEntries,type Member,type Value,type Command,type Port,type Primitive,type V,type Point,type Curve,type Plane,type Frame,type PageItem,type HandleMode} from '../portable-project/core.ts';
import type {Gizmo,CornerControl} from './viewport.ts';
import {EditorState,StateEffect,StateField} from '@codemirror/state';
import {EditorView,lineNumbers,highlightActiveLine,Decoration,keymap,type DecorationSet} from '@codemirror/view';
import {javascript} from '@codemirror/lang-javascript';
import {defaultKeymap} from '@codemirror/commands';
import {syntaxHighlighting,HighlightStyle} from '@codemirror/language';
import {tags} from '@lezer/highlight';
import {dataReferences,referenceCandidates,pickKey,compatibleValue,resolveOccurrence} from './data-references.ts';
import {visibilityRules,visibleAt,rootsForVisibility,type VisibilityOverride} from './visibility.ts';
import {computeGraph,graphLayout,type GraphNode} from './compute-graph.ts';
import type {DataReference} from './data-references.ts';
import {renderGraph as drawGraph} from './ui/graph-view';
import {upstreamFocus,contextOccurrences,type ContextRole,type FocusPlan} from './focus-model.ts';
import {editableOrange} from './focus-colors.ts';
import {assignmentPlan,listReferences,referenceList,appendList,reorderList,portReady,draftReady} from './command-session.ts';
import {actionEntry,designEntry,matchesQuery,matchesShortcut,commandTitle,type ActionCommand,type CatalogueEntry} from './command-catalogue.ts';
import {worldWorkplane,localCoordinates,worldCoordinates,constrainLocal,snapParameters,type AxisLock,type PointSnap,type PointPlacement,type PlacementHit} from './point-placement.ts';
import {beginActivity,escapeAction,type Activity} from './interaction-state.ts';
import {isRowRecord} from './record-table.ts';
import {mountWorkspace,showSyncDialog} from './ui/shell.tsx';
import {renderRegion} from './ui/mount.tsx';
import {ExplorerView,CommandPalette,CallIdentity,type ExplorerGroup,type ExplorerRow} from './ui/construction.tsx';
import {memberOverrideScope,writableInput,panelScope,connectedSource} from './edit-scope';
import {acceptsPort,editPatchSource,deleteBindings} from './source-operations';
import {Fragment,type ReactNode} from 'react';
import {Action,Field,Choice} from './ui/fields';
import {OutputTree} from './ui/output-tree';
import {NativeSelect,NativeSelectOption} from './ui/shadcn/native-select';
import {Label} from './ui/shadcn/label';
import {Separator} from './ui/shadcn/separator';
import {RecordTableEditor} from './ui/record-table-editor';
import './ui/tokens.css';
import './style.css';
import './portable.css';
const root=document.querySelector<HTMLElement>('#app')!;
let visibleOnly=false;
const workspacePanels=mountWorkspace(root,v=>{visibleOnly=v;renderExplorer()},active=>setGraph(active));
const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;return x};
type Draft={ambiguous?:string[];edit?:boolean;insert?:{consumer:string;index:number};change?:{text:string;label:string;pick:Pick};descriptor:Command;name:string;args:string[];pending:Record<string,PendingPoint>};
type PickTarget={port:Port;index:number;edit?:string;path?:number[]};
let representation='';
let focusCached:{model:Evaluation;source:string;name:string;plan:FocusPlan}|undefined;
let placementSelection:number|undefined;
type SessionSnapshot={selected:Pick[];revealed:string[];rangeAnchor:string;representation:string;placementSelection:number|undefined};
type HistoryEntry={source:Files};
type InteractionSnapshot=SessionSnapshot&{camera:ReturnType<typeof viewport.cameraSnapshot>;movePoint:boolean;activeHandle:number};
let activity:Activity<InteractionSnapshot>|undefined,referenceBefore:ReturnType<typeof viewport.cameraSnapshot>|undefined,referenceArgBefore:string|undefined,referencePendingBefore:Record<string,PendingPoint>|undefined,referenceAnchorBefore:V|undefined;
const trail:SessionSnapshot[]=[];
function captureSession():SessionSnapshot{return {selected:selectedPicks().map(p=>({...p})),revealed:[...revealed],rangeAnchor,representation,placementSelection}}
function restoreSession(snapshot:SessionSnapshot){
 revealed=new Set(snapshot.revealed);representation=snapshot.representation;placementSelection=snapshot.placementSelection;
 selection=snapshot.selected[0]??{name:''};multi=snapshot.selected.slice(1);movePoint=false;activeHandle=0;rangeAnchor=snapshot.rangeAnchor;
}
function captureInteraction():InteractionSnapshot{return {...captureSession(),camera:viewport.cameraSnapshot(),movePoint,activeHandle}}
function restoreInteraction(snapshot:InteractionSnapshot){restoreSession(snapshot);movePoint=snapshot.movePoint;activeHandle=snapshot.activeHandle;viewport.restoreCamera(snapshot.camera)}

function captureReference(target:PickTarget){
 referenceAnchorBefore=placementAnchor;
 referenceBefore=viewport.cameraSnapshot();referenceArgBefore=draft?.args[target.index];referencePendingBefore=draft?{...draft.pending}:undefined;pickTarget=target;
}
function startReference(target:PickTarget){if(target.edit&&target.index===0&&target.path?.length===1&&descriptor(target.edit)?.name==='discoverPatches'){startPatchEdit(target.edit);return}if(!activity)activity=beginActivity('reference',captureInteraction());captureReference(target);movePoint=false;render()}
function finishActivity(){placementAnchor=undefined;pointLastReason='';activity=undefined;referenceBefore=undefined;referenceArgBefore=undefined;referencePendingBefore=undefined}
function cancelActivity(){const before=activity?.before;finishActivity();if(before)restoreInteraction(before)}
function cancelReference(){if(!draft){cancel();return}if(pickTarget?.port.kind==='objects'&&referenceArgBefore!==undefined){draft.args[pickTarget.index]=referenceArgBefore;if(referencePendingBefore)draft.pending=referencePendingBefore;preview=undefined;draftError=undefined}placementAnchor=referenceAnchorBefore;pickTarget=undefined;if(referenceBefore)viewport.restoreCamera(referenceBefore);referenceBefore=undefined;render();queuePreview()}
function escapeInteraction(){switch(escapeAction({reference:!!pickTarget||activity?.kind==='reference',draft:!!draft,drag:!!dragPlan,exploring:!!trail.length})){
 case 'cancel-reference':cancelReference();break;case 'cancel-command':cancel();break;case 'cancel-drag':viewport.cancel();break;case 'back':restoreSession(trail.pop()!);render();break;case 'clear-selection':viewport.cancel();clearSelection();break
}}
let pointPlane='XY',pointObjectSnap=true,pointGridSnap=false,pointGridStep=.1,pointAxis:AxisLock='none',pointU=0,pointV=0,pointDistance=0,pointAssociate=false,placementAnchor:V|undefined,pointLastReason='';
let drawnByName=new Map<string,Pick[]>(),drawnSources=new Set<Primitive>(),drawnSelected:Pick[]=[];
let multi:Pick[]=[];
let files:Files={...starterProjectFiles},filename='project.ts',model:Evaluation={values:{},commands:[],display:[],groups:{}},selection:Pick={name:'panels'},worker:Worker|undefined,sourceRevision=0,ready=false,first=true,busy=false;
let draft:Draft|undefined,pickTarget:PickTarget|undefined,preview:Evaluation|undefined,revealed=new Set<string>(),movePoint=false,undoStack:HistoryEntry[]=[],redoStack:HistoryEntry[]=[],lastRun:Files={...files};
const code=$('#code'),fileSelect=$<HTMLSelectElement>('#file-select');
let syncingEditor=false;
type SourceMarker={from:number;address:string;selected?:boolean;role?:ContextRole};
const setSourceMarker=StateEffect.define<SourceMarker[]>();
const sourceMarker=StateField.define<DecorationSet>({
 create:()=>Decoration.none,update:(value,tr)=>{value=value.map(tr.changes);for(const effect of tr.effects)if(effect.is(setSourceMarker)){
  const lines=new Map<number,SourceMarker[]>();for(const m of effect.value){const from=tr.state.doc.lineAt(m.from).from,marks=lines.get(from)??[];marks.push(m);lines.set(from,marks)}
   value=Decoration.set([...lines].map(([from,marks])=>Decoration.line({attributes:{class:marks.some(m=>m.selected)?'cm-selected-binding':'cm-context-binding','data-focus-role':marks[0].role??'',title:marks[0].selected?'Selected output: '+marks.filter(m=>m.selected).map(m=>m.address).join(', '):marks.map(m=>m.address).join(', ')}}).range(from)),true)
 }return value},provide:f=>EditorView.decorations.from(f)
});
let markerIdentity='',sourceMarkerQueued=false;
function syncSourceMarker(){
 if(sourceMarkerQueued)return;sourceMarkerQueued=true;queueMicrotask(()=>{sourceMarkerQueued=false;
  const defs=definitions(source()),selectedMarkers:SourceMarker[]=filename==='project.ts'?visualPicks().flatMap(p=>{const d=defs.get(p.name);return d?[{from:d.from,address:refForPick(p)??p.name,selected:true}]:[]}):[];
   const exploring=trail.length,markers=[...selectedMarkers];if(exploring&&filename==='project.ts')for(const [name,d] of defs){const role=visibleRole({name});if(role)markers.push({from:d.from,address:name,role})}
  const id=JSON.stringify([markers,sourceRevision,filename]);
  code.dataset.selectedAddress=selectedMarkers[0]?.address??'';code.dataset.selectedAddresses=JSON.stringify(selectedMarkers.map(m=>m.address));
  if(id!==markerIdentity){markerIdentity=id;const effects:StateEffect<unknown>[]=[setSourceMarker.of(markers)];if(selectedMarkers[0]&&!editor.hasFocus)effects.push(EditorView.scrollIntoView(selectedMarkers[0].from,{y:'nearest'}));editor.dispatch({effects})}
 })
}
function selectSourceAt(position:number){if(filename!=='project.ts'||draft||pickTarget||!ready||busy)return;
 const definition=[...definitions(source()).values()].find(d=>position>=d.from&&position<=d.to);if(!definition||!current(definition.name))return;
 const arg=definition.args.find(a=>position>=a.from&&position<=a.to&&a.ref);const reference=arg?.ref?references.resolve(arg.ref):undefined;
 const picked=reference?.pick??{name:definition.name};if(!samePick(selection,picked))choose(picked,false,true)
}
const projectHighlight=HighlightStyle.define([
 {tag:[tags.keyword,tags.operatorKeyword,tags.modifier],color:'var(--syntax-keyword)'},
 {tag:[tags.string,tags.special(tags.string)],color:'var(--syntax-string)'},
 {tag:[tags.number,tags.bool,tags.null],color:'var(--syntax-number)'},
 {tag:[tags.comment,tags.lineComment,tags.blockComment],color:'var(--syntax-comment)',fontStyle:'italic'},
 {tag:[tags.function(tags.variableName),tags.function(tags.propertyName),tags.definition(tags.variableName)],color:'var(--syntax-function)'},
 {tag:[tags.typeName,tags.className,tags.namespace],color:'var(--syntax-type)'},
 {tag:[tags.variableName,tags.propertyName,tags.name],color:'var(--foreground)'},
 {tag:[tags.operator,tags.punctuation,tags.bracket],color:'var(--muted-foreground)'}
]);
const editor=new EditorView({parent:code,state:EditorState.create({doc:files[filename] as string,extensions:[keymap.of(defaultKeymap),lineNumbers(),highlightActiveLine(),sourceMarker,javascript({typescript:true}),syntaxHighlighting(projectHighlight),EditorView.theme({'&':{background:'var(--background)',color:'var(--foreground)',height:'100%',fontSize:'12px'},'.cm-gutters':{background:'var(--sidebar)',color:'var(--muted-foreground)',borderColor:'var(--border)'},'.cm-activeLine,.cm-activeLineGutter':{background:'var(--accent)'}}),EditorView.updateListener.of(u=>{if(u.docChanged&&!syncingEditor){files[filename]=u.state.doc.toString();sourceRevision++;ready=false;invalidatePreviews();movePoint=false;status('Source changed – Run to evaluate');render()}else if(u.selectionSet&&u.state.selection.main.empty&&!syncingEditor&&u.transactions.some(tr=>tr.isUserEvent('select.pointer'))){const position=u.state.selection.main.head;queueMicrotask(()=>selectSourceAt(position))}})]})});
function updateEditor(value:string){syncingEditor=true;markerIdentity='';editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:value},effects:setSourceMarker.of([])});syncingEditor=false;syncSourceMarker()}
const source=()=>files['project.ts'] as string;
function status(text:string,error=false){$('#status').textContent=text;$('#status').className=error?'truncate text-destructive':'truncate text-muted-foreground'}
function setFiles(next:Files,focus=filename){sourceRevision++;invalidatePreviews();files={...next};filename=Object.hasOwn(files,focus)?focus:'project.ts';fileSelect.replaceChildren(...Object.keys(files).filter(k=>typeof files[k]==='string').map(k=>{const o=el('option',k);o.value=k;return o}));fileSelect.value=filename;updateEditor(files[filename] as string??'');}
let references=dataReferences(model.values);
function current(name:string){return model.values[name]??references.resolve(name)?.value}
function refForPick(p:Pick){return references.pick(p)?.expression}
function compatibleRefs(port:Port){const consumer=draft?.edit?draft.name:!draft&&port.collectionOf&&descriptor(selection.name)?.name==='discoverPatches'?selection.name:undefined;const blocked=consumer?new Set([consumer,...computeGraph(source(),model).filter(n=>n.inputs.some(i=>i.refs.some(r=>r.pick.name===consumer))).map(n=>n.name)]):undefined;return referenceCandidates(references,port.accept).filter(r=>acceptsPort(r.value,port)&&!blocked?.has(r.pick.name))}
// Bound the menu, but keep named authored results ahead of their many generated leaves.
function menuRefs(port:Port){return compatibleRefs(port).sort((a,b)=>Number(!!a.pick.member)-Number(!!b.pick.member)).slice(0,180)}
function rootForRef(name:string){return references.resolve(name)?.pick.name??name}
function pickForRef(name:string){return references.resolve(name)?.pick??{name}}
function activeView(){return viewSettings(current(representation),representation)}
function shownNames(){return activeView()?.objects??model.display}
function actualVisibleRules(){return visibilityRules(references,shownNames(),model.visibility?.[representation])}
function visibleRoots(){return rootsForVisibility(actualVisibleRules())}
function changeVisible(text:string,names:string[]){return activeView()?editArgument(text,representation,0,JSON.stringify([...new Set(names)])):editDisplay(text,names)}
function toggleVisibility(p:Pick,show:boolean){
 const picks=selectedPicks().some(q=>samePick(p,q))?selectedPicks():[p];
 return toggleVisibilityMany(picks,show)
}
async function toggleVisibilityMany(picks:Pick[],show:boolean){
 if(activity||busy||!ready||current(representation)?.kind==='page')return;
 const all={...model.visibility},old=all[representation]??{},names=[...shownNames()];let next:VisibilityOverride={show:[...(old.show??[])],hide:[...(old.hide??[])]},directChanged=false;
 for(const p of picks.filter(p=>refForPick(p)&&hasGeometry(memberFor(p)??current(p.name)!))){
  const ref=refForPick(p)!,child=(n:string)=>{const r=references.resolve(n);return !!r&&pickContains(p,r.pick)};
  next={show:next.show!.filter(n=>!child(n)),hide:next.hide!.filter(n=>!child(n))};
  const direct=!p.member&&(!representation||descriptor(representation)?.name==='view');
  if(direct){for(let i=names.length-1;i>=0;i--)if(child(names[i]))names.splice(i,1);if(show)names.push(p.name);directChanged=true}
  else (show?next.show!:next.hide!).push(ref);
 }
 let text=source();if(directChanged)text=changeVisible(text,names);
 if(next.show?.length||next.hide?.length)all[representation]=next;else delete all[representation];
 if(JSON.stringify(all)!==JSON.stringify(model.visibility??{}))text=editVisibility(text,all);
 const affected=picks.filter(p=>refForPick(p)&&hasGeometry(memberFor(p)??current(p.name)!));
 const remaining=selectedPicks();
 const after=()=>{for(const p of affected){const ref=refForPick(p)!;for(const r of [...revealed])if(picksOverlap(p,pickForRef(r)))revealed.delete(r);}selection=remaining[0]??{name:''};multi=remaining.slice(1);movePoint=false;};
 if(text===source()){after();render();return}
 if(!await commit(text,remaining[0]??{name:''},()=>{after();return true}))render();
}
function openRepresentation(name:string){if(activity||busy){status('Cancel the active command or pick before switching views',true);render();return}clearFocus();placementSelection=undefined;representation=name;revealed.clear();movePoint=false;if(name&&current(name)){selection={name};multi=[]}render();const view=activeView();if(view)viewport.setCamera(view.camera)}
function descriptor(name:string){const def=definitions(source()).get(name);return model.commands.find(c=>c.name===def?.command)}
const samePick=(a:Pick,b:Pick)=>a.name===b.name&&a.member===b.member;
function selectedPicks(){return selection.name?[selection,...multi]:[]}
function draftAddresses(){return draft?draft.args.flatMap((a,i)=>draft!.descriptor.ports[i].kind==='reference'?(a?[a]:[]):draft!.descriptor.ports[i].kind==='objects'?listReferences(a):[]):[]}
function visualPicks(){return draft?.change?[draft.change.pick]:draft?draftAddresses().flatMap(ref=>{const p=references.resolve(ref)?.pick;return p?[p]:[]}):selectedPicks()}
function clearSelection(){if(busy||activity)return;clearFocus();rangeAnchor='';selection={name:''};multi=[];movePoint=false;revealed.clear();render()}
function visibleRole(p:Pick):ContextRole|undefined{
 if(!trail.length||activity)return;
 return samePick(p,selection)?'target':isPreviewed(p)?dependencyPlan(selection).roles.get(p.name)==='handles'?'handles':'derived':dependencyPlan(selection).roles.get(p.name)==='downstream'?'downstream':'context'
}
function referenceRole(ref:string){const r=references.resolve(ref);return r?visibleRole(r.pick):undefined}
function recordDrawn(draw:Mark[]){drawnByName=new Map();drawnSources=new Set();drawnSelected=[];const seen=new Set<string>(),selected=new Set<string>();for(const m of draw){drawnSources.add(m.sourcePrimitive??m.primitive);const key=pickKey(m.pick);if(m.selected&&!selected.has(key)){selected.add(key);drawnSelected.push(m.pick)}for(const p of markOccurrences(m)){const k=pickKey(p);if(seen.has(k))continue;seen.add(k);const items=drawnByName.get(p.name)??[];items.push(p);drawnByName.set(p.name,items)}}}
function isAddressDrawn(p:Pick){return expandedPick(p).some(q=>drawnByName.get(q.name)?.some(t=>picksOverlap(q,t)))}
function* geometrySources(p:Pick,e:Evaluation=model):Generator<Primitive>{for(const q of expandedPick(p)){const root=e.values[q.name],value=q.member&&root?memberAt(root,keyPath(q.member)):root;if(!value)continue;yield* value.geometry??[];for(const {member} of memberEntries(value))yield* member.geometry}}
function isDrawn(p:Pick){return isAddressDrawn(p)||[...geometrySources(p)].some(g=>drawnSources.has(g))}
function isPreviewed(p:Pick){return [...revealed].some(ref=>{const q=references.resolve(ref)?.pick;return q&&contextOccurrences(model,q).some(r=>picksOverlap(p,r))})}
function selectionMarks(draw:Mark[],e:Evaluation){const byGeometry=new Map<Primitive,Pick>(),entries=visualPicks().map(p=>({p,paths:expandedPick(p)}));for(const {p} of entries)for(const g of geometrySources(p,e))if(!byGeometry.has(g))byGeometry.set(g,p);return draw.map(m=>{const picked=entries.find(x=>x.paths.some(q=>pickContains(q,m.pick)))?.p??byGeometry.get(m.sourcePrimitive??m.primitive);return picked?{...m,selected:true,selectedAddress:picked}:m})}
function savedVisible(p:Pick){const rules=actualVisibleRules();return visibleAt(rules,p)||rules.some(r=>r.shown&&pickContains(p,r.pick)&&visibleAt(rules,r.pick))}
function previewHidden(p:Pick){if(draft||pickTarget||!hasGeometry(memberFor(p)??current(p.name)!))return false;const ref=refForPick(p);if(!ref)return false;
 if(isAddressDrawn(p)&&savedVisible(p))return false;
 if(revealed.has(ref))return false;revealed.add(ref);return true}
function frameSelection(){let changed=false;for(const p of selectedPicks())changed=previewHidden(p)||changed;if(changed)render();viewport.frameAll(drawnSelected.length?drawnSelected:expandedPicks())}
function choose(p:Pick,additive=false,explicit=false){if(busy||!p.name||activity&&!pickTarget)return;if(pickTarget){const port=pickTarget.port;
 if(port.kind==='memberKeys'){
  const target=pickTarget,owner=target.edit?definitions(source()).get(target.edit)?.args[0]?.ref:draft?.args[0];
  if(!p.member||p.name!==owner){status('Pick a member of '+owner,true);return}
  const old=target.edit?definitions(source()).get(target.edit)?.args[target.index]?.literal:JSON.parse(draft?.args[target.index]??'[]');
  const paths=Array.isArray(old)?[...old]:[];const path=keyPath(p.member);if(!paths.some(q=>pathKey(q)===pathKey(path)))paths.push(path);
  pickTarget=undefined;if(target.edit){void commitReference(editArgument(source(),target.edit,target.index,JSON.stringify(paths)),target.edit)}
  else if(draft){updateDraftArg(draft,target.index,JSON.stringify(paths))}return
 }
 const address=refForPick(p);if(address&&compatible(address,port)){onPickReference(address);return}status('Choose a compatible '+port.label,true);return}

 if(additive){rangeAnchor=p.name;const list=selectedPicks(),at=list.findIndex(x=>samePick(x,p));if(at>=0)list.splice(at,1);else list.push(p);selection=list[0]??{name:''};multi=list.slice(1);revealed=new Set([...revealed].filter(ref=>{const q=references.resolve(ref)?.pick;return q&&selectedPicks().some(p=>picksOverlap(p,q))}))}
 else{selection=p;multi=[];rangeAnchor=p.name;revealed.clear();showPath(p);}
 if(explicit&&selectedPicks().some(q=>samePick(q,p)))previewHidden(p);
 activeHandle=0;movePoint=false;render();$('#entry-list').querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'})}

function compatible(name:string,port:Port){return acceptsPort(current(name),port)&&(!draft?.edit||rootForRef(name)!==draft.name);}
function namedWorkplane(){return pointPlane.startsWith('ref:')?pointPlane.slice(4):undefined}
function pointFrame():Frame|undefined{
 const name=namedWorkplane();if(!name)return worldWorkplane(pointPlane);
 const ref=references.resolve(name),value=ref?.value as Plane|undefined;
 return ref&&value?.kind==='plane'?value.frame:undefined
}
function supportsCommand(name:string){return model.commands.some(c=>c.name===name)}
function pointConfig(draw:Mark[]=[]):PointPlacement|undefined{
 if(!draft||!pickTarget?.port.accept?.includes('point'))return;const frame=pointFrame();if(!frame)return;
 const visible=new Map<string,Pick>();for(const m of draw)for(const p of markOccurrences(m))visible.set(pickKey(p),p);
 const preferred=visualPicks(),snaps:PointSnap[]=[],savedRules=actualVisibleRules();
 for(const p of [...visible.values()].sort((a,b)=>(references.order.get(pickKey(a))??Infinity)-(references.order.get(pickKey(b))??Infinity))){
  const ref=references.pick(p);if(!ref)continue;const selected=preferred.some(q=>pickContains(q,p)),visible=visibleAt(savedRules,p);
  if(ref.value.kind==='point'){const value=ref.value as Point;if(value.p)snaps.push({point:value.p,reference:ref.expression,kind:'point',preferred:selected,visible})}
  else if(ref.value.kind==='curve'&&supportsCommand('pointOnCurve')){
   const value=ref.value as Curve;if(!value.definition)continue;
   for(const snap of snapParameters(value.definition))snaps.push({point:value.definition.type==='nurbs-curve'?value.definition.points[snap.parameter===0?0:value.definition.points.length-1]:sample(value,snap.parameter),reference:ref.expression,kind:snap.kind,parameter:snap.parameter,preferred:selected,visible})
  }
 }
 for(const [name,p] of Object.entries(usedPending(draft)))snaps.push({point:p.point,reference:name,kind:'point'});
 return {frame,workplane:pointPlane,snaps,objectSnap:pointObjectSnap,gridStep:pointGridSnap?pointGridStep:0,axis:pointAxis,anchor:placementAnchor?localCoordinates(frame,placementAnchor):[0,0,0]}
}
const localNumber=(n:number)=>Number(n.toFixed(8));
function acceptPointPlacement(hit:PlacementHit){
 if(!draft||!pickTarget?.port.accept?.includes('point')||!pointFrame())return;
 pointLastReason=hit.reason;placementAnchor=hit.point;
 if(hit.snap?.kind==='point'){onPickReference(hit.snap.reference);pointLastReason=hit.reason;render();return}
 const name=uniqueName(source()+Object.keys(draft.pending).join(' '),'point'),plane=namedWorkplane();
 const expression=hit.snap&&hit.snap.parameter!==undefined?'pointOnCurve('+hit.snap.reference+', '+String(hit.snap.parameter)+')':plane&&pointAssociate&&supportsCommand('pointOnPlane')?'pointOnPlane('+plane+', '+hit.local.map(localNumber).join(', ')+')':undefined;
 if(expression&&!hit.snap)pointLastReason='Associative local workplane point: '+plane;
 draft.pending[name]={point:hit.point,expression};onPickReference(name);
}
function placeNumeric(distance=false){
 const config=pointConfig();if(!config){status('Workplane unavailable in active scope',true);return}
 const local:V=distance?[config.anchor[0]+(config.axis==='U'?pointDistance:0),config.anchor[1]+(config.axis==='V'?pointDistance:0),0]:[pointU,pointV,0];
 const constrained=constrainLocal(local,config.anchor,config.axis,0);
 acceptPointPlacement({point:worldCoordinates(config.frame,constrained),local:constrained,reason:'Fixed numeric local point'})
}
function placementControls(){
 if(!draft||!pickTarget?.port.accept?.includes('point'))return null;
 const f=pointFrame(),planes=referenceCandidates(references,['plane']),named=namedWorkplane();
 const number=(value:string,set:(v:number)=>void)=>{const n=Number(value);if(Number.isFinite(n)){set(n);render()}else status('Enter finite local metres',true)};
 return <div className="grid gap-2 rounded-md border p-2"><Label>Point placement</Label>
 <NativeSelect aria-label="Workplane" value={pointPlane} onChange={e=>{pointPlane=e.target.value;render()}}><NativeSelectOption value="XY">World XY</NativeSelectOption><NativeSelectOption value="XZ">World XZ</NativeSelectOption><NativeSelectOption value="YZ">World YZ</NativeSelectOption>{planes.map(r=><NativeSelectOption key={r.expression} value={'ref:'+r.expression}>{r.expression}</NativeSelectOption>)}{named&&!planes.some(r=>r.expression===named)&&<NativeSelectOption value={pointPlane}>{named} (unavailable in scope)</NativeSelectOption>}</NativeSelect>
 <p className="text-xs text-muted-foreground">{f?'Origin: '+f.origin.map(n=>Number(n.toFixed(4))).join(', ')+' m · local U/V':'Choose a workplane within scope'}</p>{f&&placementAnchor&&Math.abs(localCoordinates(f,placementAnchor)[2])>1e-7&&<p className="text-xs text-muted-foreground">Last point off plane; axis base uses its local U/V projection. Exact point unchanged.</p>}
 <Choice name="Object snaps" checked={pointObjectSnap} onChange={v=>{pointObjectSnap=v;render()}}>Object snaps (point/end/mid)</Choice>
 <Choice name="Grid snap" checked={pointGridSnap} onChange={v=>{pointGridSnap=v;render()}}>Grid snap</Choice>
 {pointGridSnap&&<Field aria-label="Grid step (m)" type="number" min=".000001" step="any" value={String(pointGridStep)} commit={s=>number(s,n=>{if(n>0)pointGridStep=n})}/>}
 <NativeSelect aria-label="Axis constraint" value={pointAxis} onChange={e=>{pointAxis=e.target.value as AxisLock;render()}}><NativeSelectOption value="none">Free on workplane</NativeSelectOption><NativeSelectOption value="U">Lock local U axis</NativeSelectOption><NativeSelectOption value="V">Lock local V axis</NativeSelectOption></NativeSelect>
 {named&&supportsCommand('pointOnPlane')&&<Choice name="Associate workplane point" checked={pointAssociate} onChange={v=>{pointAssociate=v;render()}}>Associate to named plane</Choice>}
 <div className="grid grid-cols-2 gap-1"><Label>Local U (m)<Field aria-label="Placement U (m)" type="number" step="any" disabled={pointAxis==='V'} value={String(pointU)} commit={s=>number(s,n=>pointU=n)}/></Label><Label>Local V (m)<Field aria-label="Placement V (m)" type="number" step="any" disabled={pointAxis==='U'} value={String(pointV)} commit={s=>number(s,n=>pointV=n)}/></Label></div>
 <Action disabled={!f} onClick={()=>placeNumeric()}>Place local point</Action>
 {pointAxis!=='none'&&<><Label>Signed distance from last point (m)<Field aria-label="Placement distance (m)" type="number" step="any" value={String(pointDistance)} commit={s=>number(s,n=>pointDistance=n)}/></Label><Action disabled={!f} onClick={()=>placeNumeric(true)}>Place distance</Action></>}
 {pointLastReason&&<p className="text-xs text-muted-foreground" id="last-placement">{pointLastReason}</p>}</div>
}
function selectedLabels(draw:ReturnType<typeof viewMarks>,picks:Pick[]){const done=new Set<string>();return draw.map(m=>{const pick=m.selectedAddress??picks.find(p=>pickContains(p,m.pick));const label=m.focusRole==='derived'||m.focusRole==='handles'?m.label:undefined;if(!pick)return {...m,label};const id=pickKey(pick);if(done.has(id))return {...m,label};done.add(id);const exact=refForPick(pick)??pick.name;return {...m,label:pick.member&&exact.startsWith('memberAt(')?pick.name+' · '+keyPath(pick.member).join(' / '):exact}})}

function replacedPicks(d:Draft):Pick[]{
 const i=d.descriptor.replaceDisplayArgument;if(i===undefined)return [];
 const refs=d.descriptor.ports[i].kind==='objects'?listReferences(d.args[i]):[d.args[i]];
 return refs.flatMap(r=>{const p=references.resolve(r)?.pick;return p?[p]:[]})
}
function marks(evaluation:Evaluation,visible:string[],temporary=false){return viewMarks(evaluation,{objects:visible,camera:'axon',colors:{},name:representation,temporary})}
function memberFor(p:Pick){const v=current(p.name);return v&&p.member?memberAt(v,keyPath(p.member)):undefined}
function expandedPick(p:Pick){return contextOccurrences(model,p)}
function expandedPicks(){return selectedPicks().flatMap(expandedPick)}
function sceneSettings(e:Evaluation){return viewSettings(e.values[representation],representation)??{objects:e.display,camera:'axon',colors:{},name:representation}}
function normalScene(e:Evaluation,extra:Iterable<string>=revealed){const settings=sceneSettings(e),base=viewMarks(e,settings),additional=[...extra];return additional.length?mergeMarks([...base,...viewMarks(e,{...settings,objects:additional,temporary:true})],dataReferences(e.values).order):base.slice()}

function scopedMarks(draw:Mark[],candidates?:Set<string>){
 const selected=visualPicks(),rules=candidates?actualVisibleRules():[];
 return draw.map(m=>{
  const projected=markOccurrences(m);
  // Explicitly selected hidden aliases remain pickable without changing saved visibility.
  const chosen=(m.provenance??[]).filter(p=>selected.some(q=>pickContains(q,p)));
  const occurrences=[...projected,...chosen].sort((a,b)=>candidates?Number(visibleAt(rules,b))-Number(visibleAt(rules,a)):0);
  const inputs=trail.length&&!candidates?occurrences.filter(p=>isPreviewed(p)&&p.name!==selection.name):[];
  const preferred=[...selected,...inputs,...selected.flatMap(q=>occurrences.filter(p=>pickContains(q,p)))];const pick=resolveOccurrence(occurrences,preferred,p=>!candidates||candidates.has(pickKey(p))||candidates.has(p.name)&&!!p.member);
  return {...m,pick:pick??m.pick,occurrences:projected,selectable:!!pick};
 })
}
type HandlePlan=Gizmo&{target:string;rewrite:(p:V,d:V)=>string};
let dragRevision=0,activeHandle=0,dragPreview:Evaluation|undefined,dragGeneration=0,dragPlan:HandlePlan|undefined;
const numeric=(n:number)=>String(Number(n.toFixed(4)));
function handles():HandlePlan[]{return handlePlans(selection,definitions(source()),multi.length>0).filter(h=>!trail.length||h.direct||!revealed.has(h.target))}
function handlePlans(pick:Pick,defs:ReturnType<typeof definitions>,multiple=false):HandlePlan[]{
 const name=pick.name,v=current(name),def=defs.get(name),cmd=model.commands.find(c=>c.name===def?.command);
 if(!v||!cmd||!def||pick.member||multiple)return [];
 const coord=(target:string,p:V)=>{let next=source();for(let i=0;i<3;i++)next=editArgument(next,target,i,numeric(p[i]));return next};
 const position=(target:string):V|undefined=>{const value=current(target);return value?.geometry?.[0]?.points.at(-1)};
 const validCoords=(target:string,kind:'point'|'vector')=>{const d=defs.get(target),desc=model.commands.find(c=>c.name===d?.command);return !!d&&desc?.handle===kind&&d.args.length>=3&&d.args.slice(0,3).every(a=>typeof a.literal==='number')};
 const plans:HandlePlan[]=[];
 if(cmd.handle&&validCoords(name,cmd.handle)&&position(name)){const pos=position(name)!;plans.push({target:name,label:cmd.handle==='point'?'Move point':'Rotate vector',direct:true,mode:cmd.handle==='point'?'point':'vector',position:cmd.handle==='point'?pos:[0,0,0],direction:cmd.handle==='vector'?unit(pos):undefined,rewrite:(p,d)=>coord(name,cmd.handle==='point'?p:mul(d,length(pos)))})}
 function addRules(owner:string,desc:Command,args:Argument[],value:Value,path:number[]=[],depth=0,modes?:HandleMode[]){
  if(depth>3)return;
  const shape=value.geometry?.find(p=>p.type==='line'),origin=shape?.points[0],end=shape?.points.at(-1),direction=origin&&end&&length(sub(end,origin))>1e-9?unit(sub(end,origin)):undefined;
  for(const rule of desc.handles??[]){if(modes&&!modes.includes(rule.mode))continue;const arg=args[rule.argument],target=arg?.ref;
   if(rule.mode==='point'&&target&&validCoords(target,'point')&&position(target))plans.push({target,label:rule.label,mode:'point',position:position(target)!,rewrite:p=>coord(target,p)});
   if(rule.mode==='vector'&&target&&validCoords(target,'vector')&&position(target)&&origin&&direction)plans.push({target,label:rule.label,mode:'vector',position:origin,direction,rewrite:(_,d)=>coord(target,mul(d,length(position(target)!)))});
   if(typeof arg?.literal==='number'){
    const scalar=(base:V,axis:V,factor=1,minimum=.0001)=>{const direction=unit(axis);plans.push({target:owner,label:rule.label,direct:owner===name,mode:'length',position:add(base,mul(direction,(arg.literal as number)/factor)),direction,measure:{origin:base,factor,minimum},rewrite:p=>editArgumentPath(source(),owner,[...path,rule.argument],numeric(Math.max(minimum,dot(sub(p,base),direction)*factor)))})};
    if(rule.mode==='length'&&origin&&end&&direction)scalar(origin,direction);
    if(rule.mode==='radius'&&value.kind==='curve'){const d=(value as Curve).definition;if(d?.type==='arc')scalar(d.origin,add(mul(d.x,Math.cos(d.start)),mul(d.y,Math.sin(d.start))))}
    if(value.kind==='plane'){
     const basis=(value as Plane).frame;
     if(rule.mode==='planeWidth'||rule.mode==='planeHeight')scalar(basis.origin,rule.mode==='planeWidth'?basis.x:basis.y,2);
     if(rule.mode==='frameOffsetX'||rule.mode==='frameOffsetY'){const axis=rule.mode==='frameOffsetX'?basis.x:basis.y;scalar(sub(basis.origin,mul(axis,arg.literal)),axis,1,-Infinity)}
    }
   }
  }
  if(desc.orderedHandles&&(!modes||modes.includes('point'))){const rule=desc.orderedHandles;for(const [i,target] of listReferences(args[rule.argument]?.text??'[]').entries())if(validCoords(target,'point')&&position(target))plans.push({target,label:rule.label+' '+(i+1),mode:'point',position:position(target)!,rewrite:p=>coord(target,p)})}
  if(desc.inputHandles){const rule=desc.inputHandles,input=args[rule.argument],evaluated=(value as unknown as Record<string,Value>)[rule.value];
   if(input?.call&&evaluated){const child=model.commands.find(c=>c.name===input.call!.command);if(child)addRules(owner,child,input.call.args,evaluated,[...path,rule.argument],depth+1,rule.modes??modes)}
   else if(input?.ref){const d=defs.get(input.ref),child=model.commands.find(c=>c.name===d?.command),referenced=current(input.ref);if(d&&child&&referenced&&input.ref!==owner)addRules(input.ref,child,d.args,referenced,[],depth+1,rule.modes??modes)}
  }
 }
 addRules(name,cmd,def.args,v);return plans.map(h=>{
  const uses=computeGraph(source(),model).filter(n=>n.inputs.some(i=>i.refs.some(r=>r.pick.name===h.target))).map(n=>n.name);
  return {...h,detail:h.label+' · '+h.target+(h.mode==='vector'?' · direction':' · m')+(uses.length?' · known uses: '+uses.join(', '):'')}
 })
}

function defaultCornerRadius(refs:string[],i:number){const points=refs.map(r=>(current(r) as Point|undefined)?.p),p=points[i],a=points[(i+refs.length-1)%refs.length],b=points[(i+1)%refs.length];return p&&a&&b?Math.max(.0001,Math.min(length(sub(p,a)),length(sub(p,b)))*.2):.1}
function cornerControls():CornerControl[]{
 if(!ready||busy||activity||multi.length||selection.member||!trail.length||!samePick(trail.at(-1)!.selected[0]??{name:''},selection))return [];
 const name=selection.name,def=definitions(source()).get(name),cmd=descriptor(name),cornerIndex=cmd?.ports.findIndex(p=>p.perReference==='corner')??-1;
 if(!def||cornerIndex<0||!def.args[cornerIndex]?.editable||!Array.isArray(def.args[cornerIndex].literal))return [];
 const refs=listReferences(def.args[0].text),closed=def.args[1]?.literal==='closed',values=def.args[cornerIndex].literal as (number|'smooth')[];
 if(!refs.some(r=>revealed.has(r)))return [];
 const points=refs.map(r=>current(r) as Point|undefined);
 return points.flatMap((p,i)=>{
  if(!p?.p||!closed&&(i===0||i===refs.length-1))return [];
  const prev=points[(i+refs.length-1)%refs.length]?.p,next=points[(i+1)%refs.length]?.p;
  if(!prev||!next)return [];
  const size=Math.min(length(sub(p.p,prev)),length(sub(p.p,next))),radiusDefault=defaultCornerRadius(refs,i),value=values[i]??0;
  const mode=value==='smooth'?'smooth':value>0?'radius':'sharp',radius=typeof value==='number'&&value>0?value:radiusDefault;
  const rewrite=(v:number|'smooth')=>editRelatedArgument(source(),name,[cornerIndex],JSON.stringify(refs.map((_,k)=>k===i?v:values[k]??0)));
  const action:CornerControl['action']=(phase,v)=>{
   if(phase==='tap'){void commit(rewrite(mode==='sharp'?'smooth':mode==='smooth'?radiusDefault:0),{name});return}
   if(phase==='start'){dragRevision=sourceRevision;dragGeneration++;dragPending=undefined;dragPlan={target:name,label:'Corner radius',detail:'Corner '+(i+1)+' radius',mode:'length',position:p.p,rewrite:()=>source()};return}
   if(phase==='cancel'){dragGeneration++;dragPending=undefined;dragPlan=undefined;dragPreview=undefined;render();return}
   if(!dragPlan||dragRevision!==sourceRevision)return;
   const text=rewrite(Number(v.toFixed(4)));
   if(phase==='preview'){dragPending={text,session:dragGeneration};void pumpDrag()}
   else{dragGeneration++;dragPending=undefined;dragPlan=undefined;dragPreview=undefined;void commit(text,{name})}
  };
  return [{index:i,position:p.p,mode,radius,detail:name+' · '+refs[i]+' · curve corner setting (m)',step:Math.max(.00001,size/200),action}]
 })
}

function dependencyPlan(target:Pick){
 const text=ready?source():lastRun['project.ts'] as string;
 const id=pickKey(target);if(focusCached?.model===model&&focusCached.source===text&&focusCached.name===id)return focusCached.plan;
 const defs=definitions(text);
 const classify=(name:string):'handles'|'derived'=>{
  const plans=handlePlans({name},defs);
  // Only actual direct viewport handles. Inspector-only inputs and derived curves driven by point references stay green.
  return plans.some(h=>h.direct)?'handles':'derived'
 };
 const plan=upstreamFocus(text,model,target,classify);focusCached={model,source:text,name:id,plan};return plan;
}
function clearFocus(){trail.length=0;focusCached=undefined}
function showInputs(){
 if(!selection.name||activity||busy)return;
 const node=computeGraph(source(),model).find(n=>n.name===selection.name);
 const inputs=node?.inputs.flatMap(i=>i.refs)??[];
 if(!inputs.length){status(node?.partial?'No traceable inputs. Open the expression in Script.':'No referenced inputs');return}
 if(!samePick(trail.at(-1)?.selected[0]??{name:''},selection))trail.push(captureSession());
 revealed=new Set(inputs.map(r=>r.expression));
 movePoint=false;activeHandle=0;previewHidden(selection);render()
}
function explorationMarks(draw:Mark[]):Mark[]{
 if(!trail.length||activity)return draw;
 return draw.map(m=>({...m,focusRole:visibleRole(m.pick)}))
}
function reportFocusMarks(draw:ReturnType<typeof viewMarks>){$('#viewport').dataset.focusMarks=JSON.stringify(draw.reduce<Record<string,number>>((a,m)=>{const key=m.focusRole??'normal';a[key]=(a[key]??0)+1;return a},{}))}
let dragWorker:Worker|undefined,dragInFlight=false,dragPending:{text:string;session:number}|undefined;
function dragEvaluate(next:Files):Promise<Evaluation>{
 const finishWorker=noteWorker();
 return new Promise((resolve,reject)=>{
  const w=dragWorker??=new Worker(new URL('./portable-worker.ts',import.meta.url),{type:'module'});
  const timeout=window.setTimeout(()=>{finishWorker();w.terminate();if(dragWorker===w)dragWorker=undefined;reject(Error('Preview timed out'))},12000);
  w.onmessage=e=>{finishWorker();clearTimeout(timeout);if(e.data.error){if(e.data.restartRequired){w.terminate();if(dragWorker===w)dragWorker=undefined}reject(Error(e.data.error))}else resolve(e.data.result)};
  w.onerror=e=>{finishWorker();clearTimeout(timeout);w.terminate();if(dragWorker===w)dragWorker=undefined;reject(Error(e.message))};
  w.postMessage({preview:true,files:Object.fromEntries(Object.entries(next).filter(([name])=>!name.endsWith('.ttf')))});
 });
}
function paintDrag(result:Evaluation){
 const selected=expandedPicks(),target=dragPlan?.target;
 const affected=target?dependencyPlan({name:target}):undefined;
 const draw:Mark[]=normalScene(result).map(m=>({...m,focusRole:m.pick.name===target?'handles':affected?.roles.get(m.pick.name)==='downstream'?'downstream':'context'}));reportFocusMarks(draw);
 viewport.drawPrimitives(selectedLabels(selectionMarks(scopedMarks(draw),result),selected),selected[0],undefined,[],undefined,selected.slice(1),result);$('#viewport').dataset.projectionMetrics=JSON.stringify(projectionMetrics);
}
async function pumpDrag(){
 if(dragInFlight||!dragPending)return;
 const next=dragPending;dragPending=undefined;dragInFlight=true;
 try{const r=await dragEvaluate({...files,'project.ts':next.text});
  if(next.session===dragGeneration&&dragPlan&&dragRevision===sourceRevision&&!dragPending){dragPreview=r;paintDrag(r);status('Live preview · '+dragPlan.detail+' · release to commit')}
 }catch(e){if(next.session===dragGeneration&&dragPlan&&dragRevision===sourceRevision&&!dragPending)status('Invalid preview: '+String(e)+'; last valid geometry retained',true)}finally{dragInFlight=false;if(dragPending)window.setTimeout(()=>void pumpDrag(),16)}
}
const viewport=makeViewport($('#viewport'),(p,additive,exact)=>{if(!pickTarget)$<HTMLInputElement>('#explorer-filter').value='';choose(p,additive)},i=>{activeHandle=i;movePoint=true;render()},(phase,p,d)=>{
 if(phase==='start'){dragRevision=sourceRevision;dragGeneration++;dragPlan=handles()[activeHandle];dragPending=undefined;viewport.setCornerControls([]);return}
 if(phase==='cancel'){dragGeneration++;dragPending=undefined;dragPlan=undefined;dragPreview=undefined;render();return}
 if(!dragPlan||!ready||dragRevision!==sourceRevision){dragGeneration++;dragPlan=undefined;dragPreview=undefined;render();return}
 try{const next=dragPlan.rewrite(p,d);
  if(phase==='preview'){dragPending={text:next,session:dragGeneration};void pumpDrag()}
  else{dragGeneration++;dragPending=undefined;dragPlan=undefined;dragPreview=undefined;void commit(next,selection).then(()=>render())}
 }catch(e){status(String(e),true)}
},hit=>acceptPointPlacement(hit),()=>{if(!draft&&!pickTarget)clearSelection()},()=>showInputs(),(p,exact)=>{const chosen=p;const value=memberFor(chosen)??current(chosen.name);return (refForPick(chosen)??chosen.name)+(value?' · '+value.kind:'')});
function onPickReference(name:string){
 const target=pickTarget!;if(draft&&target.port.accept?.includes('point')){const pending=draft.pending[name],value=current(name) as Point|undefined;if(pending)placementAnchor=pending.point;else if(value?.kind==='point'){placementAnchor=value.p;pointLastReason='Exact point reference: '+name}}
 if(target.port.kind==='objects'){
  const text=target.edit?argumentAt(definitions(source()).get(target.edit),target.path??[target.index])?.text:draft?.args[target.index];
  const refs=appendList(listReferences(text??'[]'),name,!!target.port.repeat);
  name=referenceList(refs);
 }
 preview=undefined;draftError=undefined;
 if(target.edit){pickTarget=undefined;try{if(target.port.kind==='reference'&&(target.path?.length??1)===1){cancelActivity();replaceInput(target.edit,target.index,name);render();return}void commitReference(editRelatedArgument(source(),target.edit,target.path??[target.index],name),target.edit)}catch(e){status(String(e),true)}}
 else if(draft){updateDraftArg(draft,target.index,name)}
}
function donePicking(){if(!draft||pickTarget?.port.kind!=='objects')return;if(!portReady(pickTarget.port,draft.args[pickTarget.index])){status('Pick at least '+(pickTarget.port.minItems??1)+' '+pickTarget.port.label.toLowerCase(),true);return}pickTarget=undefined;nextPick();render();queuePreview()}
function undoLastListPick(){if(!draft||pickTarget?.port.kind!=='objects')return;const i=pickTarget.index;updateDraftArg(draft,i,referenceList(listReferences(draft.args[i]).slice(0,-1)))}
function alignSettings(before:string,after:string,rules:string,kind:'corner'|'edge'):string{
 let values:unknown[]=[];try{values=JSON.parse(rules)}catch{}
 if(!Array.isArray(values))return rules;
 const old=listReferences(before),used=new Set<number>();return JSON.stringify(listReferences(after).map(ref=>{const index=old.findIndex((x,i)=>x===ref&&!used.has(i));if(index>=0){used.add(index);return values[index]??(kind==='corner'?0:{})}return kind==='corner'?0:{}}))
}
function editRelatedArgument(text:string,name:string,path:number[],value:string){
 const def=definitions(text).get(name),cmd=descriptor(name);
 if(path.length!==1||path[0]!==0||!def||!cmd)return editArgumentPath(text,name,path,value);
 let next=editArgumentPath(text,name,path,value);
 for(const [i,port] of cmd.ports.entries())if(port.perReference&&def.args[i]?.editable)next=editArgument(next,name,i,alignSettings(def.args[0].text,value,def.args[i].text,port.perReference));
 return next
}
function updateDraftArg(d:Draft,i:number,value:string){if(busy)return;if(i===0)for(const [j,p] of d.descriptor.ports.entries())if(p.perReference)d.args[j]=alignSettings(d.args[0],value,d.args[j],p.perReference);d.args[i]=value;preview=undefined;draftError=undefined;if(pickTarget?.port.kind!=='objects'||i!==pickTarget.index)nextPick();render();queuePreview()}
async function commitReference(text:string,name:string){
 const transaction=activity;
 if(text===source()){cancelActivity();render();return}
 const ok=await commit(text,{name},()=>{if(activity!==transaction)return false;cancelActivity();return true});
 if(!ok&&activity===transaction){cancelActivity();render()}
}
function nextPick(){if(!draft)return;const i=draft.descriptor.ports.findIndex((p,i)=>(p.kind==='reference'||p.kind==='objects')&&!portReady(p,draft!.args[i]));if(i>=0)captureReference({port:draft.descriptor.ports[i],index:i});else{pickTarget=undefined;referenceBefore=undefined;referenceArgBefore=undefined;referencePendingBefore=undefined}}
let previewTimer=0,previewGeneration=0,draftError:string|undefined;
function invalidatePreviews(){graphOutput=undefined;draftError=undefined;cancelActivity();clearTimeout(previewTimer);previewGeneration++;draft=undefined;pickTarget=undefined;preview=undefined;dragGeneration++;dragPending=undefined;dragPlan=undefined;dragPreview=undefined}
type SourceRevision={revision:number;files:Files};
function captureSource():SourceRevision{return {revision:sourceRevision,files:{...files}}}
function requireCurrent(snapshot:SourceRevision){if(snapshot.revision!==sourceRevision)throw Error('Source changed during operation - newer text retained. Run or retry.')}
function acceptEvaluation(snapshot:SourceRevision,result:Evaluation,frame=false,record=false){
 requireCurrent(snapshot);
 if(record&&!sameFiles(lastRun,snapshot.files)){undoStack.push({source:{...lastRun}});redoStack=[]}
 lastRun={...snapshot.files};showResult(result,frame)
}
function queuePreview(){clearTimeout(previewTimer);const generation=++previewGeneration;if(draft&&draftReady(draft.descriptor.ports,draft.args))previewTimer=window.setTimeout(()=>void previewDraft(generation),100)}
let lastCommand:{name:string;scalars:Record<number,string>}|undefined;
function repeatCommand(){const c=model.commands.find(c=>c.name===lastCommand?.name);if(c&&!activity&&ready&&!busy)start(c,lastCommand?.scalars)}
function startPatchEdit(name:string,value?:string){
 if(!ready||busy||activity)return;
 const def=definitions(source()).get(name),cmd=descriptor(name);
 if(cmd?.name!=='discoverPatches'||!def||!def.args[0]?.editable)return;
 activity=beginActivity('draft',captureInteraction());movePoint=false;activeHandle=0;preview=undefined;draftError=undefined;
 draft={edit:true,descriptor:cmd,name,args:cmd.ports.map((p,i)=>def.args[i]?.text??JSON.stringify(p.default??'')),pending:{}};
 if(value!==undefined)draft.args[0]=value;
 else captureReference({port:cmd.ports[0],index:0});
 render();queuePreview();
}
function planCommand(c:Command){
 const picks=selectedPicks(),refs=picks.flatMap(q=>refForPick(q)??[]);
 const plan=assignmentPlan(c.ports,refs,compatible);
 const keys=c.ports.findIndex(p=>p.kind==='memberKeys');
 if(keys>=0&&selection.name&&compatible(selection.name,c.ports[0])){
  const own=picks.filter(q=>q.name===selection.name);
  plan.ambiguous=[];plan.missing=[];plan.args[0]=selection.name;plan.args[keys]=JSON.stringify(own.flatMap(q=>q.member?[keyPath(q.member)]:[]));
  plan.unused=refs.filter(r=>rootForRef(r)!==selection.name);plan.used=own.length;plan.rank=plan.unused.length?1:3;
 }
 return plan
}
function start(c:Command,repeatDefaults?:Record<number,string>){if(!ready||busy||activity)return;if(matchMedia('(max-width:720px)').matches)workspacePanels.commands.current?.collapse();workspacePanels.inspector.current?.expand();const plan=planCommand(c);activity=beginActivity('draft',captureInteraction());placementAnchor=undefined;pointLastReason='';graphOutput=undefined;movePoint=false;draft={descriptor:c,name:uniqueName(source(),c.name),args:plan.args,ambiguous:plan.ambiguous,pending:{}};
 if(repeatDefaults)for(const [i,port] of c.ports.entries())if((port.kind==='number'||port.kind==='string')&&repeatDefaults[i]!==undefined)draft.args[i]=repeatDefaults[i];
 const previousPoint=draftAddresses().map(name=>current(name) as Point|undefined).filter(p=>p?.kind==='point').at(-1);if(previousPoint)placementAnchor=previousPoint.p;
 preview=undefined;draftError=undefined;nextPick();render();queuePreview()
}
function cancel(){draftError=undefined;clearTimeout(previewTimer);previewGeneration++;draft=undefined;pickTarget=undefined;preview=undefined;cancelActivity();render()}
function rawInput(port:Port,text:string):string{
 if(port.kind==='number'){if(text.trim()===''||!Number.isFinite(Number(text)))throw Error('Enter a finite number');return String(Number(text))}
 if(port.kind==='string')return JSON.stringify(text);
 if(['json','references','placements','guides'].includes(port.kind))return JSON.stringify(JSON.parse(text));
 return text;
}
function inputControl(port:Port,value:string,update:(text:string)=>void,opts:{editable:boolean;pick:()=>void;follow?:()=>void;followRef?:(ref:string)=>void;pending?:string[];mixed?:boolean;batch?:boolean;memberRoot?:string;related?:string[];cornerClosed?:boolean}){
 const disabled=!opts.editable, label=port.label;
 let body:ReactNode;
 if(port.kind==='reference'){
  const names=[...new Set([...menuRefs(port).map(r=>r.expression),...(opts.pending??[])])];
  body=<><NativeSelect className="w-full" aria-label={label} data-focus-role={referenceRole(value)} value={opts.mixed?'':value} disabled={disabled} onChange={e=>{if(e.target.value)update(e.target.value)}}><NativeSelectOption value="">Choose.</NativeSelectOption>{names.map(n=><NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}{value&&!names.includes(value)&&<NativeSelectOption value={value}>{value} (expression)</NativeSelectOption>}</NativeSelect><div className="flex flex-wrap gap-1.5">{!opts.batch&&<Action disabled={disabled} onClick={opts.pick}>Pick {label}</Action>}{opts.follow&&<Action data-focus-role={referenceRole(value)} onClick={opts.follow}>Follow {label}</Action>}</div></>;
 }else if(port.kind==='memberKeys'){
  let paths:string[][]=[];try{paths=JSON.parse(value)||[]}catch{}if(!Array.isArray(paths))paths=[];
  const owner=opts.memberRoot?current(opts.memberRoot):undefined;
  body=<>{paths.map((path,i)=><div key={JSON.stringify(path)} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-xs"><span className={owner&&!memberAt(owner,path)?'text-destructive break-all':'break-all'}>{path.join(' / ')}</span><Action disabled={disabled} onClick={()=>update(JSON.stringify(paths.filter((_,j)=>i!==j)))}>Remove</Action></div>)}<Action disabled={disabled||!owner} onClick={opts.pick}>Pick member</Action>{!paths.length&&<small className="text-sm text-muted-foreground">Pick generated members in the viewport.</small>}</>;
 }else if(port.kind==='objects'&&port.ordered){
  const refs=listReferences(value),eligible=menuRefs(port).map(r=>r.expression),emit=(items:string[])=>update(referenceList(items));
  body=<><p className="text-xs text-muted-foreground">{refs.length} {port.orderMatters===false?'selected':'ordered'} {port.accept?.join('/')??'references'} {port.repeat?'(repeats allowed)':''}</p>{refs.map((ref,i)=><div key={i} className={'grid items-center gap-1 text-xs '+(port.orderMatters===false?'grid-cols-[auto_minmax(0,1fr)_auto]':'grid-cols-[auto_minmax(0,1fr)_auto_auto_auto]')}><span>{i+1}.</span><div className="min-w-0"><code data-focus-role={referenceRole(ref)} className="break-all">{ref}</code>{opts.followRef&&<Action aria-label={'Follow '+label+' '+ref} onClick={()=>opts.followRef?.(ref)}>Follow</Action>}</div>{port.orderMatters!==false&&<><Action aria-label={'Move '+label+' '+(i+1)+' up'} disabled={disabled||i===0} onClick={()=>emit(reorderList(refs,i,i-1))}>↑</Action><Action aria-label={'Move '+label+' '+(i+1)+' down'} disabled={disabled||i===refs.length-1} onClick={()=>emit(reorderList(refs,i,i+1))}>↓</Action></>}<Action aria-label={'Remove '+label+' '+(i+1)} disabled={disabled} onClick={()=>emit(refs.filter((_,j)=>j!==i))}>×</Action></div>)}<NativeSelect aria-label={'Add '+label} value="" disabled={disabled} onChange={e=>{if(e.target.value)emit(appendList(refs,e.target.value,!!port.repeat))}}><NativeSelectOption value="">Add reference…</NativeSelectOption>{eligible.filter(ref=>port.repeat||!refs.includes(ref)).map(ref=><NativeSelectOption key={ref} value={ref}>{ref}</NativeSelectOption>)}</NativeSelect><Action disabled={disabled} onClick={opts.pick}>Pick {label}</Action></>;
 }else if(port.kind==='objects'||port.kind==='references'){
  const objects=port.kind==='objects';let refs:string[]=[];let single=false;
  if(objects){const parsed=definitions('export const temp=f('+value+');').get('temp')?.args[0];refs=parsed?.refs??(parsed?.ref?[parsed.ref]:[]);single=!!parsed?.ref}
  else{try{refs=JSON.parse(value)}catch{}if(!Array.isArray(refs))refs=[]}
  const chosen=new Set(refs),names=objects?[...new Set([...chosen,...menuRefs(port).map(r=>r.expression)])]:Object.entries(model.values).filter(([,v])=>hasGeometry(v)).map(([n])=>n);
  body=<>{objects&&<Action disabled={disabled} onClick={opts.pick}>Pick {label}</Action>}{names.map(n=><Choice key={n} name={label+' '+n} checked={chosen.has(n)} disabled={disabled} onChange={checked=>{const next=new Set(chosen);if(checked)next.add(n);else next.delete(n);update(objects?(single&&next.size===1?[...next][0]:'['+[...next].join(', ')+']'):JSON.stringify([...next]))}}>{<span data-focus-role={referenceRole(n)}>{' '+n}</span>}</Choice>)}</>;
 }else if(port.kind==='guides'){
  let guides:{id:string;at:number}[]=[];try{guides=JSON.parse(value)}catch{}if(!Array.isArray(guides))guides=[];
  const emit=()=>update(JSON.stringify(guides));
  const swap=(i:number,j:number)=>{const a=guides[i],b=guides[j];guides[i]={...b,at:a.at};guides[j]={...a,at:b.at};emit()};
  body=<>{guides.map((g,i)=><div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto_auto] items-center gap-1" key={g.id}><Field value={g.id} aria-label={'Guide '+(i+1)+' ID'} disabled={disabled} commit={s=>{g.id=s;emit()}}/><Field value={String(g.at)} type="number" min="0" max="1" step=".01" aria-label={'Guide '+g.id+' position'} disabled={disabled} commit={s=>{g.at=Number(s);emit()}}/><Action title={'Move '+g.id+' earlier'} disabled={disabled||i===0} onClick={()=>swap(i,i-1)}>↑</Action><Action title={'Move '+g.id+' later'} disabled={disabled||i===guides.length-1} onClick={()=>swap(i,i+1)}>↓</Action><Action title={'Remove guide '+g.id} disabled={disabled||guides.length<=2} onClick={()=>{guides.splice(i,1);emit()}}>×</Action></div>)}<Action disabled={disabled||guides.length<2} onClick={()=>{let i=1;for(let j=2;j<guides.length;j++)if(guides[j].at-guides[j-1].at>guides[i].at-guides[i-1].at)i=j;const at=(guides[i].at+guides[i-1].at)/2;let n=1;while(guides.some(g=>g.id==='guide'+n))n++;guides.splice(i,0,{id:'guide'+n,at});emit()}}>Add guide</Action></>;
 }else if(port.kind==='placements'){
  let items:PageItem[]=[];try{items=JSON.parse(value)}catch{}if(!Array.isArray(items))items=[];
  const emit=()=>update(JSON.stringify(items));
  body=<>{items.map((item,i)=><div key={i} className={'placement-editor grid gap-2 rounded-lg border p-2'+(placementSelection===i?' placement-selected':'')}><strong>{item.type+' '+(item.ref??'')}</strong>{item.type==='text'?<Field aria-label={'Placement '+(i+1)+' text'} value={item.text??''} disabled={disabled} commit={s=>{item.text=s;emit()}}/>:<NativeSelect className="w-full" aria-label={'Placement '+(i+1)+' reference'} value={item.ref??''} disabled={disabled} onChange={e=>{item.ref=e.target.value;emit()}}>{Object.entries(model.values).filter(([,v])=>v.kind===item.type).map(([n])=><NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}</NativeSelect>}<div className="grid grid-cols-2 gap-2">{(['x','y','w','h'] as const).map(k=><Label key={k}>{k}<Field type="number" step=".01" aria-label={'Placement '+(i+1)+' '+k} value={String(item[k])} disabled={disabled} commit={s=>{item[k]=Number(s);emit()}}/></Label>)}</div><Action disabled={disabled} onClick={()=>{items.splice(i,1);emit()}}>Remove placement {i+1}</Action></div>)}<div className="flex flex-wrap gap-1.5">{(['view','table','text'] as const).map(kind=>{const ref=Object.entries(model.values).find(([,v])=>v.kind===kind)?.[0];return <Action key={kind} disabled={disabled||kind!=='text'&&!ref} onClick={()=>{items.push({type:kind,...(kind==='text'?{text:'Text'}:{ref}),x:.05,y:.05,w:.4,h:.3});emit()}}>Add {kind} placement</Action>})}</div></>;
 }else if(port.perReference==='edge'){
  let values:{direction?:string;mode?:string}[]=[];try{values=JSON.parse(value)}catch{}
  const refs=opts.related??[],emit=(i:number,next:{direction?:string;mode?:string})=>update(JSON.stringify(refs.map((_,j)=>j===i?{...values[j],...next}:values[j]??{})));
  body=<>{refs.map((ref,i)=><div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-1 items-center text-xs"><code className="col-span-2">{ref}</code><NativeSelect aria-label={'Edge direction '+(i+1)} disabled={disabled} value={values[i]?.direction??'auto'} onChange={e=>emit(i,{direction:e.target.value})}>{['auto','forward','reverse'].map(v=><NativeSelectOption key={v} value={v}>{v}</NativeSelectOption>)}</NativeSelect><NativeSelect aria-label={'Edge continuity '+(i+1)} disabled={disabled} value={values[i]?.mode??'crease'} onChange={e=>emit(i,{mode:e.target.value})}><NativeSelectOption value="crease">Crease (G0)</NativeSelectOption><NativeSelectOption value="smooth">Smooth (G1)</NativeSelectOption></NativeSelect></div>)}</>;
 }else if(port.perReference==='corner'){
  let values:(number|'smooth')[]=[];try{values=JSON.parse(value)}catch{}
  const refs=opts.related??[],emit=(i:number,next:number|'smooth')=>update(JSON.stringify(refs.map((_,j)=>j===i?next:values[j]??0)));
  body=<>{refs.map((ref,i)=>!opts.cornerClosed&&(i===0||i===refs.length-1)?<div key={i} className="flex justify-between text-xs"><code>{ref}</code><span className="text-muted-foreground">Endpoint</span></div>:<div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-1 items-center text-xs"><code>{ref}</code><NativeSelect aria-label={'Corner '+(i+1)} disabled={disabled} value={values[i]==='smooth'?'smooth':Number(values[i])>0?'radius':'sharp'} onChange={e=>emit(i,e.target.value==='smooth'?'smooth':e.target.value==='radius'?defaultCornerRadius(refs,i):0)}><NativeSelectOption value="sharp">Sharp / straight</NativeSelectOption><NativeSelectOption value="radius">Radius</NativeSelectOption><NativeSelectOption value="smooth">Smooth</NativeSelectOption></NativeSelect>{typeof values[i]==='number'&&Number(values[i])>0&&<><span>Radius (m)</span><Field aria-label={'Radius '+(i+1)} type="number" min="0" step="any" value={String(values[i]??0)} disabled={disabled} commit={v=>emit(i,Number(v))}/></>}</div>)}</>;
 }else if(port.options){
  let selected=value;try{selected=JSON.parse(value)}catch{}
  body=<NativeSelect className="w-full" aria-label={label} value={selected} disabled={disabled} onChange={e=>update(JSON.stringify(e.target.value))}>{port.options.map(o=><NativeSelectOption key={o} value={o}>{o}</NativeSelectOption>)}</NativeSelect>;
 }else{
  let shown=value;try{if(port.kind==='string')shown=JSON.parse(value)}catch{}
  body=<Field aria-label={label} type={port.kind==='number'&&Number.isFinite(Number(shown))?'number':'text'} step="any" value={opts.mixed?'':shown} placeholder={opts.mixed?'Mixed':undefined} disabled={disabled} commit={s=>{try{update(rawInput(port,s))}catch(e){status(String(e),true)}}}/>;
 }
 return <div className="grid min-w-0 gap-2"><Label>{port.label}</Label>{body}</div>;
}
function followInput(name:string){const pick=pickForRef(name);choose(pick,false,true)}
function batchInspector(){
 const picks=selectedPicks(),defs=definitions(source()),sources=picks.map(p=>({p,cmd:descriptor(p.name),def:defs.get(p.name),member:memberFor(p)}));const fields:ReactNode[]=[];
 if(sources.every(x=>x.member&&x.p.member&&keyPath(x.p.member).length===1&&x.cmd?.memberOverride)){
  const target=sources[0].cmd!.memberOverride!;
  if(sources.every(x=>x.cmd!.memberOverride!.property===target.property&&x.def?.args[x.cmd!.memberOverride!.argument]?.literal&&typeof x.def.args[x.cmd!.memberOverride!.argument].literal==='object')){
   const values=sources.map(x=>x.member!.properties[target.property]);
   fields.push(<div key="override"><Label>{target.label}</Label><Field type="number" step="any" aria-label={target.label} value={values.every(v=>v===values[0])?String(values[0]):''} placeholder="Mixed" disabled={!ready||busy} commit={s=>{try{if(!s.trim())return;let next=source();for(const x of sources)next=overrideMember(next,x.p.name,x.cmd!.memberOverride!.argument,x.member!.id,Number(s));void commit(next,selection)}catch(e){status(String(e),true)}}}/></div>);
  }
 }
 if(!fields.length&&!sources.some(x=>x.p.member||!x.cmd||!x.def)){
  for(const p of sources[0].cmd!.ports){
   if(!['number','string','reference'].includes(p.kind)||p.options)continue;
   const matched=sources.map(x=>{const j=x.cmd!.ports.findIndex(q=>q.label===p.label&&q.kind===p.kind&&!q.options&&JSON.stringify(q.accept??[])===JSON.stringify(p.accept??[]));return {name:x.p.name,index:j,arg:x.def!.args[j]}});
   if(matched.some(x=>!x.arg?.editable||(p.kind==='reference'?!x.arg.ref:x.arg.literal===undefined||typeof x.arg.literal!==p.kind)))continue;
   fields.push(<Fragment key={p.label}>{inputControl(p,matched[0].arg.text,text=>{try{let next=source();for(const x of matched)next=editArgument(next,x.name,x.index,text);void commit(next,selection)}catch(e){status(String(e),true)}},{editable:ready&&!busy,pick:()=>{},mixed:matched.some(x=>x.arg.text!==matched[0].arg.text),batch:true})}</Fragment>);
  }
 }
 return <><h2 className="text-base font-medium break-words text-[var(--focus)]">{picks.length} selected</h2><p className="text-sm text-muted-foreground">{picks.map(p=>p.name+(p.member?' / '+p.member:'')).join(', ')}</p><div className="grid min-w-0 gap-2"><div className="text-sm font-medium">Common editable inputs</div>{fields.length?fields:<p className="text-sm text-muted-foreground">No common supported inputs.</p>}</div></>
}
function insertMove(consumer:string,index:number,reference:string){
 const move=model.commands.find(c=>c.name==='move');
 if(!move||activity||busy||!ready)return;
 activity=beginActivity('draft',captureInteraction());
 draft={descriptor:move,name:uniqueName(source(),'move'),pending:{},args:[reference,''],insert:{consumer,index}};
 preview=undefined;draftError=undefined;nextPick();render()
}
function replaceInput(name:string,index:number,ref:string){
 const text=connectedSource(source(),model,name,index,ref);
 previewChange(text,name+' · '+descriptor(name)!.ports[index].label+' · '+definitions(source()).get(name)!.args[index].text+' → '+ref,{name})
}
function inspectorArgument(name:string,port:Port,arg:Argument,path:number[],disabled:boolean,isView=false,memberRoot?:string):ReactNode{
 if(isView&&port.kind==='references')return <p className="text-sm text-muted-foreground">Displayed objects: use Explorer visibility checkboxes.</p>;
 const nested=arg.call&&!arg.ref?model.commands.find(c=>c.name===arg.call!.command):undefined;
 if(nested&&arg.call&&path.length<=3)return <div className="grid min-w-0 gap-2 border-l pl-2"><Label>{port.label}: {nested.label}</Label>{nested.ports.map((p,i)=>arg.call!.args[i]&&<Fragment key={i}>{inspectorArgument(name,p,arg.call!.args[i],[...path,i],disabled)}</Fragment>)}</div>;
 const supported=writableInput(port,arg),editable=!disabled&&supported;
 return <>{inputControl(port,port.kind==='reference'?(arg.ref??arg.text):arg.text,s=>{try{if(path.length===1&&path[0]===0&&descriptor(name)?.name==='discoverPatches')startPatchEdit(name,s);else if(port.kind==='reference'&&path.length===1)replaceInput(name,path[0],s);else void commit(editRelatedArgument(source(),name,path,s),selection)}catch(e){status(String(e),true);render()}},{editable,related:port.perReference?listReferences(definitions(source()).get(name)?.args[0]?.text??'[]'):undefined,cornerClosed:definitions(source()).get(name)?.args[1]?.literal==='closed',memberRoot:port.kind==='memberKeys'?memberRoot:undefined,pick:()=>startReference({port,index:path[0],edit:name,path}),followRef:port.kind==='objects'?followInput:undefined,follow:arg.ref&&current(arg.ref)?()=>followInput(arg.ref!):undefined})}{path.length===1&&port.kind==='reference'&&arg.ref&&current(arg.ref)?.kind==='curve'&&supported&&supportsCommand('move')&&<Action disabled={disabled} onClick={()=>insertMove(name,path[0],arg.ref!)}>Insert Move · {port.label}</Action>}{!supported&&<><small className="text-sm text-muted-foreground">Computed or unsupported expression - read-only</small><Action onClick={()=>focusSource(name,path[0],true)}>Open {port.label} expression in Script</Action>{arg.ref&&current(arg.ref)&&port.kind!=='reference'&&<Action onClick={()=>followInput(arg.ref!)}>Follow {port.label}</Action>}</>}</>
}
function previewChange(text:string,label:string,pick:Pick){
 if(activity||busy||!ready||text===source())return;
 activity=beginActivity('draft',captureInteraction());
 draft={change:{text,label,pick},descriptor:{...descriptor(pick.name)!,ports:[]},name:pick.name,args:[],pending:{}};
 render();queuePreview()
}
function unusedPicks(){
 const assigned=new Set(draftAddresses());
 if(draft?.descriptor.ports.some(p=>p.kind==='memberKeys')){
  const index=draft.descriptor.ports.findIndex(p=>p.kind==='memberKeys');
  for(const path of JSON.parse(draft.args[index]||'[]'))assigned.add(refForPick({name:draft.args[0],member:pathKey(path)})??'');
 }
 return selectedPicks().flatMap(q=>refForPick(q)??[]).filter(r=>!assigned.has(r))
}
function inspectorContent(){
 if(draft?.change)return <div id="command-form" className="grid gap-2">
  <code className="break-all text-xs">{refForPick(draft.change.pick)}</code>
  <p>{draft.change.label}</p>
  {draftError&&<p role="alert">{draftError}</p>}
  <Action disabled={!preview||busy} onClick={()=>void applyDraft()}>Apply</Action><Action onClick={cancel}>Cancel</Action>
 </div>;
 if(draft){const d=draft,unused=unusedPicks(),missing=d.descriptor.ports.filter((p,i)=>(p.kind==="reference"||p.kind==="objects")&&!portReady(p,d.args[i]));return <div id="command-form" className="grid gap-3" key={d.descriptor.name}><h2 className="text-base font-medium break-words">{d.edit?'Edit '+d.descriptor.label:d.descriptor.label}</h2>{!!missing.length&&<p className="text-xs text-muted-foreground">Still needed · {missing.map(p=>p.label).join(", ")}</p>}{!!d.ambiguous?.length&&<p className="text-xs text-muted-foreground">Multiple matches for {d.ambiguous.join(", ")}. Check the suggested order.</p>}{!!unused.length&&<p className="break-all text-xs text-muted-foreground">Unused selection · {unused.join(", ")}</p>}{d.insert&&<p className="break-all text-xs">{d.args[0]} → {d.name} → {d.insert.consumer}</p>}{placementControls()}{!pickTarget&&pointLastReason&&<p className="text-xs text-muted-foreground">{pointLastReason}</p>}{d.edit?<code>{d.name}</code>:<><Label>Name</Label><Field aria-label="Object name" value={d.name} commit={s=>{if(busy)return;d.name=s;preview=undefined;draftError=undefined;render();queuePreview()}}/></>}{d.descriptor.ports.map((p,i)=>d.insert&&i===0?null:<Fragment key={i}>{inputControl(p,d.args[i],v=>updateDraftArg(d,i,v),{editable:true,related:p.perReference?listReferences(d.args[0]):undefined,cornerClosed:d.args[1]===JSON.stringify('closed')||d.args[1]==="'closed'",memberRoot:p.kind==='memberKeys'?d.args[0]:undefined,pick:()=>startReference({port:p,index:i}),pending:p.accept?.includes('point')?Object.keys(d.pending):[]})}</Fragment>)}<div className="flex flex-wrap gap-1.5">{draftError&&<p role="alert" className="text-sm text-destructive">{draftError}</p>}{d.descriptor.name==='discoverPatches'&&preview&&<span className="text-xs text-muted-foreground">{preview.values[d.name]?.members?.length??0} patches found</span>}<Action variant="default" disabled={busy||!!draftError||(!!d.insert||d.descriptor.name==='discoverPatches')&&!preview||!draftReady(d.descriptor.ports,d.args)||!!pickTarget?.port.ordered} onClick={()=>void applyDraft()}>Apply</Action><Action onClick={cancel}>Cancel</Action></div></div>}
 if(multi.length)return batchInspector();
 const v=current(selection.name);if(!v)return <p className="text-sm text-muted-foreground">Select geometry or a definition to inspect its inputs.</p>;
 const member=memberFor(selection),def=definitions(source()).get(selection.name),cmd=descriptor(selection.name),path=selection.member?keyPath(selection.member):[];
 const address=refForPick(selection)??selection.name;
 const alternatives=new Map<string,Pick>();
 for(const primitive of (member??v).geometry??[])for(const p of references.occurrences.get(primitive)??[]){
  if(pickKey(p)!==pickKey(selection))alternatives.set(pickKey(p),p)
 }
 const literal=def&&!def.callee&&isRowRecord(def.value.literal)?def.value.literal:undefined;
 const table=literal;
 const consumers=computeGraph(source(),model).filter(n=>n.name!==selection.name&&n.inputs.some(i=>i.refs.some(r=>picksOverlap(selection,r.pick)))).map(n=>n.name);
 const properties=member?.properties??v.properties??{};
 const override=memberOverrideScope(cmd,def,member,path);
 const scope=member?panelScope(model,definitions(source()),selection.name,path):undefined;
 function previewDepth(value?:number){
  if(!scope?.override)return;
  try{
   const next=overrideMember(source(),scope.name,scope.override.argument,scope.key,value);
   previewChange(next,scope.name+' · '+scope.key+' · '+(value===undefined?'Reset to field':value+' mm'),selection)
  }catch(e){status(String(e),true)}
 }
 const plan=selection.name?dependencyPlan(selection):undefined;
 const disabled=!ready||busy,geometry=hasGeometry(member??v),shown=isDrawn(selection);
 return <>
 <Action variant="ghost" className="w-full min-w-0 justify-start px-1" aria-label={"Inspect "+selection.name} onClick={()=>choose({name:selection.name})}><CallIdentity name={selection.name} command={cmd} callee={def?.callee}/></Action>
 <h2 className="sr-only">{selection.name}</h2>
 <div id="inspector-properties" className="grid min-w-0 gap-2"><h3 className="text-sm font-medium">Selected result</h3>
 {path.length>0&&<nav aria-label="Containment path" className="flex flex-wrap gap-1">{path.map((id,i)=>{
  const parent={name:selection.name,member:pathKey(path.slice(0,i+1))};
  return <Action key={i} aria-current={i===path.length-1?'true':undefined} onClick={()=>choose(parent,false,true)}>{id}</Action>
 })}</nav>}
 <code className="output-address block break-all rounded-md bg-muted p-2 font-mono text-xs text-muted-foreground">{address}</code><p className="text-xs text-muted-foreground">{shapeLabel(member??v)}</p>
 {geometry&&<p className="text-xs text-muted-foreground" id="selection-visibility">{isPreviewed(selection)&&shown?"Temporary preview (not saved)":savedVisible(selection)?"Shown in saved view":shown?"Temporarily shown":"Hidden in saved view"}</p>}
 {member&&geometry&&<Choice name={"Show "+address+" in view"} checked={visibleAt(actualVisibleRules(),selection)} disabled={disabled||current(representation)?.kind==="page"} onChange={show=>toggleVisibility(selection,show)}>Visible in view</Choice>}
 {alternatives.size>0&&<div className="grid gap-1"><Label htmlFor="shared-address">Shared geometry addresses</Label><NativeSelect id="shared-address" aria-label="Shared geometry addresses" value="" onChange={e=>{const p=alternatives.get(e.target.value);if(p)choose(p,false,true)}}><NativeSelectOption value="">Other output addresses ({alternatives.size})</NativeSelectOption>{[...alternatives].map(([key,p])=><NativeSelectOption key={key} value={key}>{refForPick(p)}</NativeSelectOption>)}</NativeSelect></div>}

 {scope&&<div className="grid gap-2 text-xs">
 {scope.override?<><strong>{scope.depth} mm · {scope.local?'Local assignment':'Computed field'}</strong>
 <span>{scope.name} · {scope.key} · Colour follows the field</span>
 <Label>Depth override (mm)</Label><Field aria-label="Depth override (mm)" type="number" step="any" disabled={disabled} value={String(scope.depth)} commit={v=>{if(v.trim())previewDepth(Number(v))}}/>
 <Action disabled={!scope.local||disabled} onClick={()=>previewDepth()}>Reset to field</Action>
 {scope.field&&<Action onClick={()=>followInput(scope.field!)}>Edit shared field · {scope.field}</Action>}</>:<span>{scope.reason}</span>}
 <Action onClick={()=>focusSource(scope.name,undefined,true)}>Open {scope.name} in Script</Action>
 </div>}
 {member&&override&&<div className="grid min-w-0 gap-2"><Label>{override.label}</Label><Field type="number" step="any" aria-label={override.label} value={String(member.properties[override.property]??'')} disabled={disabled} commit={s=>{if(!s.trim()){status('Use Clear override to restore rule',true);return}try{void commit(overrideMember(source(),selection.name,override.argument,member.id,Number(s)),selection)}catch(e){status(String(e),true)}}}/><Action disabled={disabled} onClick={()=>{try{void commit(overrideMember(source(),selection.name,override.argument,member.id,undefined),selection)}catch(e){status(String(e),true)}}}>Clear override</Action></div>}

 {handles().map((h,i)=><Action key={i} title={h.detail} aria-description={h.detail} onFocus={()=>status(h.detail??h.label)} disabled={!ready} onClick={()=>{movePoint=!(movePoint&&activeHandle===i);if(movePoint)previewHidden(selection);activeHandle=i;render()}}>{movePoint&&activeHandle===i?'Stop '+h.label.toLowerCase():h.label}</Action>)}

 {member?.source&&<p className="text-sm text-muted-foreground">Source member: {member.source}</p>}

 {Object.entries(properties).filter(([k,val])=>!(v.kind==='table'&&!member&&(k==='rows'||k==='rowAddresses'))).map(([k,val])=><div key={k} className="flex flex-wrap gap-1 break-all text-xs"><strong>{k+' '}</strong><span>{typeof val==='object'?JSON.stringify(val):String(val)}</span></div>)}
 {v.kind==='table'&&!member&&<AddressedTable model={model} value={v} onPick={p=>choose(p)}/>}

 {!Object.keys(properties).length&&<p className="text-xs text-muted-foreground">{geometry?"No additional named properties.":"No additional named data."}</p>}
<div className="flex flex-wrap gap-1.5">{(v.kind==='view'||v.kind==='page')&&<Action onClick={()=>openRepresentation(selection.name)}>Open {v.kind}</Action>}</div>
 </div><Separator/>
 <div id="inspector-inputs" className="grid min-w-0 gap-2"><h3 className="text-sm font-medium">Inputs</h3>
 {<div id="edit-scope" className="grid gap-1 text-xs text-muted-foreground"><span>Binding: {selection.name}{def?.callee?' = '+def.callee+'()':''}</span>{member?<span>{scope?.override?'Local depth is assigned on '+scope.name+'.':override?'Member-local override: '+override.label+'; other inputs belong to the whole call.':'No writable member-local override. Edit the owning call or its upstream inputs.'}</span>:<span>Shared call or data inputs: changes may affect other outputs.</span>}{plan?.partial&&<><span data-testid="partial-dependencies">Partial dependencies: untraced values may also control this result.</span>{plan.unresolved.find(u=>u.name!==selection.name)&&(()=>{const u=plan.unresolved.find(u=>u.name!==selection.name)!;return <Action onClick={()=>focusSource(u.name,u.index,true)}>Open untraced input: {u.name}</Action>})()}</>}</div>}

 {def&&!cmd&&!def.value.editable&&<Action onClick={()=>focusSource(selection.name,undefined,true)}>Open expression in Script</Action>}
 {def&&!cmd&&def.value.editable&&['number','string','boolean'].includes(v.kind)&&typeof def.value.literal!=='undefined'&&<Field aria-label="Value" value={String(def.value.literal)} disabled={!ready} commit={s=>{try{const value=v.kind==='number'?Number(s):v.kind==='boolean'?s==='true':s;if(v.kind==='number'&&!Number.isFinite(value))throw Error('Not a finite number');void commit(replaceSpan(source(),def.value,JSON.stringify(value)),selection)}catch(e){status(String(e),true)}}}/>}

 {table&&<><div className="text-xs text-muted-foreground">Authored data</div><RecordTableEditor key={JSON.stringify(table)} input={table} editable={!!literal&&!disabled} onApply={async value=>{if(!literal||!def)return false;return commit(replaceSpan(source(),def.value,JSON.stringify(value,null,2)),selection)}} onError={message=>status(message,true)}/></>}

 {def&&cmd&&<>{cmd.ports.map((p,i)=>def.args[i]&&<Fragment key={i}>{inspectorArgument(selection.name,p,def.args[i],[i],disabled,v.kind==='view',def.args[0]?.ref)}</Fragment>)}</>}

 {!cmd&&!table&&!def?.value.editable&&(!def||def.value.literal===undefined)&&<p className="text-xs text-muted-foreground">No directly editable inputs.</p>}
 </div><Separator/>
 <div id="inspector-used-by" className="grid min-w-0 gap-1"><h3 className="text-sm font-medium">Used by</h3>{consumers.length?consumers.map(n=><Action variant="ghost" key={n} className="w-full min-w-0 justify-start px-1" data-focus-role={visibleRole({name:n})} onClick={()=>choose({name:n},false,true)} aria-label={n}><CallIdentity name={n} callee={definitions(source()).get(n)?.callee} command={descriptor(n)}/></Action>):<p className="text-xs text-muted-foreground">No known downstream references.</p>}</div><Separator/>
 <div id="inspector-outputs" data-selected-path={selection.member??pathKey([])} className="grid min-w-0 gap-2"><h3 className="text-sm font-medium">Outputs <span className="text-xs font-normal text-muted-foreground">{shapeLabel(v)}</span></h3><OutputTree key={selection.name} name={selection.name} value={v} selection={selection} address={refForPick} canSelect={p=>!!p.name} roleFor={visibleRole} onSelect={(p,a)=>choose(p,a,true)}/></div><Separator/>
</>
}
let inspectorIdentity='',inspectorPickIdentity='';
function renderInspector(){
 const host=$('#inspect'),identity=draft?'draft:'+draft.descriptor.name:multi.length?'multi:'+selectedPicks().map(pickKey).join('|'):selection.name;
 renderRegion(host,<><div className="text-sm font-semibold">{draft?.change?'Preview':draft?.insert?'Insert':draft?'Creating':'Inspector'}</div><Separator/><Fragment key={draft?'draft:'+draft.descriptor.name:multi.length?'multi:'+selectedPicks().map(pickKey).join('|'):selection.name}>{inspectorContent()}</Fragment></>);if(inspectorIdentity!==identity){host.scrollTop=0;inspectorIdentity=identity}const exact=draft||multi.length?'':pickKey(selection);if(inspectorPickIdentity!==exact){inspectorPickIdentity=exact;host.scrollTop=0}
}
const collapsedGroups=new Set<string>();let rangeAnchor='';
 const shapeLabel=(v:Value|Member)=>{if(!v.members)return v.kind;const types=[...new Set(v.members.map(m=>m.kind))];return types.length===1&&types[0]!==v.kind?types[0]+' ['+v.members.length+'] · '+v.kind:v.kind+' ['+v.members.length+']'};
 function showPath(p:Pick){for(const [group,names] of Object.entries(model.groups))if(names.includes(p.name))collapsedGroups.delete(group)}
 function chooseExplorer(name:string,e:MouseEvent){
  if(activity&&!pickTarget||busy)return;if(pickTarget){choose({name});return}
  if(e.shiftKey){const names=[...$('#entry-list').querySelectorAll<HTMLElement>('.data-row[data-name]')].map(x=>x.dataset.name!);const start=names.indexOf(rangeAnchor),end=names.indexOf(name);if(start>=0&&end>=0){const range=names.slice(Math.min(start,end),Math.max(start,end)+1).map(name=>({name}));selection={name};multi=range.filter(p=>p.name!==name);movePoint=false;revealed.clear();for(const p of range)previewHidden(p);render();return}}
  choose({name},e.ctrlKey||e.metaKey,true)
 }

 function renderExplorer(){
  const list=$('#entry-list'),oldScroll=list.scrollTop,query=$<HTMLInputElement>('#explorer-filter').value.trim().toLowerCase(),only=visibleOnly,defs=definitions(source()),rules=actualVisibleRules(),grouped=new Set<string>(),groups:ExplorerGroup[]=[];
  const history=filteredHistory(),ordered=history.map(n=>n.name),chosen=visualPicks();
  const hasSavedVisible=(p:Pick)=>visibleAt(rules,p)||rules.some(r=>r.shown&&pickContains(p,r.pick)&&visibleAt(rules,r.pick));
  const temporary=!!trail.length;
  $('#explorer-mode-note').textContent='Calls and data · saved visibility';
  const matches=(name:string)=>!!current(name)&&(!only||hasSavedVisible({name}))&&(!query||(name+' '+(defs.get(name)?.callee??'')+' '+current(name)!.kind).toLowerCase().includes(query));
  explorerNodes=history.filter(n=>matches(n.name));
  if(graphActive){renderGraphPanel();return}
  const row=(name:string):ExplorerRow=>{const value=current(name)!,p={name},selected=chosen.some(s=>s.name===name),role=visibleRole(p),visible=visibleAt(rules,p);
   return {name,kind:value.kind,callee:defs.get(name)?.callee,command:model.commands.find(c=>c.name===defs.get(name)?.command),shape:shapeLabel(value),selected,role,temporary,previewed:isDrawn(p)&&isPreviewed(p),selectDisabled:false,hasGeometry:hasGeometry(value),visible,indeterminate:!visible&&hasSavedVisible(p)||visible&&rules.some(r=>!r.shown&&pickContains(p,r.pick)),disabled:!!activity||!ready||busy||current(representation)?.kind==='page',
    onSelect:e=>chooseExplorer(name,e.nativeEvent),onDouble:()=>showInputs(),onVisibility:async show=>{try{await toggleVisibility(p,show)}catch(e){status(String(e),true);renderExplorer()}}}
  };
  for(const [group,names] of Object.entries(model.groups)){if(!Array.isArray(names))continue;const candidates=ordered.filter(n=>!grouped.has(n)&&names.includes(n)&&matches(n));if(!candidates.length)continue;const closed=collapsedGroups.has(group)&&!query;candidates.forEach(n=>grouped.add(n));groups.push({name:group,closed,rows:closed?[]:candidates.map(row),onToggle:()=>{if(closed)collapsedGroups.delete(group);else collapsedGroups.add(group);renderExplorer()}})}
  const rest=ordered.filter(n=>!grouped.has(n)&&matches(n));if(rest.length)groups.push({name:'Data and calls',rows:rest.map(row)});
  renderRegion(list,<ExplorerView groups={groups}/>);list.scrollTop=oldScroll;
 }
let graphActive=false,graphScope='',graphZoom=.88,graphOutput:DataReference|undefined,relatedAnchor='';
let explorerNodes:GraphNode[]=[];
function filteredHistory(){
 const scope=$<HTMLSelectElement>('#graph-scope');
 const groups=Object.keys(model.groups);
 if(graphScope&&!groups.includes(graphScope))graphScope='';
 if(scope.dataset.groups!==JSON.stringify(groups)){
  scope.replaceChildren(new Option('All groups',''),...groups.map(g=>new Option(g,g)));
  scope.dataset.groups=JSON.stringify(groups);
 }
 scope.value=graphScope;
 const all=computeGraph(source(),model);
 if(!current(relatedAnchor))relatedAnchor='';
 const related=$('#related');related.setAttribute('aria-pressed',String(!!relatedAnchor));
 related.title=relatedAnchor?'Show all · currently related to '+relatedAnchor:'Show direct inputs and consumers';
 (related as HTMLButtonElement).disabled=!relatedAnchor&&!selection.name;
 if(!relatedAnchor)return computeGraph(source(),model,graphScope);
 const keep=new Set([relatedAnchor]);
 for(const node of all)for(const input of node.inputs)for(const ref of input.refs){
  if(node.name===relatedAnchor)keep.add(ref.pick.name);
  if(ref.pick.name===relatedAnchor)keep.add(node.name)
 }
 return all.filter(node=>keep.has(node.name))
}
function focusSource(name:string,index?:number,reveal=false){
 const definition=definitions(source()).get(name);if(!definition)return;
 if(filename!=='project.ts'){filename='project.ts';fileSelect.value=filename;updateEditor(source())}
 const span=index===undefined?(reveal?definition.value:definition):definition.callee?definition.args[index]:definition.value;
 if(!span)return;
 if(reveal)workspacePanels.source.current?.expand();
 editor.dispatch({selection:{anchor:span.from,head:span.to},effects:EditorView.scrollIntoView(span.from)});if(reveal)editor.focus();
}
function renderGraphPanel(){
 if(!graphActive)return;
 if(graphOutput)graphOutput=references.resolve(graphOutput.expression);
 const nodes=explorerNodes;
 const hint=$('#graph-hint');hint.textContent=draft?'Draft inputs: '+draftAddresses().slice(0,8).join(', ')+(draftAddresses().length>8?' …':''):graphOutput?'Choose a compatible input':selection.name?'Selected: '+(refForPick(selection)??selection.name):'Select a node to see its ports';
 $('#graph-cancel').hidden=!graphOutput;
 drawGraph($('#graph-scroll'),nodes,{picking:!!pickTarget,zoom:graphZoom,selection,selections:visualPicks(),addressFor:refForPick,exactOutput:r=>references.pick(r),selectedOutput:graphOutput,canEdit:ready&&!busy&&!activity,roleFor:name=>visibleRole({name}),onNode:name=>{graphOutput=undefined;if(pickTarget){choose({name});return}if(activity)return;choose({name},false,true);centerGraphSelection()},onOutput:r=>{if(pickTarget){choose(r.pick);return}if(activity)return;graphOutput=r;choose(r.pick,false,true)},onInput:(node,input)=>{
  if(activity)return;
  if(input.partial){choose({name:node.name});focusSource(node.name,input.index,true);return}
  if(graphOutput&&ready&&!busy&&input.editable&&input.port&&compatibleValue(graphOutput.value,input.port.accept)&&graphOutput.pick.name!==node.name){
   const output=graphOutput;
   try{graphOutput=undefined;replaceInput(node.name,input.index,output.expression)}
   catch(error){status(String(error),true)}
   renderGraphPanel();
  }else if(input.refs.length===1&&!graphOutput){followInput(input.refs[0].expression);centerGraphSelection()}
  else {choose({name:node.name});if(graphOutput)status('Choose a compatible, directly editable reference input.',true)}
 }});
}
function setGraph(active:boolean){
 graphActive=active;$('#entry-list').hidden=active;$('#graph-panel').hidden=!active;
 graphOutput=undefined;renderExplorer();renderCommands();
 if(active)centerGraphSelection()
}
$<HTMLSelectElement>('#graph-scope').onchange=()=>{graphScope=$<HTMLSelectElement>('#graph-scope').value;relatedAnchor='';renderExplorer();$('#graph-scroll').scrollTo(0,0)};
function centerGraphSelection(){
 $('#graph-scroll').querySelector('.selected')?.scrollIntoView({block:'center',inline:'center'})
}
$('#related').onclick=()=>{relatedAnchor=relatedAnchor?'':selection.name;renderExplorer();if(graphActive)centerGraphSelection()};
$('#script-tab').onclick=()=>editor.focus();
function graphZoomOut(){graphZoom=Math.max(.005,graphZoom/1.3);renderGraphPanel()}
function graphZoomIn(){graphZoom=Math.min(2.8,graphZoom*1.3);renderGraphPanel()}
function graphFit(){const layout=graphLayout(explorerNodes,selection.name,graphOutput,!!pickTarget);const host=$('#graph-scroll');graphZoom=Math.min(1,host.clientWidth/layout.width,host.clientHeight/layout.height);renderGraphPanel();host.scrollTo(0,0)}
const graphHost=$('#graph-scroll');
 graphHost.addEventListener('wheel',e=>{if(!graphActive)return;e.preventDefault();const b=graphHost.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,worldX=(graphHost.scrollLeft+x)/graphZoom,worldY=(graphHost.scrollTop+y)/graphZoom;graphZoom=clamp(graphZoom*Math.exp(-e.deltaY*.0015),.005,2.8);renderGraphPanel();graphHost.scrollTo(worldX*graphZoom-x,worldY*graphZoom-y)},{passive:false});
 let graphPan:{id:number;x:number;y:number;left:number;top:number}|undefined;
 graphHost.onpointerdown=e=>{if(e.button===1||e.button===0&&(e.altKey||!(e.target as HTMLElement).closest('button,.graph-node'))){e.preventDefault();graphPan={id:e.pointerId,x:e.clientX,y:e.clientY,left:graphHost.scrollLeft,top:graphHost.scrollTop};graphHost.setPointerCapture(e.pointerId);graphHost.classList.add('panning')}};
 graphHost.onpointermove=e=>{if(graphPan?.id===e.pointerId)graphHost.scrollTo(graphPan.left+graphPan.x-e.clientX,graphPan.top+graphPan.y-e.clientY)};
 const stopPan=()=>{graphPan=undefined;graphHost.classList.remove('panning')};graphHost.onpointerup=stopPan;graphHost.onpointercancel=stopPan;
 $('#graph-cancel').onclick=()=>{graphOutput=undefined;renderGraphPanel()};
let commandCursor=0;
const commandSearch=$<HTMLInputElement>('#filter');
function designCommands():Command[]{return model.commands}
function runCatalogueEntry(entry:CatalogueEntry){
 if(entry.kind==='action'){runAction(entry.name);return}
 const command=designCommands().find(c=>c.name===entry.name);if(command)start(command)
}
function commandGroups():[string,CatalogueEntry[]][]{
 const entries=[...designCommands().map(c=>designEntry(c,ready&&!busy&&!activity)),...actions.map(actionEntry)].filter(c=>matchesQuery(c,commandSearch.value));
 const categories=new Map<string,CatalogueEntry[]>();
 if(selection.name&&!activity){
  const plans=new Map(designCommands().map(c=>[c.name,planCommand(c)]));
  const suggested=entries.filter(e=>e.kind==='design'&&plans.get(e.name)?.used)
   .sort((a,b)=>plans.get(b.name)!.rank-plans.get(a.name)!.rank||plans.get(b.name)!.used-plans.get(a.name)!.used)
   .slice(0,4);
  if(suggested.length)categories.set('Suggested for selection',suggested);
 }
 const pinned=new Set(categories.get('Suggested for selection'));
 for(const c of entries){
  if(pinned.has(c))continue;
  const category=c.kind==='design'?'Design · '+c.category:c.category;
  const a=categories.get(category)??[];a.push(c);categories.set(category,a)
 }
 return [...categories.entries()]
}
function renderCommands(){
 const groups=commandGroups(),commands=groups.flatMap(([,entries])=>entries);
 commandCursor=Math.max(0,Math.min(commandCursor,commands.length-1));
 if(!commands[commandCursor]?.enabled){const first=commands.findIndex(c=>c.enabled);if(first>=0)commandCursor=first}
 for(const action of actions){const entry=actionEntry(action);for(const id of action.controls??[]){const control=$<HTMLButtonElement>('#'+id);control.disabled=!entry.enabled;control.title=commandTitle(entry);if(entry.shortcut)control.setAttribute('aria-keyshortcuts',entry.shortcut.mod?(entry.shortcut.shift?'Control+Shift+Z Meta+Shift+Z':'Control+Z Meta+Z'):entry.shortcut.key===' '?'Space':entry.shortcut.key)}}
 renderRegion($('#choices'),<CommandPalette categories={groups} cursor={commandCursor} searching={document.activeElement===commandSearch} onCommand={runCatalogueEntry}/>);
}
function expandCommandsPanel(){const panel=workspacePanels.commands.current;if(!panel)return;panel.expand();if(matchMedia('(max-width:720px)').matches)requestAnimationFrame(()=>{if(!panel.isCollapsed()&&panel.getSize().inPixels<150)panel.resize('26%')})}
function openCommandSearch(){expandCommandsPanel();commandSearch.value='';commandCursor=0;commandSearch.focus();renderCommands()}
commandSearch.onfocus=()=>renderCommands();commandSearch.onblur=()=>renderCommands();
commandSearch.onkeydown=e=>{
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const entries=commandGroups().flatMap(([,items])=>items),delta=e.key==='ArrowDown'?1:-1;for(let i=commandCursor+delta;i>=0&&i<entries.length;i+=delta){if(entries[i].enabled){commandCursor=i;break}}renderCommands();$('#choices').querySelector('.command-highlight')?.scrollIntoView({block:'nearest'});return}
 if(e.key===' '||e.key==='Enter'){e.preventDefault();const cmd=commandGroups().flatMap(([,items])=>items)[commandCursor];if(cmd?.enabled){commandSearch.blur();runCatalogueEntry(cmd)}return}
 if(e.key==='Escape'){commandSearch.blur();e.stopPropagation()}
};
function transactionPrompt(){
 if(!draft)return pickTarget?.edit??'';
 const d=draft,refs=draftAddresses(),scope=d.change?.label??(d.insert?'Insert before '+d.insert.consumer:d.edit?'Edit '+d.name:'Create '+d.name);
 const replaced=replacedPicks(d).map(refForPick);
 const effect=replaced.length?'Replaces '+replaced.join(', ')+' in view':preview&&!d.edit&&!d.insert&&!d.change&&preview.values[d.name]&&hasGeometry(preview.values[d.name])?'Adds result to view':'';
 return [scope,refs.length?refs.slice(-3).join(', '):'',pickTarget?.port.accept?.includes('point')?pointPlane+' · m':'',effect].filter(Boolean).join(' · ')
}
function render(){
 const rep=$<HTMLSelectElement>('#representation');rep.replaceChildren();const free=el('option','Model');free.value='';rep.append(free);
 for(const [name,v] of Object.entries(model.values))if(v.kind==='view'||v.kind==='page'){const o=el('option',v.kind+' · '+name);o.value=name;rep.append(o)}
 if(representation&&!current(representation))representation='';rep.value=representation;
 const previewValue=draft&&preview?.values[draft.name];const pageActive=!pickTarget&&(previewValue?previewValue.kind==='page':current(representation)?.kind==='page');$('#viewport').hidden=pageActive;$('#review').hidden=!pageActive;if(pageActive){
  const previewPage=previewValue?.kind==='page'&&preview&&draft;const pageName=previewPage?draft!.name:representation;
  const def=definitions(source()).get(pageName),cmd=descriptor(pageName),index=cmd?.ports.findIndex(p=>p.kind==='placements')??-1;
  const editable=!previewPage&&ready&&!busy&&index>=0&&Array.isArray(def?.args[index]?.literal);
  const selectPlacement=(i:number)=>{if(busy||activity)return;selection={name:pageName};multi=[];placementSelection=i;render()};
  renderPage($('#review'),previewPage?preview!:model,pageName,n=>{if(current(n)?.kind==='view')openRepresentation(n);else choose({name:n})},(p,occurrences)=>choose(resolveOccurrence(occurrences??[p],selectedPicks())??p),editable?{
   selected:placementSelection,select:selectPlacement,edit:(i,item)=>{
    try{const items=[...def!.args[index].literal as PageItem[]];items[i]=item;selection={name:pageName};multi=[];placementSelection=i;void commit(editArgument(source(),pageName,index,JSON.stringify(items)),selection).then(success=>{if(!success)render()})}catch(e){status(String(e),true);render()}
   }
  }:undefined)
 }
 const related=new Set((draft?draftAddresses().filter(a=>current(a)):definitions(source()).get(selection.name)?.args.flatMap(a=>a.ref?[a.ref]:a.refs??[])??[]).map(rootForRef));
 const owner=pickTarget?.port.kind==='memberKeys'?(pickTarget.edit?definitions(source()).get(pickTarget.edit)?.args[0]?.ref:draft?.args[0]):undefined;
 const eligibleRefs=pickTarget&&!owner?compatibleRefs(pickTarget.port):[];
 const candidates=pickTarget?new Set(owner?[owner]:eligibleRefs.map(r=>pickKey(r.pick))):undefined;
 const candidateRoots=owner?[owner]:eligibleRefs.map(r=>r.pick.name);
 const selected=visualPicks().flatMap(expandedPick),drawModel=(draft?.change||draft?.insert||draft?.edit)&&preview?preview:dragPreview??model;
 const extra=[...trail.flatMap(step=>step.selected.map(refForPick).filter((x):x is string=>!!x)),...(draft?.edit&&preview?[draft.name]:[]),...(owner?[owner]:[]),...(draft||pickTarget?related:[]),...candidateRoots];
 let draw=normalScene(drawModel,[...revealed,...extra]);
 if(preview&&draft?.insert){const name=draft.insert.consumer;draw=draw.map<Mark>(m=>m.pick.name===name?{...m,focusRole:'downstream'}:m).concat(marks(preview,[draft.name],true))}
 else if(preview&&draft&&!draft.change&&!draft.edit){const projected=viewSettings(preview.values[draft.name],draft.name),replaced=replacedPicks(draft);draw=projected?viewMarks(preview,projected):draw.filter(m=>!replaced.some(p=>pickContains(p,m.pick))).concat(marks(preview,[...Object.keys(usedPending(draft)),draft.name]))}
 if(draft)for(const [name,p] of Object.entries(usedPending(draft)))draw.push({pick:{name},primitive:{type:'point',points:[p.point],color:editableOrange},label:name});
 const rules=handles();const gizmo=movePoint&&!activity&&ready?rules[activeHandle]:undefined;
 draw=explorationMarks(draw);
 draw=selectionMarks(scopedMarks(draw,candidates),drawModel);recordDrawn(pageActive?[]:draw);
 renderExplorer();renderInspector();syncSourceMarker();renderCommands();
 if(!pageActive){viewport.drawPrimitives(selectedLabels(draw,selected),selected[0],candidates,!activity&&ready?rules:[],movePoint?activeHandle:undefined,selected.slice(1),preview??drawModel);viewport.useGizmo(gizmo);viewport.setCornerControls(cornerControls());viewport.setPointPlacement(pointConfig(draw));$('#viewport').dataset.projectionMetrics=JSON.stringify(projectionMetrics)}else{viewport.setPointPlacement();viewport.setCornerControls([])}
 reportFocusMarks(draw);
 $('#viewport').dataset.revealedInputs=JSON.stringify([...revealed]);
 $('#viewport-hint').textContent=pickTarget?'Esc cancels reference pick':draft?'Esc cancels command':trail.length?'Inputs shown · Esc goes back':revealed.size?'Temporary preview · clear selection to hide':'Click result · Alt for overlap · Tab to show inputs';
 const bar=$('#pickbar');bar.hidden=!pickTarget&&!draft;renderRegion(bar,bar.hidden?null:<><span className="min-w-0 truncate text-sm" title={transactionPrompt()}>{pickTarget?'Pick '+pickTarget.port.label+' ('+(pickTarget.port.accept?.join('/')??'compatible value')+')'+(pickTarget.port.kind==='objects'&&draft?' · '+listReferences(draft.args[pickTarget.index]).length+' picked':'')+(pickTarget.port.accept?.includes('point')?' or click workplane':''):preview?'Preview ready · Apply to commit':draftError?'Invalid inputs — correct before Apply':draft&&draftReady(draft.descriptor.ports,draft.args)?'All required inputs entered - Apply to commit':'Select required inputs to continue'} · {transactionPrompt()}</span><span className="grow"/>{draft&&pickTarget?.port.kind==='objects'&&<><Action disabled={!listReferences(draft.args[pickTarget.index]).length} onClick={undoLastListPick}>Undo last pick</Action><Action disabled={!portReady(pickTarget.port,draft.args[pickTarget.index])} onClick={donePicking}>Done picking</Action></>}<Action onClick={cancel}>Cancel</Action></>);
}
let workerStarts=0,workerMs=0;function noteWorker(){$('#viewport').dataset.workerStarts=String(++workerStarts);const start=performance.now();let ended=false;return ()=>{if(ended)return;ended=true;workerMs+=performance.now()-start;$('#viewport').dataset.workerMs=String(workerMs)}}
function runFiles(next:Files):Promise<Evaluation>{
 const finishWorker=noteWorker();
 return new Promise((resolve,reject)=>{const w=new Worker(new URL('./portable-worker.ts',import.meta.url),{type:'module'});worker=w;
 const end=()=>{finishWorker();clearTimeout(timeout);w.terminate();if(worker===w)worker=undefined};
 const fail=(message:string)=>{end();reject(Error(message))};
 const timeout=window.setTimeout(()=>fail('Project evaluation timed out; last result retained'),12000);
 w.onerror=e=>fail(e.message||'Worker evaluation failed');
 w.onmessage=e=>{if(e.data.error){fail(e.data.error);return}end();resolve(e.data.result)};
 w.postMessage(Object.fromEntries(Object.entries(next).filter(([name])=>!name.endsWith('.ttf'))));
 });
}
function showResult(result:Evaluation,frame=false){const oldCamera=activeView()?.camera;model=result;references=dataReferences(model.values);ready=true;if(selection.name&&!current(selection.name)){selection={name:''};multi=[]}const missing=!!selection.member&&!memberFor(selection);if(missing)selection={name:selection.name};multi=multi.filter(p=>current(p.name)&&(!p.member||memberFor(p)));revealed=new Set([...revealed].filter(ref=>!!references.resolve(ref)));render();const nextCamera=activeView()?.camera;if(nextCamera&&nextCamera!==oldCamera)viewport.setCamera(nextCamera);if(first||frame){viewport.frameAll();first=false}status('Valid executable project · '+Object.keys(model.values).length+' named values'+(missing?' · selected member no longer resolves':''))}

async function evaluate(frame=false,record=false){
 if(busy)return false;const submitted=captureSource();busy=true;ready=false;invalidatePreviews();status('Evaluating project.');
 try{const result=await runFiles(submitted.files);requireCurrent(submitted);busy=false;acceptEvaluation(submitted,result,frame,record);return true}
 catch(e){busy=false;status(String(e),true);render();return false}
}
function candidateFiles(base:Files,text:string):Files{
 const next={...base,'project.ts':text};
 if(base['native.ts']&&text.includes("from './native.ts'")){
  const pkg=JSON.parse(base['package.json'] as string);
  pkg.dependencies??={};
  if(!pkg.dependencies[SMLIB_PACKAGE]){
   pkg.dependencies[SMLIB_PACKAGE]=SMLIB_VERSION;
   pkg.dependencies.rhino3dm??='8.35.0';
   return {...next,'package.json':JSON.stringify(pkg,null,2)};
  }
 }
 return next;
}
async function commit(next:string,select=selection,accept?:()=>boolean){
 if(busy||!ready){status('Run the source before editing',true);return false}if(next===source())return true;
 const submitted=captureSource(),changed=candidateFiles(submitted.files,next);busy=true;status('Evaluating edit.');
 try{const result=await runFiles(changed);requireCurrent(submitted);if(accept&&!accept()){busy=false;render();return false}undoStack.push({source:submitted.files});redoStack=[];const changedSelection=!samePick(selection,select);setFiles(changed,'project.ts');lastRun={...changed};if(changedSelection)multi=[];selection=select;busy=false;showResult(result);return true}
 catch(e){busy=false;status(String(e),true);render();return false}
}
function draftSource(){
 const d=draft!;
 if(d.edit)return editPatchSource(source(),model,d.name,d.args);
 if(d.insert)return connectedSource(source(),model,d.insert.consumer,d.insert.index,d.args[0],{name:d.name,vector:d.args[1]});
 const text=d.change?.text??appendCommand(source(),d.name,d.descriptor.name,d.args,usedPending(d));
 const name=d.descriptor.name;
 return files['native.ts']&&['nurbsCurve','smoothLoft'].includes(name)&&!text.includes("import {"+name+"} from './native.ts'")?
  "import {"+name+"} from './native.ts';\n"+text:text;
}
function usedPending(d:Draft){const refs=new Set(d.args.flatMap((text,i)=>d.descriptor.ports[i].kind==='reference'?[text]:d.descriptor.ports[i].kind==='objects'?listReferences(text):[]));return Object.fromEntries(Object.entries(d.pending).filter(([name])=>refs.has(name)))}
async function previewDraft(generation=previewGeneration){if(!ready||!draft||busy||!draftReady(draft.descriptor.ports,draft.args))return;const d=draft,submitted=captureSource();try{const candidate=await runFiles(candidateFiles(submitted.files,draftSource()));if(submitted.revision!==sourceRevision||generation!==previewGeneration||draft!==d||busy)return;preview=candidate;draftError=undefined;render();status('Preview only – source unchanged')}catch(e){if(generation===previewGeneration&&draft===d){preview=undefined;draftError=String(e);render();status(String(e),true)}}}
async function applyDraft(){if(!draft||busy||!ready||draftError||draft.descriptor.name==='discoverPatches'&&!preview||!draftReady(draft.descriptor.ports,draft.args)||pickTarget?.port.ordered)return;if(draft.change||draft.insert||draft.edit){
  if(!preview)return;
  const d=draft,generation=previewGeneration,pick=d.change?.pick??{name:d.edit?d.name:d.insert!.consumer};
  await commit(draftSource(),pick,()=>{if(draft!==d||generation!==previewGeneration)return false;finishActivity();return true});return
 }
 try{const d=draft,raw=draftSource(),submitted=captureSource();clearTimeout(previewTimer);const generation=++previewGeneration;busy=true;status('Preparing command…');const trial=await runFiles(candidateFiles(submitted.files,raw));requireCurrent(submitted);if(draft!==d||generation!==previewGeneration){busy=false;render();return}busy=false;const newObject=trial.values[d.name];const geometry=!!newObject&&!isMemberSelection(newObject)&&hasGeometry(newObject);const replaced=replacedPicks(d);const names=[...shownNames().filter(n=>!replaced.some(p=>pickContains(p,pickForRef(n)))),...Object.keys(usedPending(d)),...(geometry?[d.name]:[])];const next=geometry||replaced.length||Object.keys(usedPending(d)).length?changeVisible(raw,names):raw;const transaction=activity;await commit(next,{name:d.name},()=>{if(draft!==d||generation!==previewGeneration||activity!==transaction)return false;lastCommand={name:d.descriptor.name,scalars:Object.fromEntries(d.descriptor.ports.flatMap((p,i)=>p.kind==='number'||p.kind==='string'?[[i,d.args[i]]]:[]))};finishActivity();revealed.clear();return true})}catch(e){busy=false;if(draft){draftError=String(e);preview=undefined}status(String(e),true);render()}}
async function history(back:boolean){if(busy||activity||dragPlan)return;const from=back?undoStack:redoStack,to=back?redoStack:undoStack;if(!from.length)return;
 const submitted=captureSource(),next=from.at(-1)!;
 busy=true;invalidatePreviews();status(back?'Evaluating undo.':'Evaluating redo.');
 try{const result=await runFiles(next.source);requireCurrent(submitted);from.pop();to.push({source:submitted.files});setFiles(next.source);lastRun={...next.source};busy=false;showResult(result)}
 catch(e){busy=false;status(String(e),true);render()}}

function download(name:string,data:string|Uint8Array,type='text/plain'){const url=URL.createObjectURL(new Blob([typeof data==='string'?data:new Uint8Array(data)],{type}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
let folder:Folder|undefined,baseline:Snapshot|undefined,cleanProject:Files={...starterProjectFiles};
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
async function applyFiles(next:Files,reset:boolean,submitted:SourceRevision){
 const validated=validateProject(next);const result=await runFiles(validated);requireCurrent(submitted);
 if(reset){clearFocus();undoStack=[];redoStack=[];graphOutput=undefined;graphScope='';relatedAnchor='';collapsedGroups.clear();rangeAnchor='';representation='';selection={name:''};multi=[];revealed.clear();placementSelection=undefined}
 else{undoStack.push({source:submitted.files});redoStack=[]}
 draft=undefined;pickTarget=undefined;preview=undefined;movePoint=false;setFiles(validated,'project.ts');lastRun={...files};showResult(result,reset)
}
async function createProject(geometryDemo=false){
 if(busy||!allowReplace())return;
 try{busy=true;await applyFiles(geometryDemo?boundaryProjectFiles():newProjectFiles(),true,captureSource());attachFolder(undefined);status('New executable project · ready to create')}
 catch(e){status(String(e),true)}finally{busy=false;render()}
};
async function openProject(){
 if(busy||!allowReplace())return;
 const choose=folderPicker();if(!choose)return;
 if(!confirm('Only open project code you trust. This runs editable TypeScript in a browser worker.'))return;
 const submitted=captureSource();busy=true;try{const dir=await choose({mode:'readwrite'});requireCurrent(submitted);status('Opening project folder.');const disk=validateProject(await readFolder(dir));requireCurrent(submitted);await applyFiles(disk,true,submitted);attachFolder(dir,{app:{...files},disk:{...disk}});status('Opened project folder: '+dir.name)}
 catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))status(String(e),true)}finally{busy=false;render()}
};
function downloadSource(){download(filename,files[filename] as string)}
async function copyProject(attach:boolean){
 if(busy)return;const choose=folderPicker();if(!choose)return;
 const submitted=captureSource();busy=true;try{const dir=await choose({mode:'readwrite'});requireCurrent(submitted);
  if(!attach&&folder&&(await dir.isSameEntry(folder)||await folder.resolve(dir))){status('Choose a destination outside the currently connected project folder.',true);return}
  status(attach?'Saving project folder…':'Exporting project source…');
  const previous=await readFolder(dir),desired=validateProject(submitted.files);
  if(Object.keys(desired).some(k=>Object.hasOwn(previous,k)&&!sameFile(previous[k],desired[k]))&&!confirm('Replace matching project files in '+dir.name+'? Other files are preserved.'))return;
  const evaluated=await runFiles(desired);requireCurrent(submitted);await writeFolder(dir,desired,previous);
  if(attach){const disk=await readFolder(dir);attachFolder(dir,{app:{...desired},disk});if(submitted.revision===sourceRevision){acceptEvaluation(submitted,evaluated,false,true);status('Saved ordinary project files. Run node run.ts in that folder.')}else status('Saved earlier source snapshot; newer edits remain unsaved. Run or Save again.',true)}
  else status('Exported runnable project source to '+dir.name+' · current folder unchanged');
 }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))status(String(e),true)}finally{busy=false;render()}
}
function chooseSync():Promise<string>{return showSyncDialog($('#sync-host'))}
async function syncProject(){
 if(!folder||!baseline||busy)return;const dir=folder,submitted=captureSource();busy=true;status('Checking project folder…');
 try{const disk=await readFolder(dir),app=submitted.files;requireCurrent(submitted);let direction:string=syncDirection(app,disk,baseline);
  if(direction==='choose')direction=await chooseSync();
  if(direction==='cancel')return;requireCurrent(submitted);
  if(direction==='none'){status('Folder and app unchanged');return}
  if(direction==='pull'){await applyFiles(disk,false,submitted);baseline={app:{...disk},disk:{...disk}};status('Pulled project files from '+dir.name);return}
  if(direction==='push'){const desired=validateProject(app);const result=await runFiles(desired);requireCurrent(submitted);await writeFolder(dir,desired,disk);baseline={app:{...desired},disk:await readFolder(dir)};if(submitted.revision===sourceRevision){acceptEvaluation(submitted,result,false,true);status('Pushed project files to '+dir.name)}else status('Pushed earlier source snapshot; newer edits remain unsaved. Run or Save again.',true)}
 }catch(e){status('Sync failed: '+String(e),true)}finally{busy=false;render()}
}
function chooseRhinoFile():Promise<File|undefined>{
 return new Promise(resolve=>{const input=el('input');input.type='file';input.accept='.3dm';input.onchange=()=>resolve(input.files?.[0]);input.oncancel=()=>resolve(undefined);input.click()})
}
async function referenceRhino(refreshPath?:string){
 if(busy||!ready||activity)return;
 const submitted=captureSource(),file=await chooseRhinoFile();if(!file)return;
 busy=true;status('Reading Rhino 3DM copy...');
 try{
 requireCurrent(submitted);
 const stem=file.name.replace(/\.3dm$/i,'').replace(/[^A-Za-z0-9_-]/g,'_')||'reference';let path=refreshPath??'assets/'+stem+'.3dm';
 if(!refreshPath)for(let n=2;Object.hasOwn(files,path);n++)path='assets/'+stem+'_'+n+'.3dm';
 const bytes=new Uint8Array(await file.arrayBuffer()),next={...submitted.files,[path]:bytes};
 validateProject(next);const asset=(await decodeAssets({[path]:bytes}))[path];
 let name=selection.name;
 if(!refreshPath){
  name=uniqueName(source(),'rhinoReference');
  const imported=source().includes("from './rhino-reference.ts'")?source():"import {reference3dm} from './rhino-reference.ts';\n"+source();
  next['project.ts']=changeVisible(appendCommand(imported,name,'reference3dm',[JSON.stringify(path),JSON.stringify(Object.keys(asset.objects))]),[...shownNames(),name]);
 }
 await applyFiles(next,false,submitted);selection={name};status(refreshPath?'Refreshed Rhino copy by GUID; missing members remain inspectable':'Referenced '+Object.keys(asset.objects).length+' Rhino objects ('+asset.units+')');viewport.frameAll();
 }catch(e){status(String(e),true)}finally{busy=false;render()}
}
async function importSelectedRhino(allowProxy=false){
 if(!ready||busy||activity)return;
 const members=new Map<string,RhinoMember>();
 for(const pick of selectedPicks()){
  const value=memberFor(pick)??current(pick.name);if(!value)continue;
  const addMember=(m:RhinoMember)=>{if(m.kind==='rhino-reference'||m.kind==='rhino-missing')members.set(String(m.source??m.id),m);else for(const child of m.members??[])addMember(child)};
  if('id' in value)addMember(value as RhinoMember);else for(const m of value.members??[])addMember(m);
 }
 if(!members.size){status('Select Rhino reference objects or a reference collection first',true);return}
 let text=source();const added:string[]=[],report:string[]=[];
 if(!text.includes('rhinoImportCommands')){
  text="import {importedPoint, importedCurve, importedMesh, rhinoImportCommands} from './rhino-reference.ts';\n"+text;
  const d=definitions(text).get('commands');if(!d){status('Project has no command catalogue',true);return}
  text=replaceSpan(text,d.value,'[...('+d.value.text+'), ...rhinoImportCommands]');
 }
 for(const member of members.values()){
  try{const {command,args,fidelity}=importPayload(member,allowProxy),name=uniqueName(text,command);
   text=appendCommand(text,name,command,args.map(a=>JSON.stringify(a)));added.push(name);report.push(String(member.properties.name??member.id)+': '+fidelity);
  }catch(e){report.push(String(member.properties.name??member.id)+': '+String(e instanceof Error?e.message:e))}
 }
 if(!added.length){status(report.join(' | '),true);alert(report.join('\n'));return}
 text=changeVisible(text,[...shownNames(),...added]);if(await commit(text,{name:added[0]})){status('Imported '+added.length+' editable object(s); original reference preserved');alert(report.join('\n'))}
}
async function exportRhino(allowTessellation:boolean){
 if(busy||!ready||activity)return;
 const submitted=captureSource(),chosen=selectedPicks().filter(p=>p.name);
 if(!chosen.length){status('Select one or more named model outputs first',true);return}
 const request:ExportRequest={occurrences:chosen.map(p=>({binding:p.name,path:p.member?keyPath(p.member):[]})),units:'meters',fidelity:allowTessellation?'native-or-tessellated':'native-only'};
 busy=true;status('Encoding selected Rhino geometry...');
 try{
  const r=await browserRhino();requireCurrent(submitted);
  const {report,bytes}=export3dm(r,model.values,request);
  const successful=report.objects.filter(o=>o.guid);
  if(successful.length)download('lab-export-'+new Date().toISOString().replace(/[:.]/g,'-')+'.3dm',bytes,'application/octet-stream');
  status('3DM export: '+successful.length+' written; '+(report.objects.length-successful.length)+' rejected',!successful.length);
  alert(report.objects.map(o=>o.name+': '+o.quality+' — '+o.detail).join('\n')+'\n\nExport units: metres, Z-up. Full report and logical IDs are embedded in 3DM User Text.');
 }catch(e){status(String(e),true)}finally{busy=false;render()}
}
function refreshRhino(){const path=(memberFor(selection)??current(selection.name))?.properties?.asset;if(typeof path==='string')return referenceRhino(path);status('Select a Rhino reference to refresh',true)}
async function publishSelected(){
 if(busy||!ready||activity)return;
 const submitted=captureSource(),picks=selectedPicks().filter(p=>p.name),selected=picks.filter(p=>!['table','page','view'].includes(current(p.name)?.kind??'')).map(p=>({binding:p.name,path:p.member?keyPath(p.member):[]}));
 const tables=Object.keys(model.values).filter(n=>model.values[n].kind==='table'),views=Object.keys(model.values).filter(n=>model.values[n].kind==='view'),pages=Object.keys(model.values).filter(n=>model.values[n].kind==='page');
 const request=await showPublishDialog($('#publish-host'),{selected,tables,selectedTables:picks.filter(p=>tables.includes(p.name)).map(p=>p.name),views,pages,selectedViews:picks.filter(p=>views.includes(p.name)).map(p=>p.name),selectedPages:picks.filter(p=>pages.includes(p.name)).map(p=>p.name)});if(!request)return;
 const choose=folderPicker();if(!choose)return;
 busy=true;try{
  const destination=await choose({mode:'readwrite'});requireCurrent(submitted);
  const artifacts=await publishSet(model,submitted.files,request,{png:browserPng,rhino:browserRhino});requireCurrent(submitted);if(!artifacts.length)throw Error('No requested artifacts');
  const dir=await destination.getDirectoryHandle('exports',{create:true});
  for(const artifact of artifacts){try{await dir.getFileHandle(artifact.name);throw Error('Output already exists: '+artifact.name)}catch(e){if(!(e instanceof DOMException&&e.name==='NotFoundError'))throw e}}
  requireCurrent(submitted);
  for(const artifact of artifacts){const handle=await dir.getFileHandle(artifact.name,{create:true}),writer=await handle.createWritable();await writer.write(typeof artifact.data==='string'?artifact.data:new Uint8Array(artifact.data));await writer.close()}
  status('Published '+artifacts.length+' artifact(s) to '+destination.name+'/exports');
 }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))status(String(e),true)}finally{busy=false;render()}
}
function togglePanel(name:keyof typeof workspacePanels){const panel=workspacePanels[name].current;if(panel){if(panel.isCollapsed()){if(name==='commands')expandCommandsPanel();else panel.expand()}else panel.collapse()}}
async function deleteSelected(){try{const next=deleteBindings(source(),model,selectedPicks());await commit(next,{name:''},()=>{clearFocus();revealed.clear();movePoint=false;return true})}catch(e){status(String(e),true)}}
function newDataTable(){const name=uniqueName(source(),'data');return commit(source().trimEnd()+'\nexport const '+name+' = {row1:{value:0}};\n',{name})}
const idle=()=>!busy&&!activity&&!dragPlan,designIdle=()=>idle()&&ready;
const hasSelection=()=>!!selection.name;
const canEdit=()=>designIdle()&&!!selection.name&&!multi.length&&current(representation)?.kind!=='page';
// Sole action registry: the catalogue, toolbars and key bindings use the same
// invocation and eligibility adapters. Portable operations remain headless.
const actions:ActionCommand[]=[
 {name:'commandSearch',label:'Find command',category:'App actions',icon:'Search',shortcut:{key:' ',label:'Space',scope:'workspace'},enabled:()=>!draft&&!pickTarget&&!activity,run:openCommandSearch},
 {name:'showInputs',label:'Show inputs',category:'App actions',icon:'SquareDashedMousePointer',controls:['show-inputs'],shortcut:{key:'Tab',label:'Tab',scope:'tab'},terms:'construction dependencies',enabled:canEdit,run:showInputs},
 {name:'frame',label:'Zoom',category:'App actions',icon:'Frame',controls:['zoom'],shortcut:{key:'f',label:'F',scope:'non-input'},terms:'frame selection fit all',enabled:()=>ready,run:frameSelection},
 {name:'delete',label:'Delete',category:'App actions',icon:'Trash2',shortcut:{key:'Delete',label:'Del',scope:'non-input'},terms:'remove selected authored call',enabled:()=>designIdle()&&hasSelection(),run:deleteSelected},
 {name:'hide',label:'Hide selection',category:'App actions',icon:'EyeOff',shortcut:{key:'h',label:'H'},enabled:()=>designIdle()&&hasSelection(),run:()=>toggleVisibilityMany(selectedPicks(),false)},
 {name:'escape',label:'Cancel / deselect',category:'App actions',icon:'X',shortcut:{key:'Escape',label:'Esc',scope:'escape'},enabled:()=>!!activity||!!dragPlan||(!busy&&hasSelection()),run:escapeInteraction},
 {name:'repeat',label:'Repeat last command',category:'App actions',icon:'Repeat2',controls:['repeat-command'],shortcut:{key:'r',label:'R'},enabled:()=>designIdle()&&!!model.commands.find(c=>c.name===lastCommand?.name),run:repeatCommand},
 {name:'undo',label:'Undo',category:'App actions',icon:'Undo2',controls:['undo'],shortcut:{key:'z',label:'Ctrl/⌘ Z',mod:true,scope:'non-input'},enabled:()=>idle()&&!!undoStack.length,run:()=>history(true)},
 {name:'redo',label:'Redo',category:'App actions',icon:'Redo2',controls:['redo'],shortcut:{key:'z',label:'Ctrl/⌘ ⇧ Z',mod:true,shift:true,scope:'non-input'},enabled:()=>idle()&&!!redoStack.length,run:()=>history(false)},
 {name:'sourcePanel',label:'Source',category:'App actions',icon:'PanelBottom',controls:['source-toggle'],terms:'toggle source script panel',enabled:()=>true,run:()=>togglePanel('source')},
 {name:'commandsPanel',label:'Commands',category:'App actions',icon:'PanelLeft',controls:['command'],terms:'toggle commands panel',enabled:()=>true,run:()=>togglePanel('commands')},
 {name:'inspectorPanel',label:'Inspector',category:'App actions',icon:'PanelRight',controls:['inspector-toggle'],terms:'toggle explorer inspector panel',enabled:()=>true,run:()=>togglePanel('inspector')},
 {name:'graphZoomOut',label:'Zoom graph out',category:'App actions',icon:'ZoomOut',controls:['graph-minus'],enabled:()=>graphActive,run:graphZoomOut},
 {name:'graphZoomIn',label:'Zoom graph in',category:'App actions',icon:'ZoomIn',controls:['graph-plus'],enabled:()=>graphActive,run:graphZoomIn},
 {name:'graphFit',label:'Fit graph',category:'App actions',icon:'Frame',controls:['graph-fit'],enabled:()=>graphActive,run:graphFit},
 {name:'run',label:'Run',category:'Project operations',icon:'Play',controls:['run'],terms:'evaluate project source',enabled:idle,run:()=>evaluate(false,true)},
 {name:'new',label:'New project',category:'Project operations',icon:'FilePlus',enabled:idle,run:()=>createProject()},
 {name:'boundaryDemo',label:'Boundary geometry demo',category:'Project operations',icon:'Spline',enabled:idle,run:()=>createProject(true)},
 {name:'open',label:'Open project',category:'Project operations',icon:'FolderOpen',enabled:idle,run:openProject},
 {name:'save',label:'Save project',category:'Project operations',icon:'Save',controls:['save'],terms:'sync folder',enabled:idle,run:()=>folder?syncProject():copyProject(true)},
 {name:'export',label:'Export project',category:'Project operations',icon:'Download',terms:'source folder copy',enabled:idle,run:()=>copyProject(false)},
 {name:'publish',label:'Publish',category:'Project operations',icon:'FileText',terms:'export PDF PNG SVG CSV JSON artifacts',enabled:designIdle,run:publishSelected},
 {name:'downloadSource',label:'Download file',category:'Project operations',icon:'Download',controls:['download-file'],terms:'download source',enabled:()=>true,run:downloadSource},
 {name:'referenceRhino',label:'Reference 3DM',category:'Project operations',icon:'Upload',terms:'Rhino reference',enabled:designIdle,run:()=>referenceRhino()},
 {name:'refreshRhino',label:'Refresh 3DM',category:'Project operations',icon:'RotateCw',terms:'Rhino refresh reference',enabled:()=>designIdle()&&typeof (memberFor(selection)??current(selection.name))?.properties?.asset==='string',run:refreshRhino},
 {name:'importRhino',label:'Import 3DM selection',category:'Project operations',icon:'Upload',terms:'Rhino import native',enabled:()=>designIdle()&&hasSelection(),run:()=>importSelectedRhino(false)},
 {name:'importRhinoProxy',label:'Import proxies',category:'Project operations',icon:'Upload',terms:'Rhino import 3DM',enabled:()=>designIdle()&&hasSelection(),run:()=>importSelectedRhino(true)},
 {name:'exportRhino',label:'Export 3DM native',category:'Project operations',icon:'Download',terms:'Rhino export geometry',enabled:()=>designIdle()&&hasSelection(),run:()=>exportRhino(false)},
 {name:'exportRhinoMesh',label:'Export 3DM + mesh',category:'Project operations',icon:'Download',terms:'Rhino export geometry tessellated',enabled:()=>designIdle()&&hasSelection(),run:()=>exportRhino(true)},
 {name:'newDataTable',label:'New data table',category:'Project operations',icon:'Table',terms:'author named record values',enabled:designIdle,run:newDataTable}
];
const actionsByName=new Map(actions.map(a=>[a.name,a]));
function runAction(name:string){const action=actionsByName.get(name);if(action?.enabled())void action.run()}
for(const action of actions)for(const id of action.controls??[])$('#'+id).onclick=()=>{if(action.name==='showInputs')$('#'+id).blur();runAction(action.name)};
window.addEventListener('beforeunload',e=>{if(unsaved()){e.preventDefault();e.returnValue=''}});
fileSelect.onchange=()=>{filename=fileSelect.value;updateEditor(files[filename] as string)};
$<HTMLSelectElement>('#representation').onchange=()=>openRepresentation($<HTMLSelectElement>('#representation').value);$('#filter').oninput=()=>{commandCursor=0;renderCommands()};$('#explorer-filter').oninput=renderExplorer;
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented)return;
 const target=e.target as HTMLElement;const textInput=!!target?.closest('.cm-editor,textarea,select,[role=dialog],input,[contenteditable=true]'),button=!!target?.closest('button,[role=button]'),editing=textInput||button;
 if((e.key===' '||e.key==='Enter')&&draft&&!busy&&!pickTarget&&draftReady(draft.descriptor.ports,draft.args)&&!target?.closest('.cm-editor,textarea,select,[role=dialog],button')&&(e.key==='Enter'||!editing)){e.preventDefault();(document.activeElement as HTMLElement)?.blur();void applyDraft();return}
 if(target?.closest('[role=dialog]'))return;
 const action=actions.find(a=>a.shortcut&&matchesShortcut(a.shortcut,e));if(!action||!action.enabled())return;
 const scope=action.shortcut!.scope;
 if(scope==='escape'&&textInput&&!activity&&!dragPlan)return;
 if(scope!=='escape'){
  if(textInput)return;
  if(scope==='workspace'&&editing)return;
  if(scope==='tab'&&(button||target?.closest('[tabindex]:not(canvas)')))return;
  if(scope!=='non-input'&&(draft||pickTarget))return
 }
 e.preventDefault();runAction(action.name)
});
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
function theme(){document.documentElement.dataset.theme=localStorage.getItem('testlab-theme')??(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');viewport.theme()}
window.addEventListener('testlab:themechange',theme);theme();setFiles(new URLSearchParams(location.search).get('demo')==='boundary'?boundaryProjectFiles():new URLSearchParams(location.search).get('demo')==='smlib'?smlibProjectFiles():starterProjectFiles);cleanProject={...files};void evaluate(true);
