import type { Editor } from './main';
import { frames,nameOf } from './document';
import { imageNode,imageViewport } from './images';
import { framePresets } from './layout';
import { wrappedText,lineHeight } from './text';
import { pathAnchors } from './pen';
import { editablePath } from './paths';
import { icon } from './icons';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const button=(action:string,label:string,glyph?:string)=>`<button data-action="${action}" ${glyph?`aria-label="${label}" title="${label}"`:''}>${glyph?icon(glyph):label}</button>`;
const names:Record<string,string>={select:'Selection',hand:'Pan',eraser:'Eraser',picker:'Match style',rect:'Rectangle',ellipse:'Ellipse',circle:'Circle',frame:'Frame',view:'Frame',text:'Text','image-frame':'Image',image:'Image',pencil:'Freehand',pen:'Pen',line:'Line',arrow:'Arrow',path:'Path',g:'Group',use:'Instance',svg:'SVG viewport',nodes:'Path nodes'};

export function renderProperties(e:Editor){
  const panel=document.querySelector<HTMLElement>('#inspector')!;
  const navigation=['hand','eraser','picker'].includes(e.tool),tool=e.toolContext()||!!e.pen||navigation;
  panel.hidden=!e.ui.properties||(!e.selection.length&&!tool);if(panel.hidden)return;
  if(panel.contains(document.activeElement)&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName||''))return;
  const one=!tool&&e.selection.length===1?e.selection[0]:null;
  const kind=tool?e.tool:one?(imageNode(one)?'image':e.textViewport(one)?'text':one.localName):'selection';
  const isFrame=['frame','view'].includes(kind),image=['image','image-frame'].includes(kind),text=kind==='text';
  const style=e.styleFor(),node=e.textViewport(one)?.querySelector('text')||one;
  const computed=node?e.iframe.contentWindow!.getComputedStyle(node):null;
  const value=(key:string,fallback:string|number)=>tool?fallback:computed?.getPropertyValue(key)||node?.getAttribute(key)||fallback;
  const input=e.input.bind(e),groups:string[]=[];
  const group=(key:string,title:string,content:string,open=false)=>{
    if(!content)return;const expanded=e.ui.propertyGroups[key]??open;
    groups.push(`<details class="property-group" data-property-group="${key}" ${expanded?'open':''}><summary>${title}</summary><div class="property-content">${content}</div></details>`);
  };
  const title=tool?names[e.tool]:one?names[kind]||'SVG object':`${e.selection.length} objects`;
  const header=`<div class="panel-title"><span>${esc(title)}</span>${!tool?button('deselect','Clear selection','close'):''}</div>`;
  if(navigation){panel.innerHTML=header+`<p class="note">${e.tool==='hand'?'Drag to pan. Use the wheel to zoom.':e.tool==='eraser'?'Drag over artwork to erase whole objects.':'Click an object to copy its compatible appearance to the selection.'}</p>`;return;}

  // Shared properties first. Geometry only exists for an actual selection.
  if(!tool){let b;try{b=e.selectedBox();}catch{}if(b)group('geometry','Position and size',`<div class="fields">${input('X','x',Math.round(b.x),'number')}${input('Y','y',Math.round(b.y),'number')}${input('Width','width',Math.round(b.width),'number')}${input('Height','height',Math.round(b.height),'number')}${!isFrame?input('Rotation','rotate',0,'number'):''}</div>`,true);}
  else if(isFrame||image)group('geometry','Size',`<div class="fields">${input('Width','frame-width',style.width,'number','min="1"')}${input('Height','frame-height',style.height,'number','min="1"')}</div>`,true);
  if(!isFrame&&e.selection.every(n=>n.localName!=='view'))group('appearance','Appearance',e.appearanceControls(image||e.selection.some(n=>!!imageNode(n)))+e.slotControls('opacity','opacity-percent',Math.round(Number(value('opacity',style.opacity))*100)),true);

  if(text){
    const size=Number.parseFloat(String(value('font-size',style.fontSize)))||32;
    group('text','Text',`<div class="fields">${input('Font size','font-size',size,'number','min="1"')}${input('Font family','font-family',String(value('font-family',style.fontFamily)))}</div>${e.slotControls('fontSize','font-size',size)}<div class="fields">${input('Font weight','font-weight',String(value('font-weight',style.fontWeight)))}${input('Letter spacing','letter-spacing',parseFloat(String(value('letter-spacing',style.letterSpacing)))||0,'number')}</div><label>Font style<select data-property="font-style"><option value="normal">Regular</option><option value="italic">Italic</option></select></label><label>Text alignment<select data-property="text-anchor"><option value="start">Left</option><option value="middle">Centre</option><option value="end">Right</option></select></label>${tool||node&&wrappedText(node)?input('Line spacing %','text-line-height',Math.round((tool?style.lineHeight:lineHeight(node!,size))*100),'number','min="50" max="400"'):''}${!tool?`<div class="mini-actions">${button('edit-text','Edit text')}${button('wrap-text',node&&wrappedText(node)?'Use explicit lines':'Wrap text')}</div>`:''}`,true);
  }
  // Secondary, tool-specific categories follow the core editing properties.
  if(!isFrame&&!image&&(!one||one.localName!=='use')&&e.selection.every(n=>!imageNode(n)&&n.localName!=='view')){
    const stroke=tool?style.stroke:String(value('stroke','none'));
    if(stroke!=='none'&&!(tool&&kind==='pencil'&&style.pressure))group('stroke','Stroke',`<label>Line cap<select data-property="stroke-linecap"><option value="butt">Flat</option><option value="round">Round</option><option value="square">Square</option></select></label><label>Line join<select data-property="stroke-linejoin"><option value="miter">Mitre</option><option value="round">Round</option><option value="bevel">Bevel</option></select></label>${input('Dash pattern','stroke-dasharray',String(value('stroke-dasharray',style.dash)))}`);
    if(!tool&&one&&['rect','circle','ellipse','path','text','g','svg'].includes(one.localName))group('gradient','Gradient',e.gradientControls());
  }
  if(kind==='rect')group('shape','Shape',input('Corner radius','rx',tool?style.radius:one?.getAttribute('rx')||0,'number','min="0"')+e.slotControls('radius','rx',tool?style.radius:Number(one?.getAttribute('rx')||0)));
  if(image)group('image','Image',`<label>Fit<select data-property="preserveAspectRatio"><option value="xMidYMid meet">Contain</option><option value="xMidYMid slice">Cover</option><option value="none">Stretch</option><option value="custom" disabled>Custom</option></select></label>${!tool?button('replace-image','Replace image'):''}`,true);
  if(isFrame)group('frame','Frame',`<label>Page preset<select data-property="frame-preset"><option value="">Custom · SVG units</option>${Object.keys(framePresets).map(k=>`<option>${k}</option>`).join('')}</select></label>${button('frame-orientation','Swap orientation')}`);
  if(['pen','pencil'].includes(e.tool)&&(tool||e.pen)){
    const mode=`<label>Drawing mode<select data-tool-mode aria-label="Drawing mode"><option value="pen">Pen</option><option value="pencil">Freehand</option></select></label>`;
    group('drawing','Drawing',mode+(e.tool==='pencil'?`<label>Smoothing %<input data-preference="smoothing" aria-label="Smoothing" type="number" min="0" max="100" value="${e.preferences.smoothing}"></label>${e.slotControls('smoothing','smoothing',e.preferences.smoothing)}<label class="check"><input type="checkbox" data-pressure ${style.pressure?'checked':''}>Pressure outline</label><p class="note">Stylus pressure; mouse pressure is simulated.</p>`:`<p class="note">Click for corners; drag for curves. Shift constrains to 15°. Alt breaks the tangent. Click the first anchor to close.</p>${e.pen?`<div class="mini-actions">${button('pen-finish','Finish path')}${button('pen-cancel','Cancel path')}</div>`:''}`),true);
  }
  if(one?.localName==='path'){
    let editable=false,resumable=false;try{editablePath(one.getAttribute('d')||'');editable=!one.querySelector('animate,animateMotion,animateTransform,set');pathAnchors(one.getAttribute('d')||'');resumable=editable;}catch{}
    if(editable)group('path','Path',button(e.tool==='nodes'?'exit-nodes':'edit-nodes',e.tool==='nodes'?'Finish node editing':'Edit path nodes')+(e.tool==='nodes'?`<div class="arrange-grid">${[['add','Add node'],['delete','Delete node'],['smooth','Smooth'],['corner','Corner'],['curve','Curve segment'],['line','Line segment'],['close','Open / close']].map(([action,label])=>button('node-'+action,label)).join('')}</div>`:resumable?`<div class="mini-actions">${button('pen-resume-start','Continue from start')}${button('pen-resume-end','Continue from end')}</div>`:''),e.tool==='nodes');
  }
  if(!tool&&e.graphics().length)group('arrange','Arrange',`<label>Align to<select data-property="align-target"><option value="selection">Selection bounds</option>${frames(e.root).map(f=>`<option value="${esc(f.id)}">${esc(nameOf(f))}</option>`).join('')}</select></label><div class="arrange-grid">${['left','center','right','top','middle','bottom'].map(a=>button('align-'+a,{left:'Left',center:'Centre',right:'Right',top:'Top',middle:'Middle',bottom:'Bottom'}[a]!)).join('')}</div>${e.graphics().length>=3?`<div class="mini-actions">${button('distribute-horizontal','Horizontal gaps')}${button('distribute-vertical','Vertical gaps')}</div>`:''}`);
  if(!tool)group('object','Object',`${one?input('Name','name',nameOf(one)===one.id?'':nameOf(one)):''}<div class="action-grid">${button('duplicate','Duplicate','copy')}${!isFrame?`${e.graphics().length>1?button('group','Group','group'):''}${one?.localName==='g'?button('ungroup','Ungroup','ungroup'):''}${button('front','Bring to front','front')}${button('back','Send to back','back')}`:''}${button('delete','Delete','trash')}</div>`);
  else group('general','General',`<label class="check"><input type="checkbox" data-preference="returnToSelect" ${e.preferences.returnToSelect?'checked':''}>Return to Select after drawing</label>`);
  panel.innerHTML=header+groups.join('');
  const select=(key:string,v:string)=>{const control=panel.querySelector<HTMLSelectElement>(`[data-property="${key}"]`);if(control)control.value=v;};
  select('font-style',String(value('font-style',style.fontStyle)));select('text-anchor',String(value('text-anchor',style.textAnchor)));
  select('stroke-linecap',String(value('stroke-linecap',style.lineCap)));select('stroke-linejoin',String(value('stroke-linejoin',style.lineJoin)));select('align-target',e.alignTarget);
  if(image)select('preserveAspectRatio',tool?style.fit:one&&imageViewport(one)?e.imageFitValue(one):one?.getAttribute('preserveAspectRatio')||'xMidYMid meet');
  const mode=panel.querySelector<HTMLSelectElement>('[data-tool-mode]');if(mode)mode.value=e.tool;
}
