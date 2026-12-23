import { beforeAll, beforeEach, afterEach, expect, it, vi } from 'vitest';
import type { Editor } from './main';
import { MemoryStorage } from '../tests/storage';
import * as geometry from './geometry';
const storage = new MemoryStorage();
let EditorClass: typeof Editor;
beforeAll(async () => {
  document.body.innerHTML = '<div id="app"></div>';
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('localStorage', storage);
  EditorClass = (await import('./main')).Editor;
});
let editor: Editor;
beforeEach(() => {
  storage.clear(); editor = new EditorClass();
  vi.spyOn(editor, 'render').mockImplementation(() => {});
  vi.spyOn(editor, 'fit').mockImplementation(() => {});
  editor.stage = document.createElement('div'); editor.iframe.contentDocument!.body.append(editor.stage);
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><rect id="art" width="20" height="30"/></svg>');
  editor.saved = editor.source();
});
afterEach(() => { if(editor) clearTimeout(editor.recoveryTimer); vi.restoreAllMocks(); });
it('does not poll/reload disk while inline text has uncommitted edits', async () => {
  const getFile = vi.fn(); editor.handle = { name: 'file.svg', getFile } as any;
  editor.textEdit = { input: document.createElement('textarea') } as any;
  await editor.checkDisk(); expect(getFile).not.toHaveBeenCalled();
});
it('preserves the current document and recovery identity when replacement is cancelled', async () => {
  editor.edit(() => editor.root.querySelector('rect')!.setAttribute('width', '80'));
  const source = editor.source(), id = editor.recoveryId;
  vi.spyOn(editor, 'choose').mockResolvedValue('cancel');
  await editor.action('new'); expect(editor.source()).toBe(source); expect(editor.recoveryId).toBe(id);
});
it('rejects malformed incoming files without replacing valid work', async () => {
  const source = editor.source(), id = editor.recoveryId;
  await expect(editor.openFile({ text: async () => '<svg>', name: 'bad.svg' } as File)).rejects.toThrow();
  expect(editor.source()).toBe(source); expect(editor.recoveryId).toBe(id);
});
it('commits active crop edits before saving the SVG', async () => {
  let written = '';
  editor.crop = { dirty: true } as any;
  vi.spyOn(editor, 'finishCrop').mockImplementation(() => { editor.crop = null; editor.edit(() => editor.root.querySelector('rect')!.setAttribute('width', '99')); });
  editor.handle = { name: 'file.svg', getFile: async () => ({ text: async () => editor.diskBase }), createWritable: async () => ({ write: async (s: string) => { written = s; }, close: async () => {} }) } as any;
  editor.diskBase = editor.saved;
  await editor.save(); expect(written).toContain('width="99"'); expect(editor.dirty).toBe(false);
});
it('keeps fit changes inside the active crop transaction until completion and supports cancellation',async()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><svg id="photo" x="20" y="30" width="200" height="100" overflow="hidden"><image width="100" height="100" href="data:image/svg+xml,a"/></svg></svg>');
  const before=editor.source(),frame=editor.root.querySelector('svg')!,image=frame.querySelector('image')!;
  editor.crop={before,frame,image,naturalWidth:100,naturalHeight:100,dirty:false};editor.selection=[frame];
  await editor.fitImage(frame,'xMidYMid slice');expect(editor.crop.dirty).toBe(true);expect(editor.history.undoEntries).toHaveLength(0);
  editor.finishCrop();expect(editor.root.querySelector('#photo image')!.getAttribute('width')).toBe('200');expect(editor.history.undoEntries).toHaveLength(1);
  await editor.action('undo');expect(editor.source()).toBe(before);
});
it('stores recovery after a completed edit without adding metadata to artwork', () => {
  editor.edit(() => editor.root.querySelector('rect')!.setAttribute('width', '71'));
  editor.flushRecovery(); const entry = editor.recovery!.read(editor.recoveryId)!;
  expect(entry.source).toContain('width="71"'); expect(editor.source()).not.toContain('recovery');
});
it('path edits remain native SVG and undo restores the original source path', async () => {
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><path id="curve" d="M0 0C0 80 100 80 100 0"/></svg>');
  editor.selection=[editor.root.querySelector('path')!];await editor.action('edit-nodes');expect(editor.tool).toBe('nodes');
  await editor.action('node-add');expect(editor.root.querySelector('path')!.getAttribute('d')).toContain('50 60');
  await editor.action('undo');expect(editor.root.querySelector('path')!.getAttribute('d')).toBe('M0 0C0 80 100 80 100 0');
});
it('unsupported arc paths stay untouched when contextual editing is requested',async()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0A20 20 0 0 1 40 0"/></svg>');editor.selection=[editor.root.querySelector('path')!];const source=editor.source();
  await expect(editor.action('edit-nodes')).rejects.toThrow('Arc');expect(editor.source()).toBe(source);
});
it('resumes and cancels a path without touching its ID, references, transform or siblings',async()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="paint"/></defs><path id="p" transform="translate(20 40)" stroke="url(#paint)" d="M0 0C10 20 30 40 50 60"/><use href="#p"/></svg>');
  const before=editor.source();editor.selection=[editor.root.querySelector('#p')!];await editor.action('pen-resume-start');
  editor.penDraft!.begin({x:-50,y:0});editor.penDraft!.commit();editor.updatePen();
  expect(editor.pen!.getAttribute('d')).toMatch(/^M-50 0L0 0C/);
  expect(editor.pen!.id).toBe('p');expect(editor.pen!.getAttribute('transform')).toBe('translate(20 40)');
  await editor.action('pen-cancel');expect(editor.source()).toBe(before);expect(editor.history.undoEntries).toHaveLength(0);
});
it('keeps construction undo separate and commits a resumed cubic as one document action',async()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><path id="p" d="M0 0L50 0"/></svg>');const original=editor.source();
  editor.selection=[editor.root.querySelector('#p')!];await editor.action('pen-resume-end');
  editor.penDraft!.begin({x:100,y:50});editor.penDraft!.drag({x:120,y:50});editor.penDraft!.commit();editor.updatePen();const curve=editor.pen!.getAttribute('d');
  await editor.action('undo');expect(editor.pen!.getAttribute('d')).toBe('M0 0L50 0');expect(editor.history.undoEntries).toHaveLength(0);
  await editor.action('redo');expect(editor.pen!.getAttribute('d')).toBe(curve);editor.penClosing=true;await editor.action('pen-finish');
  expect(editor.root.querySelector('#p')!.getAttribute('d')).not.toMatch(/z$/i);expect(editor.history.undoEntries).toHaveLength(1);
  await editor.action('undo');expect(editor.source()).toBe(original);
});
it('stores valid unfinished pen geometry for recovery and settles it before source editing',async()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><path id="p" d="M0 0L50 0"/></svg>');editor.saved=editor.source();
  editor.selection=[editor.root.querySelector('#p')!];await editor.action('pen-resume-end');editor.penDraft!.begin({x:100,y:20});editor.penDraft!.commit();editor.updatePen();editor.flushRecovery();
  expect(editor.recovery!.read(editor.recoveryId)!.source).toContain('L100 20');
  const dialog=document.querySelector<HTMLDialogElement>('#source-dialog')!;dialog.showModal=vi.fn();await editor.action('source');
  expect(editor.pen).toBeNull();expect((document.querySelector('#source-text') as HTMLTextAreaElement).value).toContain('L100 20');
});
it('keeps freehand samples and final pen-up position without forcing pressure to zero',()=>{
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');const g={kind:'draw',node:path,point:{x:0,y:0},screen:{x:0,y:0},before:'',camera:editor.camera,points:[{x:0,y:0}],pressures:[.6],lastTime:0} as NonNullable<Editor['gesture']>;
  editor.sampleFreehand(g,{x:10.2,y:20.4},{pointerType:'pen',pressure:.8,timeStamp:10} as PointerEvent);
  editor.sampleFreehand(g,{x:10.4,y:20.5},{pointerType:'pen',pressure:0,timeStamp:11} as PointerEvent,true);
  editor.paintFreehand(g);expect(path.getAttribute('d')).toContain('10.4 20.5');expect(g.pressures).toEqual([.6,.8,.8]);
});
it('retains coalesced samples across events but paints the stroke only once per scheduled frame',()=>{
  vi.spyOn(geometry,'rootPoint').mockImplementation((_root,p)=>p);
  vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));
  editor.gesture={kind:'draw',node:document.createElementNS('http://www.w3.org/2000/svg','path'),point:{x:0,y:0},screen:{x:0,y:0},before:'',camera:editor.camera,points:[{x:0,y:0}],pressures:[.6],lastTime:0};
  const paint=vi.spyOn(editor,'paintFreehand'),overlay=vi.spyOn(editor,'renderOverlay').mockImplementation(()=>{});
  const sample=(x:number)=>({clientX:x,clientY:x*x,timeStamp:x,pointerType:'mouse'} as PointerEvent);
  editor.queueMove({...sample(3),getCoalescedEvents:()=>[sample(1),sample(2),sample(3)]} as PointerEvent);
  editor.queueMove({...sample(4),getCoalescedEvents:()=>[]} as unknown as PointerEvent);editor.flushMove();
  expect(editor.gesture.points!.map(p=>p.x)).toEqual([0,1,2,3,4]);expect(paint).toHaveBeenCalledTimes(1);expect(overlay).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();vi.stubGlobal('IntersectionObserver',class {observe(){} disconnect(){}});vi.stubGlobal('localStorage',storage);
});
it('frame presets change only the export region and preserve artwork',()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><rect id="art" x="10" width="40" height="40"/><view id="page" viewBox="50 70 200 300"/></svg>');const art=editor.root.querySelector('rect')!.outerHTML;
  editor.selection=[editor.root.querySelector('view')!];editor.property('frame-preset','Screen 16:9');expect(editor.selection[0].getAttribute('viewBox')).toBe('50 70 1280 720');expect(editor.root.querySelector('rect')!.outerHTML).toBe(art);
});
it('renders the actual inspector controls for path editing without relying on the hidden prototype tool',async()=>{
  // jsdom does not resolve SVG presentation attributes in computed style; use explicit CSS in this Inspector fixture.
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><path id="p" stroke="#333333" style="stroke:#333333" d="M0 0C0 50 100 50 100 0"/></svg>');const path=editor.root.querySelector('path')!;editor.selection=[path];
  Object.defineProperty(path,'getBBox',{value:()=>({x:0,y:0,width:100,height:50})});
  vi.mocked(editor.render).mockRestore();vi.spyOn(editor,'renderOverlay').mockImplementation(()=>{});
  const serialize=vi.spyOn(editor,'source');editor.render();expect(serialize).not.toHaveBeenCalled();expect(document.querySelector('[data-action="edit-nodes"]')).not.toBeNull();expect(document.querySelector('[data-action="align-bottom"]')).not.toBeNull();
  await editor.action('edit-nodes');expect(document.querySelector('[data-action="node-add"]')).not.toBeNull();expect(document.querySelector('[data-action="gradient-linear"]')).not.toBeNull();
  expect(document.querySelector('[data-property="stroke-linejoin"]')).not.toBeNull();
});
it('does not let a slow file read replace a newer document',async()=>{
  let finish!:(source:string)=>void;const pendingSource=new Promise<string>(resolve=>{finish=resolve;});
  const read=vi.fn(()=>pendingSource);const opening=editor.openFile({name:'slow.svg',text:read} as unknown as File);
  await vi.waitFor(()=>expect(read).toHaveBeenCalled());await editor.action('new');const fresh=editor.source();
  finish('<svg xmlns="http://www.w3.org/2000/svg"><text>Older pending file</text></svg>');await opening;expect(editor.source()).toBe(fresh);
});
it('recovers an in-progress text draft without committing it into live artwork',()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><text id="t" x="20" y="40">Original</text></svg>');editor.saved=editor.committedSource;
  const input=document.createElement('textarea');input.value='A long unfinished paragraph';
  editor.textEdit={node:editor.root.querySelector('text')!,input,before:editor.source(),original:'Original'};
  editor.flushRecovery();expect(editor.recovery!.read(editor.recoveryId)!.source).toContain('A long unfinished paragraph');expect(editor.root.querySelector('text')!.textContent).toBe('Original');
});
it('remembers new typography controls for subsequent native text without changing geometry',()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><text id="t" x="20" y="40">Text</text></svg>');const text=editor.root.querySelector('text')!;editor.selection=[text];
  editor.property('font-weight','700');editor.property('letter-spacing','2');expect(editor.styleFor('text').fontWeight).toBe('700');expect(editor.styleFor('text').letterSpacing).toBe(2);expect(text.getAttribute('x')).toBe('20');expect(text.getAttribute('y')).toBe('40');
});
it('shows applicable, grouped properties immediately on tool selection, with general options last',async()=>{
  editor.selection=[];await editor.action('tool:text');editor.renderInspector();
  let panel=document.querySelector('#inspector')!;
  expect(panel.querySelector('[data-property="font-weight"]')).not.toBeNull();expect(panel.querySelector('[data-property="font-size"]')).not.toBeNull();expect(panel.querySelector('[data-property="preserveAspectRatio"]')).toBeNull();
  expect([...panel.querySelectorAll('details')].map(n=>(n as HTMLElement).dataset.propertyGroup)).toEqual(['appearance','text','general']);
  await editor.action('tool:pen');editor.renderInspector();expect(panel.querySelector('[data-tool-mode]')).not.toBeNull();expect(panel.querySelector('[data-property="smoothing"]')).toBeNull();
  expect(panel.querySelector('[data-property="font-size"]')).toBeNull();expect(panel.querySelectorAll('[data-slot-key="strokeWidth"]')).toHaveLength(5);
  await editor.action('tool:pencil');editor.renderInspector();expect(panel.querySelector('[data-preference="smoothing"]')).not.toBeNull();expect(panel.querySelector('[data-action="pen-finish"]')).toBeNull();
  await editor.action('tool:frame');editor.renderInspector();expect(panel.querySelector('[data-property="frame-preset"]')).not.toBeNull();expect(panel.querySelector('.appearance')).toBeNull();
  await editor.action('tool:hand');editor.renderInspector();expect(panel.querySelectorAll('[data-property]')).toHaveLength(0);
});
it('keeps collapsible group state outside artwork and reuses it across inspector renders',async()=>{
  await editor.action('tool:rect');const before=editor.source(),undo=editor.history.undoEntries.length;
  editor.ui.propertyGroups.appearance=false;editor.renderInspector();
  expect(document.querySelector<HTMLDetailsElement>('[data-property-group="appearance"]')!.open).toBe(false);
  expect(editor.source()).toBe(before);expect(editor.history.undoEntries).toHaveLength(undo);
  await editor.action('tool:text');editor.renderInspector();expect(document.querySelector<HTMLDetailsElement>('[data-property-group="appearance"]')!.open).toBe(false);
});
it('carries applicable selected-object paints and stroke settings into subsequent native tools',()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><rect id="r" x="7" width="20" height="30"/><circle id="c" cx="80" cy="80" r="5"/></svg>');
  editor.selection=[editor.root.querySelector('#r')!,editor.root.querySelector('#c')!];
  editor.property('fill','#3377ee');editor.property('stroke','#222222');editor.property('stroke-width','6');editor.property('stroke-linecap','round');
  expect(editor.root.querySelector('#r')!.getAttribute('x')).toBe('7');expect(editor.root.querySelector('#c')!.getAttribute('fill')).toBe('#3377ee');
  expect(editor.styleFor('ellipse').fill).toBe('#3377ee');expect(editor.styleFor('line').fill).toBe('none');expect(editor.styleFor('line').strokeWidth).toBe(6);
  editor.tool='line';editor.selection=[];const line=editor.createShape('line',{x:0,y:0});expect(line.getAttribute('stroke-linecap')).toBe('round');expect(line.getAttribute('stroke-width')).toBe('6');
});
it('remembers a changed rectangle radius and applies it when the next rectangle is created',()=>{
  editor.selection=[editor.root.querySelector('rect')!];editor.property('rx','12');expect(editor.styleFor('rect').radius).toBe(12);
  editor.tool='rect';editor.selection=[];expect(editor.createShape('rect',{x:10,y:20}).getAttribute('rx')).toBe('12');
});
it('edits document slots as undoable settings and app slots without modifying artwork',async()=>{
  const original=editor.source();vi.spyOn(editor,'form').mockResolvedValue(['2','4','6','8','10']);
  await editor.editSlots('strokeWidth','app');expect(editor.appDefaults.slots.strokeWidth).toEqual([2,4,6,8,10]);expect(editor.source()).toBe(original);expect(editor.history.undoEntries).toHaveLength(0);
  vi.mocked(editor.form).mockResolvedValue(['3','5','7','9','11']);await editor.editSlots('strokeWidth','document');expect(editor.preferences.slots.strokeWidth).toEqual([3,5,7,9,11]);
  await editor.action('undo');expect(editor.preferences.slots).toEqual({});expect(editor.appDefaults.slots.strokeWidth).toEqual([2,4,6,8,10]);
});
it('routes settings defaults to the browser without changing the current document',()=>{
  const original=editor.source(),dialog=document.querySelector<HTMLDialogElement>('#preferences-dialog')!;dialog.setAttribute('open','');editor.settingsScope='app';
  try{editor.preference('gridSize','48');expect(editor.appDefaults.gridSize).toBe(48);expect(editor.preferences.gridSize).toBe(20);expect(editor.source()).toBe(original);}finally{dialog.removeAttribute('open');}
});
it('reopens drawing properties from an active tool without a separate pen-settings popup',async()=>{
  await editor.action('tool:pen');editor.selection=[editor.root.querySelector('rect')!];
  editor.toolPopover('draw',document.createElement('button'));editor.renderInspector();
  expect(editor.selection).toHaveLength(0);expect(document.querySelector('[data-tool-mode]')).not.toBeNull();expect(document.querySelector('#tool-popover [data-pressure]')).toBeNull();
});
it('uses explicit settings tiers and replaces palette-generation controls with editable slots',()=>{
  const dialog=document.querySelector<HTMLDialogElement>('#preferences-dialog')!;dialog.showModal=vi.fn();
  editor.settingsScope='document';editor.settings();
  expect(document.querySelector('#settings-scope')).not.toBeNull();expect(document.querySelectorAll('.setting-slots .slot-preview')).toHaveLength(30);expect(document.querySelector('[data-preference="hueStep"]')).toBeNull();
  editor.settingsScope='app';editor.settings();expect(document.querySelector('#preferences-dialog h2')!.textContent).toBe('App defaults');expect(document.querySelector('[data-action="edit-slots:app:color"]')).not.toBeNull();
});
it('does not misrepresent named or translucent tool paints as opaque HSL values',async()=>{
  editor.selection=[];await editor.action('tool:rect');editor.property('fill','rgba(20, 40, 60, 0.5)');editor.renderInspector();
  expect((document.querySelector('[data-property="fill"]') as HTMLInputElement).value).toBe('rgba(20, 40, 60, 0.5)');
  editor.property('fill','red');editor.renderInspector();expect((document.querySelector('[data-property="fill"]') as HTMLInputElement).value).toBe('red');
});
it('keeps centered paragraph anchors when switching wrapped text back to explicit lines',()=>{
  editor.load('<svg xmlns="http://www.w3.org/2000/svg"><svg width="200" height="100"><text y="20" text-anchor="middle"><tspan><tspan x="100" dy="0">Hello </tspan><tspan x="100" dy="26">world</tspan></tspan></text></svg></svg>');
  editor.selection=[editor.root.querySelector('svg')!];editor.wrapSelection();const text=editor.root.querySelector('text')!;
  expect(text.getAttribute('x')).toBe('100');expect(text.querySelector('tspan')!.getAttribute('x')).toBe('100');expect(text.textContent).toBe('Hello world');
});
