import appIdentity from '../branding/app-icon.svg?raw';
import './style.css';
import demo from '../examples/studio.svg?raw';
import { SVGPathData } from 'svg-pathdata';
import { NS, History, parseSvg, serialize, element, viewBox, setBox, frames, nameOf, setName, addFrame, uid, num, unitPx, diagnostics, externalChange, cloneWithNewIds, type Box, type Point } from './document';
import { union, rootPoint, screenPoint, boundsInRoot, localTransform, parentMatrix, applyRootTransform, resizeNativeBox, zoomAt } from './geometry';
import { download, exportRoot, svgBlob, pngBlob, pdfBlob, pdfFontWarnings } from './export';
import { writeSvgFile, SvgFileConflict, type SvgFileHandle } from './files';
import { defaults, colorHsl, integerPoint, smoothPath, readPreferences, writePreferences, validatePreferences, type Preferences } from './preferences';

import { droppedFileAction, imageViewport, imageNode, imageBox, setImageBox, fittedImage, wrapImage } from './images';
import { icon } from './icons';
import { pressureOutline, simulatedPressure } from './pressure';
import { defaultStyle, styleKeys, matchedProperties, hslRgb, type ToolStyle } from './styles';
import { RecoveryStore } from './recovery';
import { nearestTarget } from './snapping';
import { alignDeltas, distributeDeltas, framePresets, type Alignment } from './layout';
import { simpleText, readText, writeText as writeNativeText, wrappedText, lineHeight } from './text';
import { editablePath,encodePath,splitAfter,removeNode,movePathNode,shapeNode,segmentType,toggleClosed } from './paths';
import { localGradient,simpleGradient,createGradient,editGradient,gradientAngle } from './paints';
import { simplifyStroke } from './freehand';
import { selectionSnapshot,pasteSnapshot } from './clipboard';
import { PenDraft,pathAnchors,constrainAngle } from './pen';
import { profiling,profileMeasure } from './diagnostics';
import { renderProperties } from './inspector';
import { renderSettings } from './settings';
import { slotDefinitions,resolveSlots,validSlotValue,type SlotKey } from './slots';
const button = (action: string, title: string, glyph: string, extra = '') => `<button data-action="${action}" title="${title}" aria-label="${title}" ${extra}>${icon(glyph)}</button>`;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const placeholder = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#eeeeee"/><path d="M0 0L400 300M400 0L0 300" stroke="#bbbbbb"/><rect x="1" y="1" width="398" height="298" fill="none" stroke="#bbbbbb"/></svg>`)}`;
type Tool = 'select' | 'hand' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'pen' | 'pencil' | 'text' | 'frame' | 'nodes' | 'image-frame' | 'eraser' | 'picker';
type NativeHandle = SvgFileHandle;
type PathCommand = { type: number; relative?: boolean; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number; [key: string]: number | boolean | undefined };
type TransformStart = { node: SVGGraphicsElement; local: DOMMatrix; parent: DOMMatrix };
type Gesture = { kind: 'pan' | 'move' | 'resize' | 'rotate' | 'draw' | 'marquee' | 'node' | 'endpoint' | 'erase' | 'crop-move' | 'crop-scale'; point: Point; screen: Point; before: string; camera: { x: number; y: number; zoom: number }; box?: Box; transforms?: TransformStart[]; frame?: SVGViewElement; node?: SVGElement; handle?: string; pathCommands?: PathCommand[]; command?: number; key?: string; points?: Point[]; moved?: boolean; copyOnMove?: boolean; pressures?:number[]; lastTime?:number };

document.querySelector('#app')!.innerHTML = `
<iframe id="surface" title="SVG artwork" sandbox="allow-same-origin"></iframe>
<div id="interaction" tabindex="0" aria-label="Drawing canvas"><svg id="overlay" xmlns="${NS}"></svg></div>
<header class="floating topbar"><span class="ta-app-icon" role="img" aria-label="TaGraphicpad">${appIdentity.replace('<svg','<svg style="width:28px;height:28px;display:block"')}</span><div class="document-identity"><input id="filename" value="Untitled" aria-label="Document name"><span id="save-state" role="status"></span></div><div class="top-actions" id="top-actions">${button('new','New SVG','new')}${button('open','Open SVG · Ctrl+O','folder')}${button('save','Save SVG · Ctrl+S','save')}${button('save-as','Save SVG as…','copy')}${button('undo','Undo · Ctrl+Z','undo')}${button('redo','Redo · Ctrl+Shift+Z','redo')}${button('toggle-frames','Show or hide frames','layers')}${button('grid','Show grid','grid')}${button('snap-grid','Snap to grid','snap')}${button('snap-objects','Snap to objects','align')}${button('source','Edit SVG source','code')}${button('export-menu','Export','export')}${button('toggle-properties','Show or hide properties','properties')}${button('hide-ui','Hide UI · Tab','hide')}${button('recover','Recover local work','undo')}${button('shortcuts','Keyboard shortcuts · ?','code')}${button('document-settings','Document settings','settings')}</div></header>
<aside id="frames-panel" class="floating frames-panel"><div class="panel-title"><span>Frames <small id="frame-count">0</small></span><div>${button('frame-overview','Page overview','grid')}${button('add-frame','Add frame','plus')}</div></div><div id="frames-list"></div></aside>
<aside id="inspector" class="floating inspector"></aside>
<nav class="floating tools" aria-label="Drawing tools">${button('tool:select','Select · V','cursor')}${button('tool:hand','Pan · H or Space','hand')}${button('tool:pen','Pen · P · Click again for variants','pen','data-toolgroup="draw"')}${button('tool:eraser','Eraser · E','eraser')}${button('tool:text','Text · T','text')}${button('tool:rect','Rectangle · R · Click again for variants','rect','data-toolgroup="shape"')}${button('tool:image-frame','Image frame · Click again for variants','image','data-toolgroup="image"')}${button('tool:line','Line · L · Click again for variants','line','data-toolgroup="line"')}${button('pick-style','Match style','picker')}${button('tool:frame','Frame · F','frame')}</nav>
<div id="tool-popover" class="floating tool-popover" hidden></div>
<div class="floating zoom-controls">${button('zoom-out','Zoom out','minus')}<button id="zoom-label" data-action="fit">100%</button>${button('zoom-in','Zoom in','plus')}${button('fit','Fit document','fit')}</div>
<div id="toast" role="status" hidden></div>
<div id="conflict" class="floating conflict" hidden><span>SVG changed on disk.</span><button data-action="reload">Reload disk version</button><button data-action="save-as">Save local copy</button></div>
<div id="export-menu" class="floating menu" hidden><strong>Export artwork</strong><label>Region<select id="export-region"><option value="document">Document viewport</option><option value="board">All artwork + frames</option></select></label><label>Board padding · SVG units<input id="board-padding" type="number" value="24" min="0" max="1000" step="1" aria-label="Board export padding"></label><label>PNG scale<input id="png-scale" type="number" value="2" min="1" max="8" step="1" aria-label="PNG export scale"></label><div class="menu-actions"><button data-action="export-svg">SVG</button><button data-action="export-png">PNG</button><button data-action="export-pdf">PDF</button></div><button class="quiet full" data-action="export-all-pdf">All frames · multipage PDF</button><p>PDF keeps supported vectors. Fonts use PDF’s standard families; exact font embedding is later work. Unsupported effects stop export.</p></div>
<dialog id="frames-overview"><div class="dialog-head"><h2>Pages</h2><label class="overview-size">Size<input id="overview-size" type="range" min="100" max="280" step="20" value="160" aria-label="Page preview size"></label>${button('close-overview','Close page overview','close')}</div><div id="overview-grid"></div></dialog>
<dialog id="preferences-dialog"><div class="dialog-head"><h2>Document settings</h2>${button('close-preferences','Close settings','close')}</div><div id="preferences-content"></div></dialog>
<dialog id="source-dialog"><div class="dialog-head"><h2>SVG source</h2>${button('close-source','Close source editor','close')}</div><p>The artwork itself. Edits appear directly on the canvas.</p><textarea id="source-text" spellcheck="false" aria-label="SVG source"></textarea><div class="dialog-footer"><span id="source-error"></span><button data-action="apply-source" class="primary">Apply changes</button></div></dialog>
<dialog id="form-dialog"><form method="dialog"><h2 id="form-title"></h2><div id="form-content"></div><div class="dialog-footer"><button value="cancel">Cancel</button><button value="ok" class="primary">Apply</button></div></form></dialog>
<dialog id="choice-dialog"></dialog>
<input id="open-input" type="file" accept=".svg,image/svg+xml" hidden><input id="image-input" type="file" accept="image/*" hidden>`;

export class Editor {
  iframe = document.querySelector<HTMLIFrameElement>('#surface')!;
  interaction = document.querySelector<HTMLDivElement>('#interaction')!;
  overlay = document.querySelector<SVGSVGElement>('#overlay')!;
  doc!: XMLDocument; root!: SVGSVGElement; stage!: HTMLDivElement;
  selection: Element[] = []; scope: SVGElement | null = null;
  camera = { x: 0, y: 0, zoom: 1 }; tool: Tool = 'select'; history = new History();
  gesture: Gesture | null = null; space = false; grid = false;
  preferences: Preferences = { ...defaults }; paintTarget: 'fill'|'stroke' = 'fill';
  appDefaults: Preferences = { ...defaults };
  imageReplacement: Element|null = null;
  handle: NativeHandle | null = null; diskBase = ''; saved = ''; pendingConflict = ''; fileBusy = false;
  pen: SVGPathElement | null = null; penBefore = ''; penDraft: PenDraft|null = null;
  penPointer: Point|null = null; penClosing=false; penResumed=false; penLastClick:Point|null=null;
  textEdit: { node: SVGTextElement; before: string; input: HTMLTextAreaElement; original: string } | null = null;
  pickingStyle = false;
  thumbnails = new Map<string,string>(); frameRevision=0; frameSignature='';
  ui={properties:true,frames:true,previewSize:160,hidden:false,propertyGroups:{} as Record<string,boolean>};
  thumbnailObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting)this.fillThumbnail(entry.target as HTMLImageElement);},{root:document.querySelector('#overview-grid')});
  crop:{before:string; frame:SVGSVGElement; image:SVGImageElement; naturalWidth:number; naturalHeight:number; dirty:boolean}|null=null;
  guide: { axis: 'x' | 'y'; value: number }[] = []; clipboard: string | null = null;
  fill = '#d9d9d9'; stroke = '#222222'; strokeWidth = 1; toastTimer = 0; ready = false;
  committedSource = ''; documentEpoch = 0; recoveryId = crypto.randomUUID(); recoveryTimer = 0;
  openRequest = 0;
  recovery: RecoveryStore | null = null; recoveryProblem = ''; downloaded = false;
  snapCache: { x: number[]; y: number[] } | null = null; paintFrame = 0; pendingMove: PointerEvent | null = null;
  pendingSamples:PointerEvent[]=[];
  alignTarget = 'selection';
  nodeIndex = 0;
  preserveChrome=false; settingsScope:'document'|'app'='document';
  changePath(operation:string) {
    const node=this.selection[0];if(node?.localName!=='path')return;
    this.edit(()=>{const commands=editablePath(node.getAttribute('d')||'');let result=commands;
      if(operation==='add'){result=splitAfter(commands,this.nodeIndex);this.nodeIndex++;}
      if(operation==='delete'){result=removeNode(commands,this.nodeIndex);this.nodeIndex=Math.max(0,this.nodeIndex-1);}
      if(operation==='smooth'||operation==='corner')result=shapeNode(commands,this.nodeIndex,operation==='smooth');
      if(operation==='curve'||operation==='line')result=segmentType(commands,this.nodeIndex,operation==='curve');
      if(operation==='close')result=toggleClosed(commands,this.nodeIndex);
      node.setAttribute('d',encodePath(result));
    });
  }
  gradientControls() {
    if(this.selection.length!==1||this.toolContext())return '';
    if(this.selection[0].localName==='line')this.paintTarget='stroke';
    const gradient=localGradient(this.root,this.selectedPaint());
    const controls=gradient&&simpleGradient(gradient)?`<p class="note">Edits create independent paint for this object.</p>${[...gradient.children].map((stop,index)=>`<div class="fields"><label>Stop ${index+1}<input type="color" aria-label="Gradient stop ${index+1}" data-property="gradient-stop-${index}-color" value="${/^#[\da-f]{6}$/i.test(stop.getAttribute('stop-color')||'')?stop.getAttribute('stop-color'):'#000000'}"></label>${this.input('Opacity','gradient-stop-'+index+'-opacity',Math.round(Number(stop.getAttribute('stop-opacity')||1)*100),'number','min="0" max="100"')}</div>`).join('')}${gradient.localName==='linearGradient'?this.input('Angle','gradient-angle',gradientAngle(gradient),'number'):''}`:gradient?'<p class="note">Inherited or transformed gradient: preserve in SVG source, or explicitly replace below.</p>':'';
    return `<section><label>Paint target<select data-paint-target><option value="fill" ${this.paintTarget==='fill'?'selected':''} ${this.selection[0].localName==='line'?'disabled':''}>Fill</option><option value="stroke" ${this.paintTarget==='stroke'?'selected':''}>Stroke</option></select></label>${controls}<div class="mini-actions"><button data-action="gradient-linear">Linear gradient</button><button data-action="gradient-radial">Radial gradient</button></div></section>`;
  }
  arrange(action: string) {
    const nodes=this.graphics();if(!nodes.length)return;
    const boxes=nodes.map(n=>boundsInRoot(this.root,n));
    const frame=frames(this.root).find(f=>f.id===this.alignTarget);
    const target=frame?viewBox(frame)!:union(boxes)!;
    const deltas=action.startsWith('distribute-')?distributeDeltas(boxes,action.endsWith('horizontal')?'x':'y',target):alignDeltas(boxes,target,action.slice(6) as Alignment);
    this.edit(()=>nodes.forEach((node,i)=>applyRootTransform(node,new DOMMatrix().translate(deltas[i].x,deltas[i].y),localTransform(node),parentMatrix(this.root,node))));
  }
  textLayout(node: Element, spacing?:number) {
    const frame=this.textViewport(node.parentElement);if(!frame||!wrappedText(node))return;
    const style=this.iframe.contentWindow!.getComputedStyle(node),size=parseFloat(style.fontSize)||32;
    const context=document.createElement('canvas').getContext('2d');if(!context)throw new Error('Text measurement is unavailable in this browser.');
    context.font=`${style.fontStyle||'normal'} ${style.fontWeight||'normal'} ${size}px ${style.fontFamily||'Arial'}`;
    const letter=parseFloat(style.letterSpacing)||0;
    return {width:Number(frame.getAttribute('width')),size,spacing:spacing||lineHeight(node,size),align:style.textAnchor||node.getAttribute('text-anchor')||'start',measure:(s:string)=>context.measureText(s).width+Math.max(0,Array.from(s).length-1)*letter};
  }
  reflowText(node: Element, value=readText(node), spacing?:number) {
    const layout=this.textLayout(node,spacing);if(layout)writeNativeText(node,value,layout);
  }
  wrapSelection() {
    const selected=this.selection[0],text=this.textViewport(selected)?.querySelector('text')||selected;
    if(text?.localName!=='text'||!simpleText(text))throw new Error('Wrap simple text only. Styled/path text remains preserved in SVG source.');
    if(wrappedText(text)){this.edit(()=>{const anchor=text.querySelector('tspan tspan')?.getAttribute('x');if(anchor!==null&&anchor!==undefined)text.setAttribute('x',anchor);writeNativeText(text,readText(text));});return;}
    const before=this.source(),value=readText(text);
    try {
      let frame=this.textViewport(selected);
      if(!frame){const b=(text as SVGGraphicsElement).getBBox();frame=element(this.root.ownerDocument,'svg',{x:b.x,y:b.y,width:Math.max(240,Math.ceil(b.width)),height:Math.max(120,Math.ceil(b.height)),overflow:'hidden'});const transform=text.getAttribute('transform');if(transform)frame.setAttribute('transform',transform);text.before(frame);frame.append(text);}
      if(['viewBox','clip-path','mask','filter'].some(k=>frame!.hasAttribute(k))||text.querySelector('[rotate]'))throw new Error('Keep specialized text-frame geometry in SVG source.');
      const size=parseFloat(this.iframe.contentWindow!.getComputedStyle(text).fontSize)||32;
      if((text as SVGElement).style.getPropertyValue('transform')||(!text.hasAttribute('transform')&&!['none',''].includes(this.iframe.contentWindow!.getComputedStyle(text).transform)))throw new Error('Keep transformed text in its existing native structure.');
      text.removeAttribute('transform');text.setAttribute('x','0');text.setAttribute('y',String(size));
      const paragraph=element(text.ownerDocument,'tspan'),span=element(text.ownerDocument,'tspan',{x:0,dy:0});span.textContent=value;paragraph.append(span);
      const records=[...text.children].filter(n=>['title','desc','metadata'].includes(n.localName));text.replaceChildren(...records,paragraph);
      this.reflowText(text,value);this.selection=[frame];this.checkpoint(before);
    }catch(error){this.load(before);throw error;}
  }
  queueMove(event: PointerEvent) {
    this.pendingMove = event;
    if(this.gesture?.kind==='draw'&&this.gesture.node?.localName==='path'){
      const samples=event.getCoalescedEvents?.()||[];this.pendingSamples.push(...(samples.length?samples:[event]));
    }
    if(!this.paintFrame) this.paintFrame=requestAnimationFrame(()=>{this.paintFrame=0;this.flushMove();});
  }
  flushMove() {
    const started=profiling?performance.now():0;
    const event=this.pendingMove,samples=this.pendingSamples;this.pendingMove=null;this.pendingSamples=[];
    if(event)try{
      const g=this.gesture;
      if(samples.length&&g?.kind==='draw'&&g.node?.localName==='path'){
        for(const sample of samples)this.sampleFreehand(g,rootPoint(this.root,{x:sample.clientX,y:sample.clientY}),sample);
        this.paintFreehand(g);this.renderOverlay();
      }else this.move(event);
    }catch(error){this.cancelGesture();this.report(error);}finally{if(profiling)profileMeasure('gp5.pointer-frame',started);}
  }
  constructor() { try { this.recovery = new RecoveryStore(localStorage); } catch { this.recoveryProblem = 'Browser recovery storage is unavailable.'; } }
  get documentName() { return (document.querySelector('#filename') as HTMLInputElement).value.trim() || 'Untitled'; }
  get dirty() { return this.committedSource !== this.saved || !!this.textEdit || !!this.pen || !!this.crop?.dirty; }
  scheduleRecovery() { clearTimeout(this.recoveryTimer); this.recoveryTimer = window.setTimeout(() => this.flushRecovery(), 600); }
  flushRecovery() {
    clearTimeout(this.recoveryTimer);
    try {
      if (!this.recovery) return;
      let source=this.pen?this.source():this.committedSource;
      const draft=this.textEdit;
      if(draft&&draft.input.value!==draft.original){
        const copy=parseSvg(this.source()),indices:number[]=[];let cursor:Node=draft.node;
        while(cursor!==this.root&&cursor.parentNode){indices.unshift([...cursor.parentNode.childNodes].indexOf(cursor as ChildNode));cursor=cursor.parentNode;}
        let target:Node=copy.documentElement;for(const index of indices)target=target.childNodes[index];
        if(target?.nodeType===1){if(draft.input.value.trim())writeNativeText(target as Element,draft.input.value,this.textLayout(draft.node));else target.parentNode?.removeChild(target);}
        source=new XMLSerializer().serializeToString(copy);
      }
      if (source !== this.saved || this.downloaded) this.recovery.write({ id: this.recoveryId, name: this.documentName, source, updatedAt: Date.now() });
      else this.recovery.remove(this.recoveryId);
      this.recoveryProblem = '';
    } catch { this.recoveryProblem = 'Recovery could not be stored. Save your SVG to keep this work.'; }
    this.renderDocumentState();
  }
  renderDocumentState() {
    const state = document.querySelector<HTMLElement>('#save-state'); if (!state) return;
    state.textContent = this.fileBusy ? 'Saving…' : this.pendingConflict ? 'Disk conflict' : this.recoveryProblem ? 'Recovery unavailable' : this.dirty ? 'Unsaved' : this.handle ? 'Saved' : this.downloaded ? 'Download requested' : 'Local';
    state.title = this.recoveryProblem || (this.handle ? 'Connected to a local SVG file' : 'Save a local SVG. Browser recovery is separate from file saving.');
    document.title = 'TaGraphicpad';
  }
  settleEdits() { if (this.gesture) this.cancelGesture(); this.finishText(); this.finishPen(); if (this.crop) this.finishCrop(); }
  cancelGesture() {
    if(this.paintFrame)cancelAnimationFrame(this.paintFrame);this.paintFrame=0;this.pendingMove=null;this.pendingSamples=[];this.snapCache=null;
    if(this.penDraft?.pending){this.penDraft.cancelDrag();this.updatePen();this.render();return;}
    const g = this.gesture; this.gesture = null; this.guide = []; this.space = false;
    if (this.crop) this.finishCrop(true);
    else if (g && !['pan', 'marquee'].includes(g.kind)) this.load(g.before);
    this.render();
  }
  async choose(title: string, message: string, choices: { value: string; label: string }[]): Promise<string> {
    const dialog = document.querySelector<HTMLDialogElement>('#choice-dialog')!;
    dialog.returnValue = 'cancel';
    dialog.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(message)}</p><div class="dialog-footer">${choices.map(c => `<button value="${esc(c.value)}">${esc(c.label)}</button>`).join('')}</div></form>`;
    dialog.showModal(); return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true }));
  }
  async allowReplace() {
    this.settleEdits(); if (!this.dirty) return true;
    const answer = await this.choose('Save your changes?', `Keep changes to ${this.documentName} before continuing.`, [{ value: 'cancel', label: 'Cancel' }, { value: 'discard', label: 'Discard changes' }, { value: 'save', label: 'Save SVG' }]);
    if (answer === 'discard') { this.flushRecovery(); return true; }
    if (answer !== 'save') return false;
    await this.save(); return !this.dirty;
  }
  newRecoveryIdentity() { this.documentEpoch++; this.recoveryId = crypto.randomUUID(); this.downloaded = false;this.alignTarget='selection';this.nodeIndex=0; }
  async showRecovery() {
    const entries = this.recovery?.list() || [];
    if (!entries.length) { this.message('No recovery copies. Unsaved completed edits are kept here when browser storage is available.'); return; }
    const answer = await this.choose('Recover work', 'Recovery copies are local to this browser. Restoring opens a separate unsaved SVG and never writes to the original file.', [{ value: 'cancel', label: 'Cancel' }, ...entries.map(e => ({ value: e.id, label: `${e.name} · ${new Date(e.updatedAt).toLocaleString()}` }))]);
    const entry = entries.find(e => e.id === answer); if (!entry) return;
    const operation=await this.choose(entry.name,'Restore as a separate document, or discard this browser recovery copy.',[{value:'cancel',label:'Cancel'},{value:'discard',label:'Discard recovery copy'},{value:'restore',label:'Restore SVG'}]);
    if(operation==='discard'){this.recovery?.remove(entry.id);this.message('Recovery copy discarded.');return;}
    if(operation!=='restore'||!await this.allowReplace())return;
    parseSvg(entry.source); this.newRecoveryIdentity(); this.load(entry.source); this.handle = null; this.diskBase = ''; this.saved = ''; this.history.clear(); this.pendingConflict = '';
    (document.querySelector('#filename') as HTMLInputElement).value = entry.name; this.fit(); this.scheduleRecovery(); this.render();
  }
  async init() {
    this.iframe.srcdoc = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; frame-src 'none'; style-src 'unsafe-inline' https:; img-src data: blob: https: http:;"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}#stage{position:absolute;transform-origin:0 0;width:1400px;height:900px}#stage>svg{overflow:visible!important}svg{user-select:none}a{cursor:default}</style></head><body><div id="stage"></div></body></html>`;
    await new Promise<void>(resolve => this.iframe.onload = () => resolve());
    this.stage = this.iframe.contentDocument!.querySelector('#stage')!;
    this.iframe.contentDocument!.addEventListener('click', e => e.preventDefault());
    try { this.appDefaults = validatePreferences({ ...defaults, ...JSON.parse(localStorage.getItem('gp5-preferences') || '{}') }); } catch {}
    try{this.ui={...this.ui,...JSON.parse(localStorage.getItem('gp5-ui')||'{}'),hidden:false};}catch{}
    this.preferences={...this.appDefaults};
    this.applyPreferences();
    this.load(demo); this.saved = this.source(); this.ready = true; this.fit(); this.bind();
    this.render();
    if (this.recovery?.list().length) this.message('Recovery copies are available from the top-bar recovery button.');
    setInterval(() => void this.checkDisk(), 1800);
  }
  source() { const start=profiling?performance.now():0;const result=serialize(this.doc,this.root);if(profiling)profileMeasure('gp5.serialize',start);return result; }
  load(source: string) {
    this.snapCache=null;
    const parsed = parseSvg(source);
    this.doc = parsed;this.thumbnails.clear();this.frameRevision++;this.frameSignature='';this.crop=null;
    this.root = this.iframe.contentDocument!.importNode(parsed.documentElement, true) as unknown as SVGSVGElement;
    this.preferences=readPreferences(this.root,this.appDefaults);this.applyPreferences();
    this.stage.replaceChildren(this.root); this.selection = []; this.scope = null; this.pen = null;this.penDraft=null;this.penPointer=null;this.penLastClick=null;this.pendingSamples=[];
    this.stage.style.width = `${unitPx(this.root.getAttribute('width'), 1400)}px`;
    this.stage.style.height = `${unitPx(this.root.getAttribute('height'), 900)}px`;
    this.committedSource = this.source(); this.render();
  }
  checkpoint(before: string, group='') { this.snapCache=null;this.committedSource = this.source(); this.history.record(before, this.committedSource,group); this.thumbnails.clear();this.frameRevision++;this.frameSignature='';this.scheduleRecovery();this.render(); }
  edit(fn: () => void, group='') { const before = this.source(); try { fn(); this.checkpoint(before,group); } catch(error) { this.load(before);throw error; } }
  message(text: string) { const el = document.querySelector<HTMLElement>('#toast')!; el.textContent = text; el.hidden = false; clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => el.hidden = true, 6500); }
  report(error: unknown) { if (error instanceof DOMException && error.name === 'AbortError') return; this.message(error instanceof Error ? error.message : String(error)); }
  get uiAccent() { return this.preferences.theme==='dark' && this.preferences.accent.toLowerCase()==='#333333' ? '#d4d4d4' : this.preferences.accent; }
  applyPreferences() { document.documentElement.dataset.theme=this.preferences.theme;this.iframe.contentDocument!.documentElement.style.background=this.preferences.theme==='dark'?'#181818':'#eeeeee'; document.documentElement.style.setProperty('--accent',this.uiAccent);this.grid=this.preferences.showGrid; }
  preference(key: keyof Preferences,value: string|boolean) {
    this.finishPen();
    if(document.querySelector<HTMLDialogElement>('#preferences-dialog')!.open&&this.settingsScope==='app'){
      this.appDefaults=validatePreferences({...this.appDefaults,[key]:typeof defaults[key]==='number'?Number(value):value});localStorage.setItem('gp5-preferences',JSON.stringify(this.appDefaults));return;
    }
    this.edit(()=>{const next={...this.preferences,[key]:typeof defaults[key]==='number'?Number(value):value};this.preferences=validatePreferences(next as Preferences);writePreferences(this.root,this.preferences);this.applyPreferences();});
  }
  settings() { renderSettings(this); }
  updateGroupButtons() {
    const groups={shape:this.preferences.shapeTool,line:this.preferences.lineTool,draw:this.preferences.drawTool,image:'image-frame'};
    const names:Record<string,string>={rect:'Rectangle · R',ellipse:'Ellipse · O',line:'Line · L',arrow:'Arrow · A',pen:'Pen · P',pencil:'Freehand · B','image-frame':'Image frame'};
    for(const [group,tool]of Object.entries(groups)){const button=document.querySelector<HTMLElement>(`[data-toolgroup="${group}"]`)!;if(button.dataset.action!==`tool:${tool}`){button.dataset.action=`tool:${tool}`;button.innerHTML=icon(tool==='image-frame'?'image':tool);button.title=names[tool]+' · Click again for variants';button.setAttribute('aria-label',button.title);}button.classList.toggle('active',this.tool===tool);}
  }
  toolPopover(group:string,anchor:HTMLElement) {
    if(group==='draw'){this.ui.properties=true;if(this.selection.length&&!this.pen){this.selection=[];this.ui.propertyGroups.drawing=true;}else this.ui.propertyGroups.drawing=!(this.ui.propertyGroups.drawing??true);this.saveUI();return;}
    const popover=document.querySelector<HTMLElement>('#tool-popover')!,tools=group==='shape'?['rect','ellipse']:group==='line'?['line','arrow']:group==='image'?['image-frame','image']:['pen','pencil'];
    const names:Record<string,string>={rect:'Rectangle',ellipse:'Ellipse',line:'Line',arrow:'Arrow',pen:'Pen',pencil:'Freehand','image-frame':'Image frame',image:'Insert image'};
    popover.innerHTML=`<div class="tool-options">${tools.map(tool=>`<button data-variant="${tool}" class="${tool===this.tool?'active':''}">${icon(tool==='image-frame'?'image':tool)}${names[tool]}</button>`).join('')}</div>`;
    const box=anchor.getBoundingClientRect();popover.style.left=`${Math.max(112,Math.min(innerWidth-112,box.x+box.width/2))}px`;popover.style.top=`${box.top-8}px`;popover.hidden=false;
  }
  toolContext() { return !this.selection.length&&!['select','hand','nodes','eraser','picker'].includes(this.tool); }
  styleFor(tool=this.tool) { return {...defaultStyle(tool,this.preferences.font),...this.preferences.toolStyles[tool]}; }
  syncStyle() {const style=this.styleFor();this.fill=style.fill;this.stroke=style.stroke;this.strokeWidth=style.strokeWidth;}
  styleTool(node:Element|undefined=this.selection[0]) {if(this.toolContext())return this.tool;const tag=(this.textViewport(node)?.querySelector('text')||node&&imageNode(node)||node)?.localName;return tag==='text'?'text':tag==='circle'?'ellipse':tag==='image'?'image-frame':tag==='line'?(node?.hasAttribute('marker-end')?'arrow':'line'):tag==='path'?(node?.id.startsWith('pencil')?'pencil':'pen'):tag==='view'?'frame':tag||this.tool;}
  rememberStyle(key:string,value:string,node?:Element) {
    const prop=styleKeys[key];if(!prop)return;const tool=this.styleTool(node), style=this.styleFor(tool as Tool);const parsed=typeof style[prop]==='number'?parseFloat(value):value;if(typeof parsed==='number'&&!Number.isFinite(parsed))return;
    const common=key==='fill'?['rect','ellipse','pen','text']:['stroke','stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','stroke-opacity'].includes(key)?['rect','ellipse','line','arrow','pen','pencil']:key==='fill-opacity'?['rect','ellipse','pen','text']:key==='opacity'?['rect','ellipse','line','arrow','pen','pencil','text','image-frame']:[tool];
    const next={...this.preferences.toolStyles};for(const target of new Set([...common,tool]))next[target]={...next[target],[prop]:parsed};
    this.preferences.toolStyles=next;writePreferences(this.root,this.preferences);this.syncStyle();
  }
  slotControls(key:SlotKey,property:string,current:string|number){
    const values=resolveSlots(key,this.preferences.slots,this.appDefaults.slots),label=slotDefinitions[key].label;
    return `<div class="slot-row" aria-label="${label} slots">${values.map((value,index)=>`<button class="property-slot ${String(value)===String(current)?'active':''}" data-slot-key="${key}" data-slot-property="${property}" data-slot-index="${index}" aria-label="${label} slot ${index+1}: ${esc(String(value))}" title="${esc(String(value))}">${key==='color'?`<span class="slot-colour" style="background:${esc(String(value))}"></span>`:esc(String(value))}${key==='opacity'?'%':''}</button>`).join('')}<button class="slot-edit" data-action="edit-slots:document:${key}" title="Edit ${label.toLowerCase()} slots" aria-label="Edit ${label.toLowerCase()} slots">${icon('settings')}</button></div>`;
  }
  async editSlots(key:SlotKey,scope:'document'|'app'){
    const beforeEpoch=this.documentEpoch,id=this.recoveryId;
    const values=resolveSlots(key,scope==='document'?this.preferences.slots:{},this.appDefaults.slots);
    const result=await this.form(`${slotDefinitions[key].label} slots · ${scope==='app'?'App defaults':'Document settings'}`,values.map((v,i)=>({label:`Slot ${i+1}`,value:String(v),type:key==='color'?'text':'number'})));
    if(!result)return;
    const clean=result.map(value=>validSlotValue(key,value));
    if(clean.some(value=>value===null))throw new Error('Use five valid colours or numbers within this property’s range.');
    if(key==='color'&&clean.some(value=>{const test=document.createElement('span');test.style.color=String(value);return !test.style.color&&value!=='none';}))throw new Error('Use valid CSS colours, for example #3377ee or hsl(215 75% 50%).');
    if(scope==='document'){
      if(beforeEpoch!==this.documentEpoch||id!==this.recoveryId)return;
      this.finishPen();this.edit(()=>{this.preferences.slots={...this.preferences.slots,[key]:clean};writePreferences(this.root,this.preferences);});
    }else{this.appDefaults={...this.appDefaults,slots:{...this.appDefaults.slots,[key]:clean}};localStorage.setItem('gp5-preferences',JSON.stringify(this.appDefaults));this.renderInspector();}
    if(document.querySelector<HTMLDialogElement>('#preferences-dialog')!.open)this.settings();
  }
  selectedPaint() {
    if(this.toolContext())return this.styleFor()[this.paintTarget];
    const values=this.selection.map(selected=>{const node=this.textViewport(selected)?.querySelector('text')||selected;return this.iframe.contentWindow!.getComputedStyle(node).getPropertyValue(this.paintTarget)||node.getAttribute(this.paintTarget)||defaultStyle(this.styleTool(node),this.preferences.font)[this.paintTarget];});
    return values.length>1&&values.some(v=>v!==values[0])?'mixed':values[0]||this[this.paintTarget];
  }
  paintOpacity(target:'fill'|'stroke') {
    if(this.toolContext())return String(Math.round(this.styleFor()[target==='fill'?'fillOpacity':'strokeOpacity']*100));
    const values=this.selection.map(n=>Math.round(Number(this.iframe.contentWindow!.getComputedStyle(this.textViewport(n)?.querySelector('text')||n).getPropertyValue(target+'-opacity')||n.getAttribute(target+'-opacity')||'1')*100));
    return values.some(v=>v!==values[0])?'':String(values[0]??100);
  }
  appearanceControls(image=false) {
    const one=this.selection[0],node=this.textViewport(one)?.querySelector('text')||one,computed=node?this.iframe.contentWindow!.getComputedStyle(node):null,style=this.styleFor();
    const strokeOnly=this.toolContext()&&['line','arrow','pencil'].includes(this.tool)||this.selection.length>0&&this.selection.every(n=>n.localName==='line');
    const previous=this.paintTarget;
    const rows=image?'':((strokeOnly?['stroke']:['fill','stroke']) as ('fill'|'stroke')[]).map(target=>{
      this.paintTarget=target;const value=this.selectedPaint(),hsl=colorHsl(value),rgb=hslRgb(hsl.hue,hsl.saturation,hsl.lightness);
      const formatable=/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)||/^(?:rgb|hsl)\(/i.test(value)&&(value.match(/[-\d.]+/g)||[]).length===3&&!value.includes('/');
      const display=!formatable?value:this.preferences.colorMode==='hsl'?`hsl(${hsl.hue} ${hsl.saturation}% ${hsl.lightness}%)`:this.preferences.colorMode==='hex'?'#'+[rgb.r,rgb.g,rgb.b].map(v=>v.toString(16).padStart(2,'0')).join(''):value;
      const width=computed?parseFloat(computed.strokeWidth||node?.getAttribute('stroke-width')||String(style.strokeWidth)):style.strokeWidth;
      return `<label class="paint-value">${target==='fill'?'Fill colour':'Stroke colour'}<input data-property="${target}" aria-label="${target==='fill'?'Fill colour':'Stroke colour'}" value="${esc(display==='mixed'?'':display)}" placeholder="Mixed"></label>${this.slotControls('color',target,value)}<div class="fields">${this.input(target==='fill'?'Fill opacity %':'Stroke opacity %',target+'-opacity-percent',this.paintOpacity(target),'number','min="0" max="100"')}</div>${target==='stroke'&&value!=='none'?this.input('Stroke width','stroke-width',width,'number','min="0"')+this.slotControls('strokeWidth','stroke-width',width):''}`;
    }).join('');this.paintTarget=previous;
    return `<div class="appearance">${rows}<div class="fields">${this.input('Opacity %','opacity-percent',Math.round((computed?Number(computed.opacity||node?.getAttribute('opacity')||'1'):style.opacity)*100),'number','min="0" max="100"')}</div></div>`;
  }
  saveUI(){localStorage.setItem('gp5-ui',JSON.stringify({...this.ui,hidden:false}));this.render();}
  toggleUI(){this.ui.hidden=!this.ui.hidden;document.querySelector<HTMLElement>('#tool-popover')!.hidden=true;this.interaction.focus();this.render();}
  render() {
    if (!this.root) return;
    this.stage.style.transform = `translate(${this.camera.x}px,${this.camera.y}px) scale(${this.camera.zoom})`;
    document.querySelector('#zoom-label')!.textContent = `${Math.round(this.camera.zoom * 100)}%`;
    this.renderDocumentState();
    document.querySelectorAll('[data-action^="tool:"]').forEach(el => el.classList.toggle('active', el.getAttribute('data-action') === `tool:${this.tool}`));
    document.querySelector('[data-action="grid"]')!.classList.toggle('active', this.grid);
    document.querySelector('[data-action="snap-grid"]')!.classList.toggle('active', this.preferences.snapGrid);
    document.querySelector('[data-action="snap-objects"]')!.classList.toggle('active', this.preferences.snapObjects);
    document.querySelector('[data-action="pick-style"]')!.classList.toggle('active',this.pickingStyle);
    (document.querySelector('[data-action="pick-style"]') as HTMLButtonElement).disabled=!this.graphics().length;
    (document.querySelector('[data-action="undo"]') as HTMLButtonElement).disabled = this.penDraft?!this.penDraft.past.length:!this.history.undoEntries.length;
    (document.querySelector('[data-action="redo"]') as HTMLButtonElement).disabled = this.penDraft?!this.penDraft.future.length:!this.history.redoEntries.length;
    this.interaction.classList.toggle('drawing', !['select','nodes','hand'].includes(this.tool));
    this.interaction.classList.toggle('panning', this.tool === 'hand' || this.space);
    this.interaction.classList.toggle('picking',this.pickingStyle);
    document.querySelector('#app')!.classList.toggle('ui-hidden',this.ui.hidden);
    document.querySelector('#frames-panel')!.classList.toggle('collapsed',!this.ui.frames);
    document.querySelector('[data-action="toggle-properties"]')!.classList.toggle('active',this.ui.properties);
    document.querySelector('[data-action="toggle-frames"]')!.classList.toggle('active',this.ui.frames);
    this.updateGroupButtons();this.renderOverlay();if(!this.preserveChrome){this.renderFrames();this.renderInspector();}
  }
  selectedBox() {
    return union(this.selection.map(e => e.localName === 'view' ? viewBox(e)! : boundsInRoot(this.root, e as SVGGraphicsElement)).filter(Boolean));
  }
  screenBox(box: Box): Box { return union([[box.x,box.y],[box.x+box.width,box.y],[box.x,box.y+box.height],[box.x+box.width,box.y+box.height]].map(([x,y])=>{const p=screenPoint(this.root,{x,y});return {...p,width:0,height:0};}))!; }
  overlayEl(tag: keyof SVGElementTagNameMap, attrs: Record<string, string|number>) { const el = element(document, tag, attrs); this.overlay.append(el); return el; }
  renderOverlay() {
    this.overlay.replaceChildren();if(this.ui.hidden)return;
    this.overlay.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
    if (this.grid) {
      const origin = screenPoint(this.root, { x: 0, y: 0 }), next = screenPoint(this.root, { x: this.preferences.gridSize, y: this.preferences.gridSize });
      let step = Math.abs(next.x-origin.x); while (step < 5) step *= 2;
      const defs = element(document,'defs'), pattern = element(document,'pattern',{id:'editor-grid',width:step,height:step,patternUnits:'userSpaceOnUse',x:origin.x%step,y:origin.y%step});
      pattern.append(element(document,'path',{d:`M${step} 0H0V${step}`,fill:'none',stroke:'#999999','stroke-width':.6})); defs.append(pattern); this.overlay.append(defs);
      this.overlayEl('rect',{x:0,y:0,width:'100%',height:'100%',fill:'url(#editor-grid)',opacity:.65});
    }
    for (const frame of frames(this.root)) {
      const b = this.screenBox(viewBox(frame)!); const active = this.selection.includes(frame);
      this.overlayEl('rect',{x:b.x,y:b.y,width:b.width,height:b.height,fill:'none',stroke:active?this.uiAccent:'#aaaaaa','stroke-width':active?1.5:1,'stroke-dasharray':active?'':'5 4'});
      const label = this.overlayEl('text',{x:b.x,y:b.y-10,fill:active?this.uiAccent:'#777777','font-size':11,'font-family':'Arial,sans-serif'}); label.textContent = nameOf(frame); label.dataset.frame = frame.id;
    }
    for (const guide of this.guide) {
      const p = screenPoint(this.root,{x:guide.value,y:guide.value});
      this.overlayEl('line',{x1:guide.axis==='x'?p.x:0,y1:guide.axis==='y'?p.y:0,x2:guide.axis==='x'?p.x:window.innerWidth,y2:guide.axis==='y'?p.y:window.innerHeight,stroke:this.uiAccent,'stroke-width':1});
    }
    if(this.crop){this.renderCrop();return;}
    if(this.pen&&this.penDraft){this.renderPen();return;}
    if (this.tool === 'nodes' && this.selection.length === 1 && this.selection[0].localName === 'path') this.renderNodes(this.selection[0] as SVGPathElement);
    else if(this.selection.length===1&&this.selection[0].localName==='line'&&!this.gesture?.kind.includes('draw')){const line=this.selection[0] as SVGLineElement,matrix=line.getScreenCTM();if(matrix){for(const endpoint of ['1','2']){const p=new DOMPoint(Number(line.getAttribute('x'+endpoint)||0),Number(line.getAttribute('y'+endpoint)||0)).matrixTransform(matrix);const h=this.overlayEl('circle',{cx:p.x,cy:p.y,r:5,fill:'white',stroke:this.uiAccent,'stroke-width':1.5});h.dataset.endpoint=endpoint;}}}
    else if (this.selection.length && !this.pen && this.gesture?.kind!=='draw' && ['select','nodes'].includes(this.tool)) {
      try {
        const box = this.selectedBox(); if (!box) return; const b = this.screenBox(box);
        this.overlayEl('rect',{x:b.x,y:b.y,width:b.width,height:b.height,fill:'none',stroke:this.uiAccent,'stroke-width':1.3});
        const hs: Record<string, Point> = {nw:{x:b.x,y:b.y},n:{x:b.x+b.width/2,y:b.y},ne:{x:b.x+b.width,y:b.y},e:{x:b.x+b.width,y:b.y+b.height/2},se:{x:b.x+b.width,y:b.y+b.height},s:{x:b.x+b.width/2,y:b.y+b.height},sw:{x:b.x,y:b.y+b.height},w:{x:b.x,y:b.y+b.height/2}};
        for (const [name,p] of Object.entries(hs)) { const handle = this.overlayEl('rect',{x:p.x-3.5,y:p.y-3.5,width:7,height:7,rx:1,fill:'#fff',stroke:this.uiAccent,'stroke-width':1.3}); handle.dataset.handle=name; }
        if (!this.selection.some(e=>e.localName==='view')) { this.overlayEl('line',{x1:b.x+b.width/2,y1:b.y,x2:b.x+b.width/2,y2:b.y-24,stroke:this.uiAccent}); const h=this.overlayEl('circle',{cx:b.x+b.width/2,cy:b.y-24,r:4,fill:'#fff',stroke:this.uiAccent}); h.dataset.handle='rotate'; }
      } catch { /* Non-rendered/imported element is preserved, without a geometry overlay. */ }
    }
    if (this.gesture?.kind==='marquee') { const a=this.gesture.screen, b=this.gesture.point; this.overlayEl('rect',{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y),fill:this.uiAccent,'fill-opacity':.06,stroke:this.uiAccent,'stroke-width':1}); }
  }
  normalizedPath(path: SVGPathElement): PathCommand[] { return editablePath(path.getAttribute('d') || ''); }
  renderNodes(path: SVGPathElement) {
    let commands: PathCommand[]; try { commands=this.normalizedPath(path); } catch { return; }
    const matrix=path.getScreenCTM(); if(!matrix)return;
    let previous: Point={x:0,y:0};
    commands.forEach((c,index)=>{
      if(c.x===undefined||c.y===undefined)return;
      for(const key of ['1','2']) if(c[`x${key}`]!==undefined) {
        const p=new DOMPoint(c[`x${key}`] as number,c[`y${key}`] as number).matrixTransform(matrix);
        const anchor=key==='1'?new DOMPoint(previous.x,previous.y).matrixTransform(matrix):new DOMPoint(c.x,c.y).matrixTransform(matrix);
        this.overlayEl('line',{x1:p.x,y1:p.y,x2:anchor.x,y2:anchor.y,stroke:'#999999','stroke-width':1});
        const h=this.overlayEl('circle',{cx:p.x,cy:p.y,r:3.5,fill:'#fff',stroke:this.uiAccent});h.dataset.node=String(index);h.dataset.key=key;
      }
      const p=new DOMPoint(c.x,c.y).matrixTransform(matrix), h=this.overlayEl('rect',{x:p.x-4,y:p.y-4,width:8,height:8,rx:1,fill:index===this.nodeIndex?this.uiAccent:'#fff',stroke:this.uiAccent,'stroke-width':1.5});h.dataset.node=String(index);h.dataset.key=''; previous={x:c.x,y:c.y};
    });
  }
  fillThumbnail(img:HTMLImageElement){
    const frame=frames(this.root).find(f=>f.id===img.dataset.thumbnail);if(!frame||!document.querySelector<HTMLDialogElement>('#frames-overview')!.open||this.gesture)return;
    const key=`${this.frameRevision}:${frame.id}:${frame.getAttribute('viewBox')}`;
    if(!this.thumbnails.has(key))this.thumbnails.set(key,`data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(exportRoot(this.root,viewBox(frame)!)))}`);
    if(img.getAttribute('src')!==this.thumbnails.get(key))img.src=this.thumbnails.get(key)!;
  }
  renderFrames() {
    if(profiling)profileMeasure('gp5.frames-call',performance.now(),0);
    const fs=frames(this.root); document.querySelector('#frame-count')!.textContent=String(fs.length);
    const signature=JSON.stringify([this.frameRevision,this.selection.map(n=>n.id),fs.map(f=>[f.id,f.getAttribute('viewBox'),nameOf(f)])]);
    if(signature!==this.frameSignature&&!this.gesture){
      this.frameSignature=signature;this.thumbnailObserver.disconnect();
      document.querySelector('#frames-list')!.innerHTML=fs.length?fs.map((f,i)=>{const b=viewBox(f)!,label=`${nameOf(f)} · ${Math.round(b.width)} × ${Math.round(b.height)}`;return `<div class="frame-row ${this.selection.includes(f)?'selected':''}"><button data-frame-select="${esc(f.id)}" aria-label="${esc(label)}" title="${esc(label)}"><b>${esc(nameOf(f))}</b></button><div class="frame-actions"><button data-frame-fit="${esc(f.id)}" aria-label="Fit ${esc(nameOf(f))}" title="Fit frame">${icon('fit')}</button><button data-frame-order="${esc(f.id)}" data-offset="-1" aria-label="Move frame earlier" title="Move earlier" ${i===0?'disabled':''}>${icon('up')}</button><button data-frame-order="${esc(f.id)}" data-offset="1" aria-label="Move frame later" title="Move later" ${i===fs.length-1?'disabled':''}>${icon('down')}</button></div></div>`;}).join(''):'<div class="empty-frames">Draw a frame to create a page.</div>';
      
    }
    const select=document.querySelector<HTMLSelectElement>('#export-region')!,value=select.value;
    select.innerHTML='<option value="document">Document viewport</option><option value="board">All artwork + frames</option>'+fs.map(f=>`<option value="${esc(f.id)}">${esc(nameOf(f))}</option>`).join('');if([...select.options].some(o=>o.value===value))select.value=value;
  }
  pageOverview(){
    const dialog=document.querySelector<HTMLDialogElement>('#frames-overview')!,grid=document.querySelector<HTMLElement>('#overview-grid')!;
    grid.style.setProperty('--preview-size',`${this.ui.previewSize}px`);
    (document.querySelector('#overview-size') as HTMLInputElement).value=String(this.ui.previewSize);
    grid.innerHTML=frames(this.root).map(f=>`<button data-page-open="${esc(f.id)}" title="${esc(nameOf(f))}"><span class="page-preview"><img data-thumbnail="${esc(f.id)}" alt=""></span><span>${esc(nameOf(f))}</span></button>`).join('')||'<p>No frames yet.</p>';
    dialog.showModal();this.thumbnailObserver.disconnect();grid.querySelectorAll<HTMLImageElement>('[data-thumbnail]').forEach(img=>this.thumbnailObserver.observe(img));
  }
  input(label: string, key: string, value: string|number, type='text', extra='') {
    const geometry=['x','y','width','height','frame-width','frame-height'].includes(key);
    if(geometry)extra=extra.replace(/min="[^"]*"/g,'');
    return `<label>${label}<input data-property="${key}" aria-label="${label}" type="${type}" ${type==='number'?`step="${geometry?this.preferences.gridSize:1}"`:''} value="${esc(String(value))}" ${extra}></label>`;
  }

  renderInspector() { if(profiling)profileMeasure('gp5.inspector-call',performance.now(),0);renderProperties(this); }
  fit(box?:Box) {
    const b=box||viewBox(this.root)||{x:0,y:0,width:unitPx(this.root.getAttribute('width'),1400),height:unitPx(this.root.getAttribute('height'),900)};
    this.camera={x:0,y:0,zoom:1};this.stage.style.transform='';
    const sb=this.screenBox(b), framePanel=document.querySelector<HTMLElement>('#frames-panel')!, inspector=document.querySelector<HTMLElement>('#inspector')!;
    const left=framePanel.classList.contains('collapsed')?40:(window.innerWidth<=800?185:230),right=inspector.hidden?40:(window.innerWidth<=800?220:280),top=100,bottom=105;
    const availableW=Math.max(160,window.innerWidth-left-right),availableH=Math.max(160,window.innerHeight-top-bottom);
    const zoom=Math.min(availableW/sb.width,availableH/sb.height);
    this.camera={zoom,x:left+(availableW-sb.width*zoom)/2-sb.x*zoom,y:top+(availableH-sb.height*zoom)/2-sb.y*zoom};this.render();
  }
  imageAt(screen:Point):SVGImageElement|null {
    const painted=this.iframe.contentDocument!.elementsFromPoint(screen.x,screen.y).find(n=>n!==this.root&&this.root.contains(n)&&imageNode(n));if(painted)return imageNode(painted);
    for(const node of Array.from(this.root.querySelectorAll('svg[overflow="hidden"]')).reverse()){
      const frame=imageViewport(node);if(!frame)continue;const matrix=frame.getScreenCTM();if(!matrix)continue;
      const p=new DOMPoint(screen.x,screen.y).matrixTransform(matrix.inverse());if(p.x>=0&&p.y>=0&&p.x<=Number(frame.getAttribute('width'))&&p.y<=Number(frame.getAttribute('height')))return imageNode(frame);
    }return null;
  }
  nearLine(screen:Point,painted:Element|null=null):Element|null {
    for(const line of [...this.root.querySelectorAll('line')].reverse()){
      if(line.closest('defs,clipPath,mask,marker,pattern,symbol')||this.scope&&!this.scope.contains(line))continue;
      if(painted&&(painted===line||painted.contains(line)||!(painted.compareDocumentPosition(line)&4)))continue;
      const style=this.iframe.contentWindow!.getComputedStyle(line);if(style.display==='none'||style.visibility==='hidden'||style.stroke==='none')continue;
      const matrix=line.getScreenCTM();if(!matrix)continue;
      const a=new DOMPoint(Number(line.getAttribute('x1')||0),Number(line.getAttribute('y1')||0)).matrixTransform(matrix),b=new DOMPoint(Number(line.getAttribute('x2')||0),Number(line.getAttribute('y2')||0)).matrixTransform(matrix);
      const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((screen.x-a.x)*dx+(screen.y-a.y)*dy)/length)):0;
      if(Math.hypot(screen.x-a.x-t*dx,screen.y-a.y-t*dy)<=6){let node:Element=line;while(node.parentElement&&(node.parentElement as Element)!==this.root&&(node.parentElement as Element)!==this.scope)node=node.parentElement;return node;}
    }return null;
  }
  hits(screen:Point):Element|null {
    const candidates=this.iframe.contentDocument!.elementsFromPoint(screen.x,screen.y);
    for(let node of candidates) {
      if(node.namespaceURI!==NS||node===this.root||!this.root.contains(node)||this.scope&&!this.scope.contains(node))continue;
      if(node.closest('defs,clipPath,mask,marker,pattern,symbol'))continue;
      while(node.parentElement && (node.parentElement as Element)!==this.root && (node.parentElement as Element)!==this.scope)node=node.parentElement;
      if(node.localName==='svg' && node===this.root)continue;
      return this.nearLine(screen,node)||node;
    }
    const image=this.imageAt(screen);if(image&&(!this.scope||this.scope.contains(image))){let node:Element=image;while(node.parentElement&&(node.parentElement as Element)!==this.root&&(node.parentElement as Element)!==this.scope)node=node.parentElement;return node;}
    return this.nearLine(screen);
  }
  eraseAt(screen:Point){const hit=this.hits(screen);if(hit&&hit.localName!=='view'&&typeof(hit as SVGGraphicsElement).getBBox==='function'){hit.remove();this.selection=this.selection.filter(n=>n!==hit);}}
  async naturalImage(image:SVGImageElement){const source=image.getAttribute('href')||image.getAttributeNS('http://www.w3.org/1999/xlink','href');if(!source)throw new Error('Image source is missing.');const decoded=new Image();decoded.src=source;await decoded.decode();return {width:decoded.naturalWidth,height:decoded.naturalHeight};}
  async beginCrop(node:Element){
    if(this.crop)this.finishCrop();const image=imageNode(node);if(!image)return;
    const computed=this.iframe.contentWindow!.getComputedStyle(image);if(!imageViewport(node)&&['clip-path','mask','filter'].some(k=>!['none',''].includes(computed.getPropertyValue(k))))throw new Error('This image has shared styling or effects. Edit its crop in SVG source.');
    const before=this.source(),size=await this.naturalImage(image);
    if(!image.isConnected)return;
    const frame=imageViewport(node)||wrapImage(image,size.width,size.height);
    this.crop={before,frame,image,naturalWidth:size.width,naturalHeight:size.height,dirty:false};this.selection=[frame];this.tool='select';this.render();
  }
  finishCrop(cancel=false){const crop=this.crop;if(!crop)return;this.crop=null;this.gesture=null;if(cancel||!crop.dirty){const id=crop.frame.id;this.load(crop.before);const node=this.root.querySelector(`[id="${CSS.escape(id)}"]`);this.selection=node?[node]:[];this.render();return;}this.checkpoint(crop.before);}
  renderCrop(){
    const crop=this.crop!,image=crop.image,matrix=image.getScreenCTM()!,box=imageBox(image);
    const points=[[box.x,box.y],[box.x+box.width,box.y],[box.x+box.width,box.y+box.height],[box.x,box.y+box.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(matrix));
    const preview=this.overlayEl('image',{...box,href:image.getAttribute('href')||image.getAttributeNS('http://www.w3.org/1999/xlink','href')||'',preserveAspectRatio:'none',opacity:.25,transform:`matrix(${[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].join(' ')})`});preview.style.pointerEvents='none';
    this.overlayEl('polygon',{points:points.map(p=>`${p.x},${p.y}`).join(' '),fill:'none',stroke:this.uiAccent,'stroke-width':1});
    ['nw','ne','se','sw'].forEach((h,i)=>{const p=points[i],handle=this.overlayEl('rect',{x:p.x-4,y:p.y-4,width:8,height:8,rx:1,fill:'white',stroke:this.uiAccent});handle.dataset.cropHandle=h;});
    const frameBox=this.screenBox(boundsInRoot(this.root,crop.frame));this.overlayEl('rect',{...frameBox,fill:'none',stroke:this.uiAccent,'stroke-dasharray':'4 3'});
  }
  imageFitValue(node:Element){const frame=imageViewport(node),image=imageNode(node);if(!frame||!image)return node.getAttribute('preserveAspectRatio')||'xMidYMid meet';const b=imageBox(image),w=Number(frame.getAttribute('width')),h=Number(frame.getAttribute('height'));for(const fit of ['none','xMidYMid meet','xMidYMid slice']){const candidate=fittedImage(w,h,b.width,b.height,fit);if(['x','y','width','height'].every(k=>Math.abs(b[k as keyof Box]-candidate[k as keyof Box])<.001))return fit;}return 'custom';}
  async fitImage(node:Element,fit:string){const image=imageNode(node);if(!image)return;const frame=imageViewport(node);if(!frame){this.edit(()=>{image.setAttribute('preserveAspectRatio',fit);this.rememberStyle('preserveAspectRatio',fit,image);});return;}
    const crop=this.crop?.frame===frame?this.crop:null,epoch=this.documentEpoch;
    const size=crop?{width:crop.naturalWidth,height:crop.naturalHeight}:await this.naturalImage(image);
    if(!image.isConnected||epoch!==this.documentEpoch||(crop&&crop!==this.crop))return;
    const apply=()=>{setImageBox(image,fittedImage(Number(frame.getAttribute('width')),Number(frame.getAttribute('height')),size.width,size.height,fit));image.setAttribute('preserveAspectRatio','none');this.rememberStyle('preserveAspectRatio',fit,image);};
    if(crop){apply();crop.dirty=true;this.render();}else this.edit(apply);
  }
  graphics() { return this.selection.filter((e):e is SVGGraphicsElement=>e.localName!=='view' && typeof (e as SVGGraphicsElement).getBBox==='function'); }
  textViewport(node: Element|null|undefined): SVGSVGElement|null { if(node?.localName!=='svg')return null;const artwork=Array.from(node.children).filter(n=>!['title','desc','metadata'].includes(n.localName));return artwork.length===1&&artwork[0].localName==='text'?node as SVGSVGElement:null; }
  viewport(node:Element) { return node.localName==='image'||!!this.textViewport(node)||!!imageViewport(node); }
  resizeViewport(node:SVGGraphicsElement, box:Box) {
    const original=localTransform(node), matrix=parentMatrix(this.root,node).multiply(original);
    // A nested text SVG's x/y belong to its parent, not its content coordinate system.
    const a=new DOMPoint(box.x,box.y).matrixTransform(matrix.inverse()),b=new DOMPoint(box.x+box.width,box.y+box.height).matrixTransform(matrix.inverse());
    for(const [k,v] of Object.entries({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.max(1,Math.abs(b.x-a.x)),height:Math.max(1,Math.abs(b.y-a.y))}))node.setAttribute(k,num(v));
    const text=this.textViewport(node)?.querySelector('text');if(text&&!this.gesture)this.reflowText(text);
  }
  toggleTextFrame() {
    const selected=this.selection[0];if(!selected)return;
    this.edit(()=>{
      const viewport=this.textViewport(selected);
      if(viewport){if(['style','class','opacity','filter','mask','clip-path','viewBox'].some(a=>viewport.hasAttribute(a))){throw new Error('This text frame has shared styles or effects. Keep the viewport and edit its SVG source.');}const text=viewport.querySelector('text') as SVGGraphicsElement;viewport.before(text);const transform=localTransform(viewport).translate(Number(viewport.getAttribute('x')||0),Number(viewport.getAttribute('y')||0)).multiply(localTransform(text));text.setAttribute('transform',`matrix(${[transform.a,transform.b,transform.c,transform.d,transform.e,transform.f].map(num).join(' ')})`);viewport.remove();this.selection=[text];return;}
      if(selected.localName!=='text')return;
      const text=selected as SVGTextElement, b=text.getBBox(),frame=element(this.root.ownerDocument,'svg',{id:uid('text-frame'),x:b.x,y:b.y,width:Math.ceil(b.width)||240,height:Math.ceil(b.height)||60,overflow:'hidden'});
      const transform=text.getAttribute('transform');if(transform){frame.setAttribute('transform',transform);text.removeAttribute('transform');}
      text.before(frame);frame.append(text);text.setAttribute('transform',`translate(${-b.x} ${-b.y})`);this.selection=[frame];
    });
  }
  transforms():TransformStart[] { return this.graphics().map(node=>({node,local:localTransform(node),parent:parentMatrix(this.root,node)})); }
  transform(delta:DOMMatrix, starts=this.transforms()) { for(const s of starts)applyRootTransform(s.node,delta,s.local,s.parent); }
  snapped(p:Point, exclude=this.selection):Point {
    this.guide=[]; p=integerPoint(p);
    const matrix=this.root.getScreenCTM()!,tolerance=7/(Math.hypot(matrix.a,matrix.b)||1);
    if(!this.snapCache){const cache={x:[] as number[],y:[] as number[]};
      for(const node of this.preferences.snapObjects?this.root.querySelectorAll('rect,ellipse,circle,line,path,text,image,g,use'):[]){
        if(exclude.some(e=>e===node||e.contains(node)||node.contains(e))||node.closest('defs,clipPath,mask,marker,pattern,symbol'))continue;
        try{const b=boundsInRoot(this.root,node as SVGGraphicsElement);cache.x.push(b.x,b.x+b.width/2,b.x+b.width);cache.y.push(b.y,b.y+b.height/2,b.y+b.height);}catch{}
      }cache.x.sort((a,b)=>a-b);cache.y.sort((a,b)=>a-b);this.snapCache=cache;
    }
    const result={...p};for(const axis of ['x','y'] as const){let value=nearestTarget(this.snapCache[axis],p[axis],tolerance);if(this.preferences.snapGrid){const grid=Math.round(p[axis]/this.preferences.gridSize)*this.preferences.gridSize;if(Math.abs(grid-p[axis])<=tolerance&&(value===null||Math.abs(grid-p[axis])<Math.abs(value-p[axis])))value=grid;}if(value!==null){result[axis]=Math.round(value);this.guide.push({axis,value});}}
    return result;
  }
  down(e:PointerEvent) {
    this.snapCache=null;
    if(e.button!==0&&e.button!==1)return;this.interaction.focus();e.preventDefault();
    const screen={x:e.clientX,y:e.clientY},p=rootPoint(this.root,screen), target=e.target as SVGElement;
    document.querySelector<HTMLElement>('#tool-popover')!.hidden=true;
    const before=this.committedSource;
    const base={point:p,screen,before,camera:{...this.camera}};
    if(this.pickingStyle){const source=this.iframe.contentDocument!.elementsFromPoint(screen.x,screen.y).find(n=>n!==this.root&&this.root.contains(n)&&typeof(n as SVGGraphicsElement).getBBox==='function'&&!n.closest('defs,clipPath,mask,marker,pattern,symbol'));if(source)void this.matchStyle(source).catch(error=>this.report(error));this.pickingStyle=false;this.tool='select';this.render();return;}
    this.interaction.setPointerCapture(e.pointerId);
    if(this.space||this.tool==='hand'||e.button===1){this.gesture={...base,kind:'pan'};return;}
    if(this.crop){
      const image=this.crop.image,b=imageBox(image),q=new DOMPoint(screen.x,screen.y).matrixTransform(image.getScreenCTM()!.inverse());
      const h=target.dataset.cropHandle;
      const screenBox=image.getBoundingClientRect();
      if(!h&&(screen.x<screenBox.left||screen.x>screenBox.right||screen.y<screenBox.top||screen.y>screenBox.bottom)){this.finishCrop();return;}
      this.gesture={...base,point:{x:q.x,y:q.y},kind:h?'crop-scale':'crop-move',handle:h,box:b};return;
    }
    if(this.tool==='eraser'){this.gesture={...base,kind:'erase'};this.eraseAt(screen);this.renderOverlay();return;}
    if(target.dataset.endpoint&&this.selection[0]?.localName==='line'){this.gesture={...base,kind:'endpoint',node:this.selection[0] as SVGLineElement,key:target.dataset.endpoint};return;}
    if(target.dataset.node!==undefined&&this.selection[0]?.localName==='path'){this.nodeIndex=Number(target.dataset.node);this.gesture={...base,kind:'node',node:this.selection[0] as SVGPathElement,pathCommands:this.normalizedPath(this.selection[0] as SVGPathElement),command:this.nodeIndex,key:target.dataset.key||''};this.renderOverlay();return;}
    if(target.dataset.handle && ['select','nodes'].includes(this.tool)){this.gesture={...base,kind:target.dataset.handle==='rotate'?'rotate':'resize',box:this.selectedBox()!,transforms:this.transforms(),frame:this.selection[0]?.localName==='view'?this.selection[0] as SVGViewElement:undefined,handle:target.dataset.handle};return;}
    if(this.tool==='pen'){
      if(e.detail>=2&&this.pen&&this.penLastClick&&Math.hypot(screen.x-this.penLastClick.x,screen.y-this.penLastClick.y)<5){this.finishPen();return;}
      if(this.pen&&this.penDraft&&this.penDraft.anchors.length>1){const a=this.penScreen(this.penDraft.anchors[0].point);if(Math.hypot(screen.x-a.x,screen.y-a.y)<=8){this.finishPen(false,true);return;}}
      this.beginPen(this.snapped(p,this.pen?[this.pen]:[]),e.shiftKey);this.penLastClick=screen;return;
    }
    if(this.tool==='text'){void this.createText(p);return;}
    if(!['select','nodes'].includes(this.tool)){
      const start=this.snapped(p,[]), node=this.createShape(this.tool,start);this.selection=[node];this.gesture={...base,point:start,kind:'draw',node,points:[start],pressures:[e.pointerType==='pen'?e.pressure:.6],lastTime:e.timeStamp};this.render();return;
    }
    const frameId=target.dataset.frame; let hit=frameId?this.root.querySelector(`[id="${CSS.escape(frameId)}"]`):this.hits(screen);
    if(!hit) for(const frame of frames(this.root)){const b=this.screenBox(viewBox(frame)!);const inside=screen.x>=b.x-5&&screen.x<=b.x+b.width+5&&screen.y>=b.y-5&&screen.y<=b.y+b.height+5;const edge=Math.min(Math.abs(screen.x-b.x),Math.abs(screen.x-b.x-b.width),Math.abs(screen.y-b.y),Math.abs(screen.y-b.y-b.height));if(inside&&edge<6){hit=frame;break;}}
    if(this.tool==='nodes'&&hit&&!this.selection.includes(hit)){this.nodeIndex=0;if(hit.localName!=='path')this.tool='select';else try{editablePath(hit.getAttribute('d')||'');}catch(error){this.tool='select';this.report(error);}}
    if(hit){if(hit.localName==='view')this.selection=[hit];else if(e.shiftKey){this.selection=this.selection.includes(hit)?this.selection.filter(n=>n!==hit):[...this.selection.filter(n=>n.localName!=='view'),hit];}else if(!this.selection.includes(hit))this.selection=[hit];
      this.gesture={...base,kind:'move',box:this.selectedBox()!,transforms:this.transforms(),frame:this.selection.length===1&&hit.localName==='view'?hit as SVGViewElement:undefined,copyOnMove:e.altKey&&hit.localName!=='view'};
    }else{if(!e.shiftKey)this.selection=[];this.gesture={...base,kind:'marquee',point:screen};}
    this.render();
  }
  move(e:PointerEvent) {
    if(this.pen&&this.penDraft&&this.tool==='pen'&&!this.gesture){
      const screen={x:e.clientX,y:e.clientY},draft=this.penDraft,last=draft.anchors.at(-1);
      if(draft.pending&&last){
        const anchor=this.penScreen(last.point);if(Math.hypot(screen.x-anchor.x,screen.y-anchor.y)>2)draft.drag(this.penLocal(screen),e.shiftKey,e.altKey);
        this.updatePen();
      }else{
        const root=this.snapped(rootPoint(this.root,screen),[this.pen]);let point=this.penLocal(screenPoint(this.root,root));
        if(e.shiftKey&&last)point=constrainAngle(last.point,point);
        this.penPointer=point;const first=draft.anchors[0];const a=first?this.penScreen(first.point):screen;
        this.penClosing=draft.anchors.length>1&&Math.hypot(screen.x-a.x,screen.y-a.y)<=8;
      }
      this.renderOverlay();return;
    }
    const g=this.gesture;if(!g)return;
    const screen={x:e.clientX,y:e.clientY},p=rootPoint(this.root,screen);g.moved=Math.hypot(screen.x-g.screen.x,screen.y-g.screen.y)>2||g.moved;
    if(g.kind==='pan'){this.camera={...g.camera,x:g.camera.x+screen.x-g.screen.x,y:g.camera.y+screen.y-g.screen.y};this.renderOverlay();this.stage.style.transform=`translate(${this.camera.x}px,${this.camera.y}px) scale(${this.camera.zoom})`;return;}
    if(g.kind==='erase'){const distance=Math.hypot(screen.x-g.screen.x,screen.y-g.screen.y),steps=Math.ceil(distance/4);for(let i=1;i<=steps;i++)this.eraseAt({x:g.screen.x+(screen.x-g.screen.x)*i/steps,y:g.screen.y+(screen.y-g.screen.y)*i/steps});g.screen=screen;this.renderOverlay();return;}
    if(g.kind==='crop-move'||g.kind==='crop-scale'){
      this.crop!.dirty=true;const image=this.crop!.image,q=new DOMPoint(screen.x,screen.y).matrixTransform(image.getScreenCTM()!.inverse()),b=g.box!;
      if(g.kind==='crop-move')setImageBox(image,{...b,x:Math.round(b.x+q.x-g.point.x),y:Math.round(b.y+q.y-g.point.y)});
      else{const west=g.handle!.includes('w'),north=g.handle!.includes('n'),anchor={x:west?b.x+b.width:b.x,y:north?b.y+b.height:b.y};const scale=Math.max(.01,Math.max((west?anchor.x-q.x:q.x-anchor.x)/b.width,(north?anchor.y-q.y:q.y-anchor.y)/b.height));const width=b.width*scale,height=b.height*scale;setImageBox(image,{x:west?anchor.x-width:anchor.x,y:north?anchor.y-height:anchor.y,width,height});}
      this.renderOverlay();return;
    }
    if(g.kind==='marquee'){g.point=screen;this.renderOverlay();return;}
    if(g.kind==='endpoint'){const p=new DOMPoint(screen.x,screen.y).matrixTransform((g.node as SVGGraphicsElement).getScreenCTM()!.inverse());g.node!.setAttribute('x'+g.key,String(Math.round(p.x)));g.node!.setAttribute('y'+g.key,String(Math.round(p.y)));this.renderOverlay();return;}
    if(g.kind==='node'){
      const matrix=(g.node as SVGGraphicsElement).getScreenCTM()!;const local=new DOMPoint(screen.x,screen.y).matrixTransform(matrix.inverse());
      let point={x:local.x,y:local.y};const anchor=g.pathCommands![g.key==='1'?g.command!-1:g.command!];
      if(g.key&&e.shiftKey&&anchor)point=constrainAngle({x:anchor.x!,y:anchor.y!},point);
      const commands=movePathNode(g.pathCommands!,g.command!,point,g.key,e.altKey);
      g.node!.setAttribute('d',encodePath(commands));this.renderOverlay();return;
    }
    if(g.kind==='draw'){this.drawShape(g,g.node?.localName==='path'?p:this.snapped(p),e.shiftKey,e);this.renderOverlay();return;}
    if(g.kind==='move'&&g.moved){if(g.copyOnMove){this.selection=this.graphics().map(n=>{const copy=cloneWithNewIds(n,this.root);n.after(copy);return copy;});g.transforms=this.transforms();g.copyOnMove=false;}const b=g.box!, candidate=this.snapped({x:b.x+p.x-g.point.x,y:b.y+p.y-g.point.y});const dx=candidate.x-b.x,dy=candidate.y-b.y;if(g.frame)setBox(g.frame,{...b,x:b.x+dx,y:b.y+dy});else this.transform(new DOMMatrix().translate(dx,dy),g.transforms);}
    if(g.kind==='resize'){
      const b=g.box!,h=g.handle!,q=this.snapped(p);let x=b.x,y=b.y,w=b.width,hgt=b.height;
      if(h.includes('w')){x=Math.min(q.x,b.x+b.width-.01);w=b.x+b.width-x;}if(h.includes('e'))w=Math.max(.01,q.x-b.x);
      if(h.includes('n')){y=Math.min(q.y,b.y+b.height-.01);hgt=b.y+b.height-y;}if(h.includes('s'))hgt=Math.max(.01,q.y-b.y);
      if(e.shiftKey){const scale=Math.max(w/(b.width||1),hgt/(b.height||1));w=b.width*scale;hgt=b.height*scale;if(h.includes('w'))x=b.x+b.width-w;if(h.includes('n'))y=b.y+b.height-hgt;}
      const box={x:Math.round(x),y:Math.round(y),width:Math.max(1,Math.round(w)),height:Math.max(1,Math.round(hgt))};
      if(g.frame)setBox(g.frame,box);else if(this.selection.length===1&&resizeNativeBox(this.root,this.selection[0] as SVGGraphicsElement,box)){}else if(this.selection.length===1&&this.viewport(this.selection[0]))this.resizeViewport(this.selection[0] as SVGGraphicsElement,box);else this.transform(new DOMMatrix().translate(box.x,box.y).scale(box.width/(b.width||1),box.height/(b.height||1)).translate(-b.x,-b.y),g.transforms);
    }
    if(g.kind==='rotate'){const b=g.box!,center={x:b.x+b.width/2,y:b.y+b.height/2};let angle=(Math.atan2(p.y-center.y,p.x-center.x)-Math.atan2(g.point.y-center.y,g.point.x-center.x))*180/Math.PI;if(e.shiftKey)angle=Math.round(angle/15)*15;this.transform(new DOMMatrix().translate(center.x,center.y).rotate(angle).translate(-center.x,-center.y),g.transforms);}
    this.renderOverlay();
  }
  up(e:PointerEvent) {
    this.flushMove();
    if(this.penDraft?.pending){this.move(e);this.penDraft.commit();this.penPointer=null;this.guide=[];this.render();this.scheduleRecovery();return;}
    const g=this.gesture;if(!g)return;
    if(g.kind==='draw'&&g.node?.localName==='path'){this.sampleFreehand(g,rootPoint(this.root,{x:e.clientX,y:e.clientY}),e,true);this.paintFreehand(g);}
    if(g.kind==='marquee'){
      const x=Math.min(g.screen.x,e.clientX),y=Math.min(g.screen.y,e.clientY),right=Math.max(g.screen.x,e.clientX),bottom=Math.max(g.screen.y,e.clientY);
      const scope=this.scope||this.root;for(const node of scope.children){if(typeof(node as SVGGraphicsElement).getBBox!=='function'||['defs','view','title','desc','style','script'].includes(node.localName))continue;const b=node.getBoundingClientRect();if(b.left>=x&&b.top>=y&&b.right<=right&&b.bottom<=bottom&&!this.selection.includes(node))this.selection.push(node);}
    }
    if(g.kind==='draw'){if(!g.moved&&!['view','image'].includes(g.node?.localName||'')){g.node?.remove();this.selection=[];}else{if(this.preferences.returnToSelect)this.tool='select';}}
    this.gesture=null;this.guide=[];if(g.kind==='resize'){for(const n of this.selection){const t=this.textViewport(n)?.querySelector('text');if(t)this.reflowText(t);}}if(g.kind.startsWith('crop-'))this.render();else if(g.kind!=='pan'&&g.kind!=='marquee')this.checkpoint(g.before);else this.render();
  }
  createShape(tool:Tool,p:Point):SVGElement {
    this.syncStyle();const style=this.styleFor();
    const attrs={id:uid(tool),fill:style.fill,stroke:style.stroke,'stroke-width':style.strokeWidth,'stroke-linecap':style.lineCap,'stroke-linejoin':style.lineJoin,'stroke-dasharray':style.dash,opacity:style.opacity,'fill-opacity':style.fillOpacity,'stroke-opacity':style.strokeOpacity};let node:SVGElement;
    if(tool==='frame')return addFrame(this.root,{...p,width:style.width,height:style.height},`Frame ${frames(this.root).length+1}`);
    if(tool==='image-frame')node=element(this.root.ownerDocument,'image',{id:uid('image-frame'),x:p.x,y:p.y,width:style.width,height:style.height,opacity:style.opacity,href:placeholder,preserveAspectRatio:style.fit,overflow:'hidden'});
    else if(tool==='ellipse')node=element(this.root.ownerDocument,'ellipse',{...attrs,cx:p.x,cy:p.y,rx:0,ry:0});
    else if(tool==='line'||tool==='arrow'){
      node=element(this.root.ownerDocument,'line',{...attrs,fill:'none',x1:p.x,y1:p.y,x2:p.x,y2:p.y});
      if(tool==='arrow'){
        let defs=Array.from(this.root.children).find(e=>e.localName==='defs');if(!defs){defs=element(this.root.ownerDocument,'defs');this.root.prepend(defs);}
        const marker=element(this.root.ownerDocument,'marker',{id:uid('arrowhead'),viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:7,markerHeight:7,orient:'auto-start-reverse'});marker.append(element(this.root.ownerDocument,'path',{d:'M0 0L10 5L0 10z',fill:this.stroke}));defs.append(marker);node.setAttribute('marker-end',`url(#${marker.id})`);
      }
    }else if(tool==='pencil')node=element(this.root.ownerDocument,'path',{...attrs,'fill-opacity':style.pressure?style.strokeOpacity:style.fillOpacity,fill:style.pressure?style.stroke:'none',stroke:style.pressure?'none':style.stroke,'stroke-linecap':style.lineCap,'stroke-linejoin':style.lineJoin,d:`M${num(p.x)} ${num(p.y)}`});
    else node=element(this.root.ownerDocument,'rect',{...attrs,x:p.x,y:p.y,width:0,height:0,rx:style.radius});
    this.appendArtwork(node);return node;
  }
  drawShape(g:Gesture,p:Point,shift:boolean,event?:PointerEvent) {
    const start=g.point,node=g.node!;let dx=p.x-start.x,dy=p.y-start.y;if(shift&&['rect','ellipse','view'].includes(node.localName)){const size=Math.max(Math.abs(dx),Math.abs(dy));dx=Math.sign(dx||1)*size;dy=Math.sign(dy||1)*size;}
    const b={x:Math.min(start.x,start.x+dx),y:Math.min(start.y,start.y+dy),width:Math.abs(dx),height:Math.abs(dy)};
    if(node.localName==='view')setBox(node,{...b,width:Math.max(1,b.width),height:Math.max(1,b.height)});
    else if(node.localName==='rect'||node.localName==='image')for(const [k,v]of Object.entries(b))node.setAttribute(k,num(Math.max(k==='width'||k==='height'?1:-Infinity,v)));
    else if(node.localName==='ellipse')for(const[k,v]of Object.entries({cx:b.x+b.width/2,cy:b.y+b.height/2,rx:b.width/2,ry:b.height/2}))node.setAttribute(k,num(v));
    else if(node.localName==='line'){if(shift){const angle=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4),len=Math.hypot(dx,dy);dx=Math.cos(angle)*len;dy=Math.sin(angle)*len;}node.setAttribute('x2',num(start.x+dx));node.setAttribute('y2',num(start.y+dy));}
    else if(node.localName==='path'){this.sampleFreehand(g,p,event);this.paintFreehand(g);}
  }
  sampleFreehand(g:Gesture,p:Point,event?:PointerEvent,final=false){
    const distance=Math.hypot(p.x-g.points!.at(-1)!.x,p.y-g.points!.at(-1)!.y);
    if(distance<=(final ? .001 : .5/this.camera.zoom))return;
    g.points!.push(p);g.moved=true;
    const previous=g.pressures!.at(-1)!;
    g.pressures!.push(event?.pointerType==='pen'?(final?previous:event.pressure):simulatedPressure(distance,(event?.timeStamp||0)-(g.lastTime||0),previous));g.lastTime=event?.timeStamp;
  }
  paintFreehand(g:Gesture){
    const style=this.styleFor('pencil');
    // Use the same fitting pipeline for preview and release; release only adds the final sample.
    g.node!.setAttribute('d',style.pressure?pressureOutline(g.points!,g.pressures!,style.strokeWidth,this.preferences.smoothing):smoothPath(simplifyStroke(g.points!,.5/this.camera.zoom),this.preferences.smoothing));
  }
  penLocal(screen:Point):Point {const m=this.pen!.getScreenCTM()!.inverse(),p=new DOMPoint(screen.x,screen.y).matrixTransform(m);return {x:p.x,y:p.y};}
  penScreen(point:Point):Point {return new DOMPoint(point.x,point.y).matrixTransform(this.pen!.getScreenCTM()!);}
  beginPen(p:Point,shift=false) {
    if(!this.pen){this.penBefore=this.source();const style=this.styleFor('pen');this.pen=element(this.root.ownerDocument,'path',{id:uid('path'),fill:style.fill,stroke:style.stroke,'stroke-width':style.strokeWidth,'stroke-linecap':style.lineCap,'stroke-linejoin':style.lineJoin,'stroke-dasharray':style.dash,opacity:style.opacity,'fill-opacity':style.fillOpacity,'stroke-opacity':style.strokeOpacity});this.appendArtwork(this.pen);this.penDraft=new PenDraft();this.penResumed=false;}
    let point=this.penLocal(screenPoint(this.root,p));
    const last=this.penDraft!.anchors.at(-1);
    if(shift&&last)point=constrainAngle(last.point,point);
    if(last&&Math.hypot(point.x-last.point.x,point.y-last.point.y)<.001)return;
    this.penDraft!.begin(point);this.penClosing=false;this.penPointer=null;this.updatePen();this.selection=[this.pen];this.render();
  }
  resumePen(reverse=false){
    const node=this.selection[0];if(node?.localName!=='path')return;
    if(node.querySelector('animate,animateMotion,animateTransform,set'))throw new Error('Keep animated paths in SVG source.');
    const anchors=pathAnchors(node.getAttribute('d')||'',reverse);
    this.penBefore=this.source();this.pen=node as SVGPathElement;this.penDraft=new PenDraft(anchors,reverse);this.penResumed=true;this.penPointer=null;this.penClosing=false;this.penLastClick=null;this.tool='pen';this.paintTarget='stroke';this.render();
  }
  updatePen(){if(this.pen&&this.penDraft)this.pen.setAttribute('d',this.penDraft.pathData());}
  finishPen(cancel=false,closed=false) {
    if(!this.pen)return;
    const before=this.penBefore,node=this.pen,draft=this.penDraft;
    if(draft?.pending)draft.commit();
    if(!cancel&&draft&&draft.anchors.length>1)node.setAttribute('d',draft.pathData(closed));
    else if(!this.penResumed)node.remove();
    this.pen=null;this.penDraft=null;this.penPointer=null;this.penLastClick=null;this.penClosing=false;this.guide=[];
    if(cancel){this.load(before);this.scheduleRecovery();return;}
    this.selection=node.isConnected?[node]:[];if(this.preferences.returnToSelect)this.tool='select';this.checkpoint(before);
  }
  renderPen(){
    const draft=this.penDraft!,matrix=this.pen!.getScreenCTM()!;
    if(this.penPointer&&!draft.pending){const preview=this.overlayEl('path',{d:draft.pathData(this.penClosing,this.penClosing?undefined:this.penPointer),fill:'none',stroke:this.uiAccent,'stroke-width':1,'stroke-dasharray':'4 4','vector-effect':'non-scaling-stroke',transform:`matrix(${[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].join(' ')})`});preview.dataset.penPreview='';}
    draft.anchors.forEach((a,index)=>{
      const p=this.penScreen(a.point);
      for(const handle of [a.incoming,a.outgoing])if(handle){const h=this.penScreen(handle);this.overlayEl('line',{x1:p.x,y1:p.y,x2:h.x,y2:h.y,stroke:this.uiAccent,'stroke-width':1});this.overlayEl('circle',{cx:h.x,cy:h.y,r:3.5,fill:'#fff',stroke:this.uiAccent});}
      this.overlayEl('rect',{x:p.x-3.5,y:p.y-3.5,width:7,height:7,rx:1,fill:index===draft.anchors.length-1?this.uiAccent:'#fff',stroke:this.uiAccent,'stroke-width':1.5});
      if(index===0&&draft.anchors.length>1)this.overlayEl('circle',{cx:p.x,cy:p.y,r:8,fill:'none',stroke:this.uiAccent,opacity:this.penClosing?1:.4,'stroke-width':this.penClosing?2:1});
    });
  }
  async form(title:string,fields:{label:string;value:string;type?:string}[]):Promise<string[]|null> {
    const dialog=document.querySelector<HTMLDialogElement>('#form-dialog')!;document.querySelector('#form-title')!.textContent=title;
    document.querySelector('#form-content')!.innerHTML=fields.map((f,i)=>`<label>${esc(f.label)}${f.type==='textarea'?`<textarea name="field-${i}" rows="6">${esc(f.value)}</textarea>`:`<input name="field-${i}" type="${f.type==='number'?'number':'text'}" step="any" value="${esc(f.value)}" required>`}</label>`).join('');dialog.showModal();
    return await new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='ok'?fields.map((_,i)=>(dialog.querySelector(`[name="field-${i}"]`) as HTMLInputElement).value):null),{once:true}));
  }
  appendArtwork(node:SVGElement) { (this.scope||this.root).append(node); if(this.scope){const parent=parentMatrix(this.root,node as SVGGraphicsElement).inverse();node.setAttribute('transform',`matrix(${[parent.a,parent.b,parent.c,parent.d,parent.e,parent.f].map(num).join(' ')})`);} }
  async createText(p:Point) {const style=this.styleFor('text');const before=this.source(),t=element(this.root.ownerDocument,'text',{id:uid('text'),x:Math.round(p.x),y:Math.round(p.y),'font-size':style.fontSize,'font-family':style.fontFamily,'font-weight':style.fontWeight,'font-style':style.fontStyle,'letter-spacing':style.letterSpacing,'text-anchor':style.textAnchor,fill:style.fill,stroke:style.stroke,'stroke-width':style.strokeWidth,opacity:style.opacity,'fill-opacity':style.fillOpacity,'stroke-opacity':style.strokeOpacity});this.appendArtwork(t);this.selection=[t];if(this.preferences.returnToSelect)this.tool='select';this.beginText(t,before);}
  writeText(t:Element,text:string) {if(wrappedText(t))this.reflowText(t,text);else{const size=parseFloat(this.iframe.contentWindow!.getComputedStyle(t).fontSize)||32,spacing=t.querySelector('tspan')?lineHeight(t,size):this.styleFor('text').lineHeight;writeNativeText(t,text);t.querySelectorAll('tspan[dy]:not([dy="0"])').forEach(span=>span.setAttribute('dy',`${spacing}em`));}}
  async editText() {const selected=this.selection[0], t=this.textViewport(selected)?.querySelector('text')||selected;if(t?.localName!=='text')return;this.beginText(t as SVGTextElement,this.source());}
  beginText(node:SVGTextElement,before:string) {
    if(this.textEdit)this.finishText();
    if(!simpleText(node)){this.message('This text has path or per-span styling. Edit its SVG source to keep that structure intact.');return;}
    const original=readText(node);
    const input=document.createElement('textarea');input.className='inline-text';input.setAttribute('aria-label','Edit text on canvas');input.value=original;
    let box:DOMRect;try{box=node.getBoundingClientRect();}catch{box=new DOMRect(300,300,240,50);}
    const p=screenPoint(this.root,{x:Number(node.getAttribute('x')||0),y:Number(node.getAttribute('y')||0)});
    const computed=this.iframe.contentWindow!.getComputedStyle(node),size=Math.max(12,parseFloat(computed.fontSize)*Math.abs(node.getScreenCTM()!.a));
    input.style.cssText=`left:${box.width?box.left:p.x}px;top:${box.height?box.top:p.y-size}px;width:${Math.max(240,box.width+30)}px;min-height:${Math.max(48,box.height+16)}px;font-size:${size}px;font-family:${computed.fontFamily};color:${computed.fill};`;
    document.querySelector('#app')!.append(input);this.textEdit={node,before,input,original};
    input.addEventListener('input',()=>{input.style.height='auto';input.style.height=`${input.scrollHeight}px`;this.scheduleRecovery();});
    input.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();this.finishText(true);}else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();this.finishText();}});
    input.addEventListener('blur',e=>{
      // Keep the control receiving this click mounted until its click/change runs.
      this.preserveChrome=!!(e.relatedTarget as Element|null)?.closest?.('.floating');
      try{this.finishText();}finally{this.preserveChrome=false;}
    });input.focus();input.select();
  }
  finishText(cancel=false) {
    const edit=this.textEdit;if(!edit)return;this.textEdit=null;const value=edit.input.value;edit.input.remove();
    if(cancel){this.load(edit.before);this.scheduleRecovery();return;}
    if(value!==edit.original)this.writeText(edit.node,value);
    if(!value.trim())edit.node.remove();this.selection=edit.node.isConnected?[this.textViewport(edit.node.parentElement)||edit.node]:[];this.checkpoint(edit.before);
  }
  async insertImage(file:File,p?:Point) {
    const epoch=this.documentEpoch;
    const screen=p?screenPoint(this.root,p):null;
    const hit=screen?this.imageAt(screen):this.imageReplacement;this.imageReplacement=null;
    const replacement=hit?imageNode(hit):null;const replacementFrame=replacement&&imageViewport(replacement.parentElement);
    const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);});
    const image=new Image();image.src=data;await image.decode();const w=Math.min(480,image.naturalWidth),h=w*image.naturalHeight/image.naturalWidth;
    if(epoch!==this.documentEpoch || (replacement && !replacement.isConnected))return;
    p||=rootPoint(this.root,{x:window.innerWidth/2,y:window.innerHeight/2});
    this.edit(()=>{if(replacement){replacement.setAttribute('href',data);replacement.removeAttributeNS('http://www.w3.org/1999/xlink','href');replacement.setAttribute('overflow','hidden');this.selection=[replacementFrame||replacement];this.tool='select';return;}const node=element(this.root.ownerDocument,'image',{id:uid('image'),x:Math.round(p!.x-w/2),y:Math.round(p!.y-h/2),width:Math.round(w),height:Math.round(h),href:data,preserveAspectRatio:this.styleFor('image-frame').fit,opacity:this.styleFor('image-frame').opacity,overflow:'hidden'});setName(node,file.name);this.appendArtwork(node);this.selection=[node];this.tool='select';});
  }
  property(key:string,value:string) {
    this.finishPen();
    if(key.startsWith('gradient-')){const node=this.textViewport(this.selection[0])?.querySelector('text')||this.selection[0];if(node)this.edit(()=>editGradient(this.root,node,this.paintTarget,this.selectedPaint(),key.slice(9),value));return;}
    if(key==='align-target'){this.alignTarget=value;return;}
    if(key==='frame-preset'){const size=framePresets[value],node=this.selection[0];if(size)this.edit(()=>{if(node?.localName==='view')setBox(node,{...viewBox(node)!,width:size[0],height:size[1]});this.rememberStyle('frame-width',String(size[0]),node);this.rememberStyle('frame-height',String(size[1]),node);});return;}
    if(key==='text-line-height'){const t=this.textViewport(this.selection[0])?.querySelector('text')||(this.selection[0]?.localName==='text'?this.selection[0]:null),spacing=Math.max(.5,Math.min(4,Number(value)/100));this.edit(()=>{if(t){if(wrappedText(t))this.reflowText(t,readText(t),spacing);else{if(!simpleText(t))throw new Error('Edit styled text spacing in SVG source.');t.querySelectorAll('tspan[dy]:not([dy="0"])').forEach(span=>span.setAttribute('dy',`${spacing}em`));}}this.rememberStyle(key,String(spacing),t||undefined);});return;}
    if(key==='preserveAspectRatio'&&!this.toolContext()&&this.selection[0]&&imageNode(this.selection[0])){void this.fitImage(this.selection[0],value).catch(error=>this.report(error));return;}
    if(key==='paint-value'){this.property(this.paintTarget,value);return;}
    if(key.startsWith('rgb-')){const hsl=colorHsl(this.selectedPaint()),rgb=hslRgb(hsl.hue,hsl.saturation,hsl.lightness);rgb[key.slice(4) as keyof typeof rgb]=Number(value);this.property(this.paintTarget,`rgb(${rgb.r} ${rgb.g} ${rgb.b})`);return;}
    if(key.startsWith('paint-')){const hsl=colorHsl(this.selectedPaint());hsl[key.slice(6) as keyof typeof hsl]=Number(value);this.property(this.paintTarget,`hsl(${hsl.hue} ${hsl.saturation}% ${hsl.lightness}%)`);return;}
    if(key==='document-name'){(document.querySelector('#filename') as HTMLInputElement).value=value;this.edit(()=>setName(this.root,value));return;}
    if(key==='grid-size'||key.startsWith('palette-')){this.preference((key==='grid-size'?'gridSize':key.slice(8)) as keyof Preferences,value);return;}
    if(key==='rx'){this.edit(()=>{for(const node of this.selection)if(node.localName==='rect'){node.setAttribute('rx',String(Math.max(0,Number(value))));node.setAttribute('ry',String(Math.max(0,Number(value))));}this.rememberStyle(key,value);});return;}
    if(['opacity-percent','fill-opacity-percent','stroke-opacity-percent'].includes(key)){key=key.slice(0,-8);value=String(Math.max(0,Math.min(100,Number(value)))/100);}
    if(this.toolContext()&&styleKeys[key]){this.edit(()=>this.rememberStyle(key,value));return;}
    if(key.startsWith('doc-')){
      const b=viewBox(this.root)||{x:0,y:0,width:1400,height:900};const field=key.slice(4);
      this.edit(()=>{if(field.startsWith('physical-')){if(!/^\d+(\.\d+)?(px|mm|cm|in|pt|pc)?$/.test(value)||parseFloat(value)<=0)throw new Error('Use a positive physical size, for example 210mm.');this.root.setAttribute(field.slice(9),value);}else{const n=Number(value);if(!Number.isFinite(n)||(['width','height'].includes(field)&&n<=0))throw new Error('Use a finite positive dimension.');setBox(this.root,{...b,[field]:n});}});return;
    }
    this.edit(()=>{
      const node=this.selection[0];if(!node)return;
      if(key==='name'){setName(node,value);return;}
      if(['x','y','width','height','rotate'].includes(key)){
        const n=Math.round(Number(value)),b=this.selectedBox()!;if(!Number.isFinite(n)||(['width','height'].includes(key)&&n<=0))throw new Error('Use a valid dimension.');
        if(node.localName==='view'){setBox(node,{...b,[key]:n});return;}
        if(this.selection.length===1&&['x','y','width','height'].includes(key)&&resizeNativeBox(this.root,node as SVGGraphicsElement,{...b,[key]:n}))return;
        if(this.selection.length===1&&this.viewport(node)&&['x','y','width','height'].includes(key)){this.resizeViewport(node as SVGGraphicsElement,{...b,[key]:n});return;}
        let delta=new DOMMatrix();if(key==='x'||key==='y')delta.translateSelf(key==='x'?n-b.x:0,key==='y'?n-b.y:0);
        else if(key==='rotate')delta.translateSelf(b.x+b.width/2,b.y+b.height/2).rotateSelf(n).translateSelf(-b.x-b.width/2,-b.y-b.height/2);
        else delta.translateSelf(b.x,b.y).scaleSelf(key==='width'?n/(b.width||1):1,key==='height'?n/(b.height||1):1).translateSelf(-b.x,-b.y);
        this.transform(delta);return;
      }
      for(let el of this.selection){if(this.textViewport(el)&&['font-size','font-family','font-weight','font-style','text-anchor','letter-spacing','fill','stroke','stroke-width','fill-opacity','stroke-opacity'].includes(key))el=el.querySelector('text')!;const spacing=wrappedText(el)?lineHeight(el,parseFloat(this.iframe.contentWindow!.getComputedStyle(el).fontSize)||32):undefined;el.setAttribute(key,value);if(['fill','stroke','stroke-width','fill-opacity','stroke-opacity','opacity','font-size','font-family','font-weight','font-style','text-anchor','letter-spacing','stroke-linecap','stroke-linejoin','stroke-dasharray'].includes(key))(el as SVGElement).style.setProperty(key,value);if(key==='stroke')this.arrowPaint(el,value);if(['font-size','font-family','font-weight','font-style','text-anchor','letter-spacing'].includes(key))this.reflowText(el,readText(el),spacing);}
      if(this.selection.length)for(const selected of this.selection)this.rememberStyle(key,value,this.textViewport(selected)?.querySelector('text')||selected);else this.rememberStyle(key,value,node);
    });
  }
  async matchStyle(source:Element) {
    const node=this.textViewport(source)?.querySelector('text')||imageNode(source)||source,computed=this.iframe.contentWindow!.getComputedStyle(node);
    const values:Record<string,string>={};for(const key of ['fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','fill-opacity','stroke-opacity','opacity','font-family','font-size','font-weight','font-style','letter-spacing','text-anchor'])values[key]=computed.getPropertyValue(key);
    if(imageViewport(source))values.opacity=this.iframe.contentWindow!.getComputedStyle(source).opacity;
    if(node.localName==='image'){const fit=this.imageFitValue(source);if(fit!=='custom')values.preserveAspectRatio=fit;}
    const targets=this.graphics(),sizes=new Map<Element,{width:number;height:number}>();
    if(values.preserveAspectRatio)await Promise.all(targets.filter(n=>imageViewport(n)).map(async n=>sizes.set(n,await this.naturalImage(imageNode(n)!))));
    if(targets.some(n=>!this.root.contains(n)))return;
    this.edit(()=>{for(const selected of targets){const target=this.textViewport(selected)?.querySelector('text')||imageNode(selected)||selected;
      for(const [key,value]of Object.entries(matchedProperties(target.localName,node.localName,values))){
        if(key==='preserveAspectRatio'&&imageViewport(selected)){const size=sizes.get(selected)!;setImageBox(target,fittedImage(Number(selected.getAttribute('width')),Number(selected.getAttribute('height')),size.width,size.height,value));target.setAttribute('preserveAspectRatio','none');}
        else{const paintNode=key==='opacity'&&imageViewport(selected)?selected:target;paintNode.setAttribute(key,value);if(key!=='preserveAspectRatio')(paintNode as SVGElement).style.setProperty(key,value);if(key==='stroke')this.arrowPaint(target,value);}
        this.rememberStyle(key,value,target);
      }
    }});
  }
  arrowPaint(node:Element,color:string) {
    const id=node.getAttribute('marker-end')?.match(/#([^)'"\s]+)/)?.[1];if(!id?.startsWith('arrowhead-'))return;
    const marker=this.root.querySelector(`marker[id="${CSS.escape(id)}"]`);if(!marker)return;
    const copy=cloneWithNewIds(marker,this.root);copy.querySelectorAll('path').forEach(p=>p.setAttribute('fill',color));marker.after(copy);node.setAttribute('marker-end',`url(#${copy.id})`);
  }
  async openFile(file?:File) {
    const request=++this.openRequest,epoch=this.documentEpoch;
    if(this.fileBusy || !await this.allowReplace() || request!==this.openRequest || epoch!==this.documentEpoch) return;
    const startingSource=this.committedSource;
    let handle:NativeHandle|null=null;
    if(!file){const picker=(window as any).showOpenFilePicker;if(!picker){document.querySelector<HTMLInputElement>('#open-input')!.click();return;}[handle]=await picker({types:[{description:'SVG artwork',accept:{'image/svg+xml':['.svg']}}]});file=await handle!.getFile();}
    const source=await file!.text();parseSvg(source);
    if(request!==this.openRequest||epoch!==this.documentEpoch)return;
    if((this.committedSource!==startingSource||this.textEdit||this.pen||this.crop||this.gesture)&&!await this.allowReplace())return;
    if(request!==this.openRequest||epoch!==this.documentEpoch)return;
    this.flushRecovery();this.newRecoveryIdentity();this.load(source);this.handle=handle;this.diskBase=source;this.saved=this.committedSource;this.history.clear();this.pendingConflict='';document.querySelector<HTMLElement>('#conflict')!.hidden=true;(document.querySelector('#filename') as HTMLInputElement).value=file!.name.replace(/\.svg$/i,'');this.fit();const notes=diagnostics(this.root);if(notes.length)this.message(notes.join(' '));this.render();
  }
  async save(as=false) {
    if(this.fileBusy)return;this.settleEdits();const source=this.source(),name=this.documentName;this.committedSource=source;this.fileBusy=true;this.renderDocumentState();
    try{
      let handle=this.handle;
      if(as||!handle){const picker=(window as any).showSaveFilePicker;if(!picker){download(new Blob([source],{type:'image/svg+xml'}),`${name.replace(/\.svg$/i,'')}.svg`);this.saved=source;this.downloaded=true;this.message('SVG download requested. Check your browser downloads.');this.flushRecovery();return;}handle=await picker({suggestedName:`${name.replace(/\.svg$/i,'')}.svg`,types:[{description:'SVG artwork',accept:{'image/svg+xml':['.svg']}}]});}
      if(handle===this.handle){const disk=await(await handle!.getFile()).text();if(externalChange(disk,this.diskBase,source)!=='none'){this.pendingConflict=disk;document.querySelector<HTMLElement>('#conflict')!.hidden=false;this.message('Save paused: the file changed on disk. Reload it or save your local artwork as a copy.');return;}}
      try{await writeSvgFile(handle!,source,handle===this.handle?this.diskBase:undefined);}catch(error){if(error instanceof SvgFileConflict){this.pendingConflict=error.disk;document.querySelector<HTMLElement>('#conflict')!.hidden=false;this.message(error.message);return;}throw error;}this.handle=handle;if(handle!.name)(document.querySelector('#filename') as HTMLInputElement).value=handle!.name.replace(/\.svg$/i,'');this.diskBase=source;this.saved=source;this.pendingConflict='';document.querySelector<HTMLElement>('#conflict')!.hidden=true;this.message('SVG saved.');this.render();
    }finally{this.fileBusy=false;this.flushRecovery();this.renderDocumentState();}
  }
  async checkDisk() {
    if(!this.handle||this.fileBusy||this.gesture||this.pen||this.crop||this.textEdit||document.querySelector('dialog[open]'))return;
    this.fileBusy=true;try{const disk=await(await this.handle.getFile()).text();const local=this.source();const action=externalChange(disk,this.diskBase,local===this.saved?this.diskBase:local);if(action==='reload'){parseSvg(disk);this.load(disk);this.diskBase=disk;this.saved=this.source();this.history.clear();this.message('Reloaded changes from disk.');this.render();}else if(action==='conflict'){this.pendingConflict=disk;document.querySelector<HTMLElement>('#conflict')!.hidden=false;}}catch(error){this.report(error);}finally{this.fileBusy=false;}
  }
  duplicate() {this.edit(()=>{const copies=this.selection.map(node=>{if(node.localName==='view'){const b=viewBox(node)!;return addFrame(this.root,{...b,x:b.x+30,y:b.y+30},`${nameOf(node)} copy`);}const clone=cloneWithNewIds(node,this.root);node.after(clone);const n=clone as SVGGraphicsElement;applyRootTransform(n,new DOMMatrix().translate(24,24),localTransform(n),parentMatrix(this.root,n));return clone;});this.selection=copies;});}
  group() {const nodes=this.graphics();if(nodes.length<2)return;const parent=nodes[0].parentElement;if(!nodes.every(n=>n.parentElement===parent)){this.message('Group objects inside the same parent. Enter a group to work with its contents.');return;}this.edit(()=>{const g=element(this.root.ownerDocument,'g',{id:uid('group')});const ordered=Array.from(parent!.children).filter(n=>nodes.includes(n as SVGGraphicsElement));ordered[0].before(g);g.append(...ordered);this.selection=[g];});}
  ungroup() {this.edit(()=>{const selected:Element[]=[];for(const node of this.selection){if(node.localName!=='g'){selected.push(node);continue;}if(node.hasAttribute('clip-path')||node.hasAttribute('mask')||node.hasAttribute('filter')||node.hasAttribute('opacity')||node.hasAttribute('class')||node.hasAttribute('style')||['fill','stroke','font-family','font-size'].some(a=>node.hasAttribute(a)))throw new Error('This group has shared styling or effects. Keep its structure and enter the group to edit its contents.');const m=localTransform(node as SVGGraphicsElement);for(const child of Array.from(node.children)){if(typeof(child as SVGGraphicsElement).getBBox==='function'){(child as SVGGraphicsElement).setAttribute('transform',`matrix(${[m.a,m.b,m.c,m.d,m.e,m.f].map(num).join(' ')}) ${child.getAttribute('transform')||''}`);selected.push(child);}node.before(child);}node.remove();}this.selection=selected;});}
  async action(action:string) {
    if(action.startsWith('edit-slots:')){const [,scope,key]=action.split(':');if((scope==='app'||scope==='document')&&key in slotDefinitions)await this.editSlots(key as SlotKey,scope);return;}
    if(action.startsWith('reset-slots:')){const [,scope,key]=action.split(':');if(!(key in slotDefinitions))return;
      if(scope==='app'){const slots={...this.appDefaults.slots};delete slots[key as SlotKey];this.appDefaults={...this.appDefaults,slots};localStorage.setItem('gp5-preferences',JSON.stringify(this.appDefaults));}
      else{this.finishPen();this.edit(()=>{const slots={...this.preferences.slots};delete slots[key as SlotKey];this.preferences.slots=slots;writePreferences(this.root,this.preferences);});}
      this.settings();return;
    }
    if(action==='promote-tool-styles'){
      const styles=structuredClone(this.preferences.toolStyles);for(const style of Object.values(styles))for(const key of ['fill','stroke'] as const)if(style[key]?.startsWith('url('))delete style[key];
      this.appDefaults={...this.appDefaults,toolStyles:styles};localStorage.setItem('gp5-preferences',JSON.stringify(this.appDefaults));this.message('App defaults updated for new documents.');return;
    }
    if(this.penDraft&&['undo','redo'].includes(action)){
      if(action==='undo')this.penDraft.undo();else this.penDraft.redo();
      this.updatePen();this.penPointer=null;this.penClosing=false;this.render();this.scheduleRecovery();return;
    }
    if(action==='pen-finish'){this.finishPen();return;}
    if(action==='pen-cancel'){this.finishPen(true);return;}
    if(this.pen&&!['fit','zoom-in','zoom-out','hide-ui','toggle-properties','toggle-frames'].includes(action))this.finishPen();
    if(action==='pen-resume-start'||action==='pen-resume-end'){this.resumePen(action==='pen-resume-start');return;}
    if(action.startsWith('draw-')){const [kind,value]=action.slice(5).split(':');this.property(kind==='width'?'stroke-width':kind==='opacity'?'stroke-opacity-percent':'stroke',value);return;}
    if(this.crop)this.finishCrop();
    if(action==='edit-nodes'){const node=this.selection[0];if(node?.localName==='path'){if(node.querySelector('animate,animateMotion,animateTransform,set'))throw new Error('Keep animated paths in SVG source.');editablePath(node.getAttribute('d')||'');this.tool='nodes';this.nodeIndex=0;this.render();}return;}
    if(action==='exit-nodes'){this.tool='select';this.render();return;}
    if(action.startsWith('node-')){this.changePath(action.slice(5));return;}
    if(action.startsWith('gradient-')){const node=this.textViewport(this.selection[0])?.querySelector('text')||this.selection[0];if(node)this.edit(()=>createGradient(this.root,node,this.paintTarget,action==='gradient-radial'));return;}
    if(action.startsWith('align-')||action.startsWith('distribute-')){this.arrange(action);return;}
    if(this.fileBusy && ['new','open','reload','recover'].includes(action)) { this.message('Wait for the current file operation to finish.'); return; }
    if(this.crop)this.finishCrop();
    if(action.startsWith('tool:')){if(action==='tool:nodes')return;document.querySelector<HTMLElement>('#tool-popover')!.hidden=true;const next=action.slice(5);const group=['rect','ellipse'].includes(next)?'shapeTool':['line','arrow'].includes(next)?'lineTool':['pen','pencil'].includes(next)?'drawTool':null;if(group&&this.preferences[group as 'shapeTool'|'lineTool'|'drawTool']!==next)this.preference(group as 'shapeTool'|'lineTool'|'drawTool',next);this.finishPen();this.tool=action.slice(5) as Tool;this.paintTarget=['line','arrow','pen','pencil'].includes(this.tool)?'stroke':'fill';this.pickingStyle=false;if(!['select','hand'].includes(this.tool))this.selection=[];if(this.tool!=='select')this.ui.properties=true;this.syncStyle();this.render();return;}
    switch(action){
      case 'new':{if(!await this.allowReplace())return;this.flushRecovery();this.newRecoveryIdentity();this.load(`<svg xmlns="${NS}" width="1400" height="900" viewBox="0 0 1400 900"><title>Untitled</title></svg>`);this.handle=null;this.diskBase='';this.pendingConflict='';document.querySelector<HTMLElement>('#conflict')!.hidden=true;this.history.clear();this.saved=this.committedSource;(document.querySelector('#filename') as HTMLInputElement).value='Untitled';this.fit();this.render();break;}
      case 'recover':await this.showRecovery();break;
      case 'wrap-text':this.wrapSelection();break;
      case 'frame-orientation':{const n=this.selection[0],style=this.styleFor('frame');this.edit(()=>{const b=n?.localName==='view'?viewBox(n)!:{width:style.width,height:style.height};if(n?.localName==='view')setBox(n,{...viewBox(n)!,width:b.height,height:b.width});this.rememberStyle('frame-width',String(b.height),n);this.rememberStyle('frame-height',String(b.width),n);});break;}
      case 'shortcuts':await this.choose('Keyboard shortcuts','V Select · H/Space Pan · R Rectangle · O Ellipse · L Line · A Arrow · P Pen · B Freehand · T Text · F Frame · E Eraser. Ctrl+S Save · Ctrl+Shift+S Save As · Ctrl+O Open · Ctrl+Z Undo · Ctrl+Shift+Z Redo · Ctrl+D Duplicate · Ctrl+G Group · Ctrl+Shift+G Ungroup · Alt-drag Copy · Shift Constrain/Add selection · Tab Canvas only · Escape Cancel/Exit.',[{value:'close',label:'Close'}]);break;
      case 'open':await this.openFile();break;case 'save':await this.save();break;case 'save-as':await this.save(true);break;
      case 'undo':{this.finishPen(true);this.finishText();const s=this.history.undo(this.source());if(s!==null)this.load(s);this.scheduleRecovery();this.render();break;}
      case 'redo':{const s=this.history.redo(this.source());if(s!==null)this.load(s);this.scheduleRecovery();this.render();break;}
      case 'grid':this.preference('showGrid',!this.grid);break;
      case 'snap-grid':this.preference('snapGrid',!this.preferences.snapGrid);break;
      case 'snap-objects':this.preference('snapObjects',!this.preferences.snapObjects);break;
      case 'app-settings':this.settings();break;
      case 'close-preferences':document.querySelector<HTMLDialogElement>('#preferences-dialog')!.close();break;
      case 'text-frame':this.toggleTextFrame();break;
      case 'replace-image':this.imageReplacement=this.selection[0];document.querySelector<HTMLInputElement>('#image-input')!.click();break;
      case 'fit':this.fit();break;case 'zoom-in':case 'zoom-out':this.camera=zoomAt(this.camera,{x:innerWidth/2,y:innerHeight/2},this.camera.zoom*(action==='zoom-in'?1.25:.8));this.render();break;
      case 'toggle-frames':this.ui.frames=!this.ui.frames;this.saveUI();break;
      case 'toggle-properties':this.ui.properties=!this.ui.properties;this.saveUI();break;
      case 'hide-ui':this.toggleUI();break;
      case 'frame-overview':this.pageOverview();break;
      case 'close-overview':document.querySelector<HTMLDialogElement>('#frames-overview')!.close();break;
      case 'document-settings':this.settings();break;
      case 'pick-style':this.finishPen();this.pickingStyle=this.graphics().length>0&&!this.pickingStyle;this.tool=this.pickingStyle?'picker':'select';this.render();break;
      case 'deselect':this.selection=[];this.render();break;
      case 'delete':this.edit(()=>{this.selection.forEach(e=>e.remove());this.selection=[];});break;
      case 'duplicate':this.duplicate();break;case 'group':this.group();break;case 'ungroup':this.ungroup();break;
      case 'front':case 'back':this.edit(()=>this.graphics().forEach(e=>{if(action==='front')e.parentElement!.append(e);else{const sibling=Array.from(e.parentElement!.children).find(n=>typeof(n as SVGGraphicsElement).getBBox==='function');if(sibling&&sibling!==e)sibling.before(e);}}));break;
      case 'align-left':case 'align-center':case 'align-top':{const box=this.selectedBox();if(!box)return;this.edit(()=>this.graphics().forEach(n=>{const b=boundsInRoot(this.root,n),dx=action==='align-left'?box.x-b.x:action==='align-center'?box.x+box.width/2-b.x-b.width/2:0,dy=action==='align-top'?box.y-b.y:0;applyRootTransform(n,new DOMMatrix().translate(dx,dy),localTransform(n),parentMatrix(this.root,n));}));break;}
      case 'rotate-90':this.property('rotate','90');break;
      case 'edit-text':await this.editText();break;
      case 'image':this.tool='select';this.imageReplacement=null;this.render();document.querySelector<HTMLInputElement>('#image-input')!.click();break;
      case 'add-frame':this.edit(()=>{const previous=frames(this.root).at(-1),b=previous?viewBox(previous)!:{x:0,y:0,width:640,height:480};const f=addFrame(this.root,{...b,x:previous?b.x+b.width+80:100,y:previous?b.y:100},`Frame ${frames(this.root).length+1}`);this.selection=[f];this.fit(viewBox(f)!);});break;
      case 'document-bounds':{const boxes=Array.from(this.root.children).filter(e=>typeof(e as SVGGraphicsElement).getBBox==='function'&&!['defs','style','script'].includes(e.localName)).map(e=>boundsInRoot(this.root,e as SVGGraphicsElement));const b=union([...boxes,...frames(this.root).map(f=>viewBox(f)!)]);if(b)this.edit(()=>{setBox(this.root,{x:b.x-40,y:b.y-40,width:b.width+80,height:b.height+80});this.root.setAttribute('width',num(b.width+80));this.root.setAttribute('height',num(b.height+80));});break;}
      case 'source':(document.querySelector('#source-text') as HTMLTextAreaElement).value=this.source();document.querySelector('#source-error')!.textContent='';document.querySelector<HTMLDialogElement>('#source-dialog')!.showModal();break;
      case 'close-source':document.querySelector<HTMLDialogElement>('#source-dialog')!.close();break;
      case 'apply-source':{const text=(document.querySelector('#source-text') as HTMLTextAreaElement).value;try{parseSvg(text);const before=this.source();this.load(text);this.checkpoint(before);document.querySelector<HTMLDialogElement>('#source-dialog')!.close();const notes=diagnostics(this.root);if(notes.length)this.message(notes.join(' '));}catch(error){document.querySelector('#source-error')!.textContent=String(error);}break;}
      case 'export-menu':{const menu=document.querySelector<HTMLElement>('#export-menu')!;menu.hidden=!menu.hidden;break;}
      case 'export-svg':case 'export-png':case 'export-pdf':case 'export-all-pdf':await this.export(action);break;
      case 'reload':if(this.pendingConflict){const before=this.source();this.load(this.pendingConflict);this.diskBase=this.pendingConflict;this.saved=this.source();this.history.record(before,this.saved);this.pendingConflict='';document.querySelector<HTMLElement>('#conflict')!.hidden=true;this.render();}break;
    }
  }
  async export(action:string) {
    this.settleEdits();
    if(action.includes('pdf')){const fonts=pdfFontWarnings(this.root);if(fonts.length){const answer=await this.choose('PDF font substitution',`${fonts.join(', ')} will use PDF standard-font substitutions. For original fonts, save SVG.`,[{value:'cancel',label:'Cancel'},{value:'pdf',label:'Export with substitution'}]);if(answer!=='pdf')return;}}
    const id=(document.querySelector('#export-region') as HTMLSelectElement).value,frame=frames(this.root).find(f=>f.id===id),name=this.documentName.replace(/[<>:"/\\|?*\x00-\x1f]/g,'-'),suffix=frame?`-${nameOf(frame).replace(/[^\p{L}\p{N} -]/gu,'').trim()}`:'';
    this.message('Preparing export…');
    if(action==='export-all-pdf')download(await pdfBlob(frames(this.root).map(f=>exportRoot(this.root,viewBox(f)!))),`${name}-frames.pdf`);
    else{let bounds=frame?viewBox(frame)!:undefined;if(id==='board'){const boxes=Array.from(this.root.children).filter(n=>typeof(n as SVGGraphicsElement).getBBox==='function'&&!['defs','style','script','view'].includes(n.localName)).map(n=>boundsInRoot(this.root,n as SVGGraphicsElement));const b=union([...boxes,...frames(this.root).map(f=>viewBox(f)!)]);if(b){const padding=Math.max(0,Math.min(1000,Number((document.querySelector('#board-padding') as HTMLInputElement).value)||0));bounds={x:b.x-padding,y:b.y-padding,width:Math.max(1,b.width+2*padding),height:Math.max(1,b.height+2*padding)};}}const root=exportRoot(this.root,bounds);if(action==='export-svg')download(svgBlob(root),`${name}${suffix}.svg`);else if(action==='export-png')download(await pngBlob(root,Number((document.querySelector('#png-scale') as HTMLInputElement).value)),`${name}${suffix}.png`);else download(await pdfBlob([root]),`${name}${suffix}.pdf`);}
    this.message('Export download requested. Check your browser downloads.');document.querySelector<HTMLElement>('#export-menu')!.hidden=true;
  }
  bind() {
    document.querySelector('#inspector')!.addEventListener('toggle',event=>{
      const details=event.target as HTMLDetailsElement,key=details.dataset.propertyGroup;if(!key)return;
      this.ui.propertyGroups={...this.ui.propertyGroups,[key]:details.open};localStorage.setItem('gp5-ui',JSON.stringify({...this.ui,hidden:false}));
    },true);
    document.addEventListener('pointerdown',e=>{if(!(e.target as Element).closest('#tool-popover,[data-toolgroup]'))document.querySelector<HTMLElement>('#tool-popover')!.hidden=true;});
    document.addEventListener('click',e=>{const target=(e.target as Element).closest<HTMLElement>('button');if(!target)return;
      if(target.dataset.slotKey){const key=target.dataset.slotKey as SlotKey,value=resolveSlots(key,this.preferences.slots,this.appDefaults.slots)[Number(target.dataset.slotIndex)];if(target.dataset.slotProperty==='smoothing')this.preference('smoothing',String(value));else this.property(target.dataset.slotProperty!,String(value));return;}
      if(this.pen&&(target.dataset.frameSelect||target.dataset.frameFit||target.dataset.frameOrder||target.dataset.pageOpen))this.finishPen();
      if(target.dataset.variant)void this.action(target.dataset.variant==='image'?'image':`tool:${target.dataset.variant}`).catch(error=>this.report(error));
      if(target.dataset.toolgroup&&target.dataset.action===`tool:${this.tool}`){const pop=document.querySelector<HTMLElement>('#tool-popover')!;if(!pop.hidden)pop.hidden=true;else this.toolPopover(target.dataset.toolgroup,target);return;}
      if(target.dataset.action)void this.action(target.dataset.action).catch(error=>this.report(error));
      if(target.dataset.pageOpen){const f=frames(this.root).find(f=>f.id===target.dataset.pageOpen);if(f){document.querySelector<HTMLDialogElement>('#frames-overview')!.close();this.selection=[f];this.tool='select';this.fit(viewBox(f)!);}}

      if(target.dataset.frameSelect){this.selection=[frames(this.root).find(f=>f.id===target.dataset.frameSelect)!];this.tool='select';this.render();}
      if(target.dataset.frameFit){const f=frames(this.root).find(f=>f.id===target.dataset.frameFit);if(f)this.fit(viewBox(f)!);}
      if(target.dataset.frameOrder){this.edit(()=>{const fs=frames(this.root),index=fs.findIndex(f=>f.id===target.dataset.frameOrder),offset=Number(target.dataset.offset),other=fs[index+offset];if(other){if(offset<0)other.before(fs[index]);else other.after(fs[index]);}});}
      if(target.dataset.default){const key=target.dataset.default as keyof Preferences;(this.appDefaults as any)[key]=this.preferences[key];localStorage.setItem('gp5-preferences',JSON.stringify(this.appDefaults));this.message('Default updated for new files.');}
    });
    document.querySelector('#overview-size')!.addEventListener('input',e=>{this.ui.previewSize=Number((e.target as HTMLInputElement).value);document.querySelector<HTMLElement>('#overview-grid')!.style.setProperty('--preview-size',`${this.ui.previewSize}px`);this.saveUI();});
    document.addEventListener('change',e=>{const target=e.target as HTMLInputElement;try{
      if(target.id==='settings-scope'){this.settingsScope=target.value==='app'?'app':'document';this.settings();return;}
      if(target.hasAttribute('data-tool-mode')){target.blur();void this.action(`tool:${target.value}`).catch(error=>this.report(error));return;}
      if(target.hasAttribute('data-paint-target')){this.paintTarget=target.value==='stroke'?'stroke':'fill';target.blur();this.renderInspector();return;}
      if(target.hasAttribute('data-pressure')){this.finishPen();this.edit(()=>{this.preferences.toolStyles={...this.preferences.toolStyles,pencil:{...this.styleFor('pencil'),pressure:target.checked}};writePreferences(this.root,this.preferences);});}if(target.id==='filename')this.property('document-name',target.value);if(target.dataset.property){this.property(target.dataset.property,target.value);target.defaultValue=target.value;}if(target.dataset.preference)this.preference(target.dataset.preference as keyof Preferences,target.type==='checkbox'?target.checked:target.value);}catch(error){this.report(error);this.render();}});
    document.addEventListener('wheel',e=>{const input=(e.target as Element).closest<HTMLInputElement>('input[type="number"]');if(!input)return;e.preventDefault();const minimum=['width','height','frame-width','frame-height'].includes(input.dataset.property||'')?1:input.min?Number(input.min):-Infinity;const step=Number(input.step)||1,n=Math.round(Number(input.value||0))+(e.deltaY<0?step:-step);input.value=String(Math.max(minimum,Math.min(input.max?Number(input.max):Infinity,n)));input.dispatchEvent(new Event('change',{bubbles:true}));},{passive:false});
    this.interaction.addEventListener('pointerdown',e=>{try{this.down(e);}catch(error){this.gesture=null;this.report(error);}});
    this.interaction.addEventListener('pointermove',e=>this.queueMove(e));
    this.interaction.addEventListener('pointerup',e=>this.up(e));
    this.interaction.addEventListener('pointercancel',()=>this.cancelGesture());
    this.interaction.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey||Math.abs(e.deltaY)>Math.abs(e.deltaX)){this.camera=zoomAt(this.camera,{x:e.clientX,y:e.clientY},this.camera.zoom*Math.exp(-e.deltaY*.0018));}else{this.camera.x-=e.deltaX;this.camera.y-=e.deltaY;}this.render();},{passive:false});
    this.interaction.addEventListener('dblclick',e=>{if(this.tool==='pen'){this.finishPen();return;}const hit=this.hits({x:e.clientX,y:e.clientY});if(hit&&imageNode(hit)){void this.beginCrop(hit).catch(error=>this.report(error));}else if(hit?.localName==='g'){this.scope=hit as SVGElement;this.selection=[];this.render();}else if(hit?.localName==='text'||this.textViewport(hit)){this.selection=[hit!];void this.editText();}else if(hit?.localName==='path'){this.selection=[hit];void this.action('edit-nodes').catch(error=>this.report(error));}});
    window.addEventListener('resize',()=>this.render());
    document.querySelector<HTMLInputElement>('#open-input')!.addEventListener('change',e=>{const input=e.target as HTMLInputElement;if(input.files?.[0])void this.openFile(input.files[0]).catch(error=>this.report(error));input.value='';});
    document.querySelector<HTMLInputElement>('#image-input')!.addEventListener('change',e=>{const input=e.target as HTMLInputElement;if(input.files?.[0])void this.insertImage(input.files[0]).catch(error=>this.report(error));input.value='';});
    this.interaction.addEventListener('dragover',e=>e.preventDefault());this.interaction.addEventListener('drop',e=>{e.preventDefault();const file=e.dataTransfer?.files[0];if(!file)return;const screen={x:e.clientX,y:e.clientY},onImage=!!this.imageAt(screen);const action=droppedFileAction(file.name,file.type,onImage);if(action==='document')void this.openFile(file).catch(error=>this.report(error));else if(action==='image')void this.insertImage(file,rootPoint(this.root,{x:e.clientX,y:e.clientY})).catch(error=>this.report(error));});
    document.addEventListener('paste',e=>{if(this.typing())return;const image=[...e.clipboardData?.files||[]].find(f=>f.type.startsWith('image/'));if(image){e.preventDefault();void this.insertImage(image).catch(error=>this.report(error));}});
    document.addEventListener('keydown',e=>{const input=(e.target as Element).closest<HTMLInputElement>('input[type="number"]');if(input&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const min=['width','height','frame-width','frame-height'].includes(input.dataset.property||'')?1:input.min?Number(input.min):-Infinity;input.value=String(Math.max(min,Math.min(input.max?Number(input.max):Infinity,Math.round(Number(input.value||0))+(e.key==='ArrowUp'?1:-1)*(Number(input.step)||1))));input.dispatchEvent(new Event('change',{bubbles:true}));return;}this.key(e);});document.addEventListener('keyup',e=>{if(e.code==='Space'){this.space=false;this.render();}});
    window.addEventListener('blur',()=>{this.space=false;if(this.gesture)this.cancelGesture();});
    window.addEventListener('pagehide',()=>this.flushRecovery());
    window.addEventListener('beforeunload',e=>{if(this.dirty){e.preventDefault();e.returnValue='';}});
  }
  typing() {return ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName||'')||!!document.querySelector('dialog[open]');}
  key(e:KeyboardEvent) {
    if(this.typing())return;const command=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
    if(command){const map:Record<string,string>={s:e.shiftKey?'save-as':'save',o:'open',z:e.shiftKey?'redo':'undo',y:'redo',d:'duplicate',g:e.shiftKey?'ungroup':'group'};if(map[key]){e.preventDefault();void this.action(map[key]).catch(error=>this.report(error));return;}
      if(key==='c'&&this.selection.length){e.preventDefault();this.clipboard=selectionSnapshot(this.root,this.graphics());this.message('Copied selection and native definitions.');return;}
      if(key==='v'&&this.clipboard){e.preventDefault();this.edit(()=>{this.selection=pasteSnapshot(this.root,this.scope||this.root,this.clipboard!);this.transform(new DOMMatrix().translate(24,24));});return;}
    }
    if(key==='?'&&!command){e.preventDefault();void this.action('shortcuts');return;}
    if(command&&key==='a'){e.preventDefault();this.selection=Array.from((this.scope||this.root).children).filter(n=>typeof(n as SVGGraphicsElement).getBBox==='function'&&!['defs','view','style'].includes(n.localName));this.render();return;}
    if(key==='tab'&&!command){e.preventDefault();this.toggleUI();return;}
    if(key==='escape'&&this.ui.hidden){e.preventDefault();this.toggleUI();return;}
    if(this.crop&&['enter','escape'].includes(key)){e.preventDefault();this.finishCrop(key==='escape');return;}
    if(this.pen&&key==='escape'){e.preventDefault();if(this.penDraft?.pending)this.cancelGesture();else this.finishPen(true);return;}
    if(this.pen&&['delete','backspace'].includes(key)){e.preventDefault();void this.action('undo');return;}
    if(e.code==='Space'){e.preventDefault();this.space=true;this.interaction.classList.add('panning');return;}
    if(key==='escape'&&this.tool==='nodes'&&!this.gesture){this.tool='select';this.render();return;}
    if(key==='escape'){const popover=document.querySelector<HTMLElement>('#tool-popover')!;if(!popover.hidden){popover.hidden=true;return;}if(this.pickingStyle){this.pickingStyle=false;this.tool='select';this.render();return;}if(this.pen)this.finishPen(true);else if(this.gesture){const before=this.gesture.before;this.gesture=null;this.load(before);}else if(this.scope){this.selection=[this.scope];this.scope=null;}else{this.selection=[];this.tool='select';}document.querySelector<HTMLElement>('#export-menu')!.hidden=true;this.render();return;}
    if(key==='enter'&&this.pen){this.finishPen();return;}
    if(key==='delete'||key==='backspace'){e.preventDefault();void this.action(this.tool==='nodes'?'node-delete':'delete').catch(error=>this.report(error));return;}
    const tools:Record<string,Tool>={v:'select',h:'hand',r:'rect',o:'ellipse',l:'line',a:'arrow',p:'pen',b:'pencil',t:'text',f:'frame',e:'eraser'};if(tools[key]){void this.action(`tool:${tools[key]}`);return;}
    if(key.startsWith('arrow')&&this.selection.length){e.preventDefault();const d=this.preferences.gridSize*(e.shiftKey?10:1);this.edit(()=>{const dx=key==='arrowleft'?-d:key==='arrowright'?d:0,dy=key==='arrowup'?-d:key==='arrowdown'?d:0;if(this.selection[0].localName==='view'){const b=viewBox(this.selection[0])!;setBox(this.selection[0],{...b,x:Math.round(b.x+dx),y:Math.round(b.y+dy)});}else this.transform(new DOMMatrix().translate(dx,dy));},`nudge:${this.selection.map(n=>n.id).join(',')}:${key}`);}
  }
}
if (import.meta.env.MODE !== 'test') { const editor=new Editor();(window as Window & { taPwaCanUpdate?:()=>boolean }).taPwaCanUpdate=()=>editor.ready&&!editor.dirty&&!editor.fileBusy&&!editor.gesture&&!editor.textEdit&&!editor.crop&&!editor.penDraft&&!document.querySelector('dialog[open]');void editor.init().catch(error=>editor.report(error)); }
