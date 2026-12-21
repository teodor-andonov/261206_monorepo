
import {schema,parseContent,serializeContent,formatting,stateFor,mountEditor,currentBlockType} from './editor.js';
import {revealSection,toggleSection} from './sections.js';
import {BlockSelection,selectedBlocks,selectRow,moveLine,duplicateBlocks,deleteBlocks,copyBlocks,asTextSelection} from './line-commands.js';
import {linkRange,changeLink,imageAt,changeImage,insertImages,currentCodeLanguage,setCodeLanguage,tableContext,selectTable} from './rich.js';
import {createCommands,shortcutFromEvent,formatShortcut} from './commands.js';
import {defaultStyles,normalizeStyles,readDocumentStyles,defaultAppearance,normalizeAppearance,applyAppearance,loadPreferences,savePreferences} from './document-styles.js';
import {findKey,searchDocument,navigateMatch,replaceMatches} from './find.js';
import {installPanels} from './panels.js';
import {readPackage,makeParts,overwriteAssessment,exportPackage,parseDoc} from './docx.js';
import {pickOpen,pickSave,docxName,writeFile,chooseDestination,fileFormat,baseName,exportName} from './files.js';
import 'prosemirror-tables/style/tables.css';
import {installFileLaunch,registerOfflineShell} from './launch.js';
import {createOpenDocuments} from './open-documents.js';
import {readMarkdown,exportMarkdown} from './markdown-file.js';
import {readPlainText,exportPlainText} from './plain-text.js';
import {installPrint} from './print.js';
import {imagePreviewOpen} from './image-preview.js';
import {publicationHTML} from './publication.js';
import {exportSVG,exportPNG} from './publication-vector.js';
import {createLocalFiles,assertRecoveryDestination} from './local-files.js';
import {installLocalFilesPanel} from './local-files-panel.js';
const $=id=>document.getElementById(id),mount=$('editor'),title=$('title'),menu=$('menu'),format=$('format'),search=$('search');
const PREF_KEY='testlab-docx-editor-prefs-v1';
const storage=(()=>{try{return localStorage}catch{return null}})();
const prefs=loadPreferences(storage,PREF_KEY,{canvasWidth:720,outline:true,shortcuts:{},appearance:defaultAppearance});
const registry=createCommands(prefs.shortcuts&&typeof prefs.shortcuts==='object'?prefs.shortcuts:{});
let originalStyles=normalizeStyles(),panels,sourceFormat='docx',localFiles,filePanel,protectedSource=null;
prefs.appearance=normalizeAppearance(prefs.appearance);
function persistPrefs(){prefs.shortcuts=registry.overrides();savePreferences(storage,PREF_KEY,prefs)}
function applyColors(){
 const root=document.documentElement,style=root.style,c=prefs.colors;
 for(const key of ['--bg','--ink','--muted','--line','--hover','--panel','--select'])style.removeProperty(key);
 if(c&&/^#[0-9a-f]{6}$/i.test(c.background)&&/^#[0-9a-f]{6}$/i.test(c.text)){
  style.setProperty('--bg',c.background);style.setProperty('--ink',c.text);
  for(const [key,amount] of [['--muted',60],['--line',14],['--hover',7],['--panel',3],['--select',20]])style.setProperty(key,'color-mix(in srgb, '+c.text+' '+amount+'%, '+c.background+')');
 }
}
function applyPreferences(){applyColors();applyAppearance(document.querySelector('.paper'),prefs.appearance);document.documentElement.style.setProperty('--canvas-width',Math.max(440,Math.min(1200,Number(prefs.canvasWidth)||720))+'px');document.body.classList.toggle('outline-closed',prefs.outline===false);$('outlineToggle').setAttribute('aria-expanded',String(prefs.outline!==false));}
function setAppearance(next){prefs.appearance=normalizeAppearance(next);applyPreferences();persistPrefs()}
let view,dirty=false,handle=null,baseline=null,assessment={safe:true},originalName='',busy=false,noticeTimer,mode='',slash=null,active=0,visible=[],scrollAtMenu=0,menuBookmark=null,holdScroll=false;
function tell(s){$('notice').textContent=s;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,9000)}
function status(s){$('state').textContent=s}
const openDocuments=createOpenDocuments({notify:tell});
async function duplicateNotice(row){const focused=await openDocuments.focus(row);tell(focused?'Document already open. Switched to its existing window.':'Document already open in another window. Switch to it using the taskbar or Commands → Switch to open document.');return focused}
async function withDestination(target,fn){const claim=await openDocuments.reserve(target);if(claim.duplicate){await duplicateNotice(claim.duplicate);return false}try{await fn();return true}finally{await openDocuments.cancel(claim.token)}}
function refresh(mark=false){
  if(mark){dirty=true;status(assessment.safe?'Unsaved':'Unsaved · copy only');queueDraft()}
  $('crumb').textContent=title.value.trim()||'Untitled';
  document.title=(title.value.trim()||'Untitled')+' — Doc Editor';
  const nav=$('headings');nav.replaceChildren();
  for(const h of view.dom.querySelectorAll('h1,h2,h3,h4,h5,h6')){
    const b=document.createElement('button');b.textContent=[...h.childNodes].filter(n=>!(n.nodeType===1&&n.classList.contains('section-toggle'))).map(n=>n.textContent).join('')||'Untitled heading';b.style.paddingLeft=(8+(Number(h.tagName[1])-1)*12)+'px';
    b.onclick=()=>{try{revealSection(view,view.posAtDOM(h,0)-1)}catch{}h.scrollIntoView({behavior:'smooth',block:'center'});$('outline').classList.remove('show')};nav.append(b)
  }
  if(!nav.children.length){const x=document.createElement('div');x.className='empty';x.textContent='Headings appear here';nav.append(x)}
}
function queueDraft(){if(localFiles&&view&&dirty)localFiles.schedule({name:title.value,format:sourceFormat,doc:view.state.doc.toJSON(),sourceName:protectedSource?.name||originalName,sourceHandle:protectedSource?.handle||handle})}
function clean(s){dirty=false;localFiles?.clearCurrent().catch(()=>{});status(s);refresh()}
function canReplace(){return !dirty||confirm('Discard unsaved changes? Save a copy first if needed.')}
function guard(fn){return async(...args)=>{if(busy)return;busy=true;try{return await fn(...args)}catch(e){if(e.name!=='AbortError')tell(e.message||String(e))}finally{busy=false}}}
function reset(doc,name,newHandle=null,bytes=null,check={safe:true},sourceName='',styles=defaultStyles,sourceType='docx'){
  protectedSource=null;sourceFormat=sourceType;hideMenu();panels?.closeAll();originalStyles=normalizeStyles(styles);view.updateState(stateFor(doc,registry));title.value=name;handle=newHandle;baseline=bytes;assessment=check;originalName=sourceName||newHandle?.name||'';
  clean(check.safe?(newHandle?'Opened local file':'New document'):'Copy only');refresh();
}
const fresh=guard(async()=>{if(!canReplace())return;reset(schema.topNodeType.createAndFill(),'');await openDocuments.adopt(null);view.focus()});
function apply(id){const fn=formatting[id];if(!fn)return false;if(!['undo','redo','p','h1','h2','h3','h4','h5','h6','bullet','number','checklist','quote','codeBlock'].includes(id))asTextSelection(view);else if(view.state.selection instanceof BlockSelection&&selectedBlocks(view.state)[0]?.node.type.name!=='list_item'&&!['undo','redo'].includes(id))asTextSelection(view);const ok=fn(view.state,view.dispatch,view);view.focus();updateFormat();return ok}
const blockDefs=[['p','Text','¶','Plain paragraph'],['h1','Heading 1','H1','Large heading'],['h2','Heading 2','H2','Section heading'],['h3','Heading 3','H3','Subheading'],['h4','Heading 4','H4','Subheading'],['h5','Heading 5','H5','Subheading'],['h6','Heading 6','H6','Subheading'],['bullet','Bulleted list','•','Unordered list'],['number','Numbered list','1.','Ordered list'],['checklist','Checklist','☐','Task list'],['divider','Divider','—','Horizontal rule'],['codeBlock','Code block','<>','Monospace block'],['quote','Quote','“','Indented quote'],['table','Table','▦','Two columns']];
const markDefs=[['bold','Bold','B','Mod-b'],['italic','Italic','I','Mod-i'],['underline','Underline','U','Mod-u'],['strikeThrough','Strikethrough','S',null],['highlight','Highlight','▧',null],['inlineCode','Inline code','<>',null],['superscript','Superscript','x²',null],['subscript','Subscript','x₂',null]];
for(const [id,label,glyph,detail] of blockDefs)registry.add({id,label,glyph,detail,group:'block',run:()=>apply(id)});
for(const [id,label,glyph,key] of markDefs)registry.add({id,label,glyph,key,group:'mark',run:()=>apply(id)});
for(const c of [
  {id:'selectBlock',label:'Select block',glyph:'□',run:()=>{const r=selectedBlocks(view.state)[0];if(r)selectRow(view,r)}},
  {id:'moveUp',label:'Move line up',glyph:'↑',key:'Alt-ArrowUp',run:()=>moveLine(view,-1)},
  {id:'moveDown',label:'Move line down',glyph:'↓',key:'Alt-ArrowDown',run:()=>moveLine(view,1)},
  {id:'duplicateBlock',label:'Duplicate block',glyph:'⧉',run:()=>duplicateBlocks(view.state,view.dispatch)},
  {id:'copyBlock',label:'Copy block',glyph:'▤',run:()=>copyBlocks(view).then(()=>tell('Block copied')).catch(e=>tell(e.message))},
  {id:'deleteBlock',label:'Delete block',glyph:'×',run:()=>deleteBlocks(view.state,view.dispatch)},
  {id:'indent',label:'Indent',glyph:'→',run:()=>apply('indent')},
  {id:'outdent',label:'Outdent',glyph:'←',run:()=>apply('outdent')},
  {id:'collapse',label:'Collapse / expand section',glyph:'⌄',run:()=>{const r=selectedBlocks(view.state)[0];if(r)toggleSection(view,r.from)}}
])registry.add({...c,group:'action'});
const imagePicker=document.createElement('input');imagePicker.type='file';imagePicker.accept='image/png,image/jpeg,image/gif';imagePicker.multiple=true;imagePicker.hidden=true;document.body.append(imagePicker);
imagePicker.onchange=()=>{const files=[...imagePicker.files];imagePicker.value='';if(files.length)insertImages(view,files,tell)};
function insertImage(){asTextSelection(view);imagePicker.click()}
const detail=$('detail'),detailFields=$('detailFields');
function detailDialog(name,fields,onApply,{remove=null}={}){
  const bookmark=view.state.selection.getBookmark(),doc=view.state.doc,y=window.scrollY;
  $('detailTitle').textContent=name;detailFields.replaceChildren();$('detailError').textContent='';
  const inputs=new Map();
  for(const f of fields){
    const label=document.createElement('label');label.textContent=f.label;
    let input;
    if(f.options){input=document.createElement('select');for(const v of f.options){const o=document.createElement('option');o.value=v;o.textContent=v;input.append(o)}}
    else{input=document.createElement(f.multiline?'textarea':'input');if(!f.multiline)input.type=f.type||'text';if(f.min!==undefined)input.min=f.min;if(f.max!==undefined)input.max=f.max;if(f.placeholder)input.placeholder=f.placeholder}
    input.value=f.value??'';label.append(input);detailFields.append(label);inputs.set(f.id,input);
  }
  const restore=()=>{
    if(view.state.doc!==doc)throw Error('Document changed. Reopen this editor.');
    view.dispatch(view.state.tr.setSelection(bookmark.resolve(doc)).setMeta('addToHistory',false));
  };
  function finish(){detail.close();view.focus();window.scrollTo(0,y)}
  $('detailForm').onsubmit=e=>{e.preventDefault();try{restore();onApply(Object.fromEntries([...inputs].map(([k,v])=>[k,v.value])));finish()}catch(e){$('detailError').textContent=e.message}};
  $('detailRemove').hidden=!remove;
  $('detailRemove').onclick=()=>{try{restore();remove();finish()}catch(e){$('detailError').textContent=e.message}};
  $('detailCancel').onclick=finish;
  detail.oncancel=e=>{e.preventDefault();finish()};
  detail.showModal();inputs.values().next().value?.focus({preventScroll:true});
}
function linkDialog(){
  asTextSelection(view);const range=linkRange(view.state);
  detailDialog('Link',[{id:'url',label:'URL',value:range.href,placeholder:'https://example.com'},...(range.from===range.to?[{id:'label',label:'Text (optional)',value:''}]:[])],v=>changeLink(view,v.url,v.label),{remove:range.href?()=>changeLink(view,''):null});
}
function imageDialog(){
  const selected=imageAt(view.state);if(!selected){tell('Select an image first.');return}
  const a=selected.node.attrs;
  detailDialog('Image',[{id:'alt',label:'Alternative text',value:a.alt},{id:'caption',label:'Caption',value:a.caption,multiline:true},{id:'width',label:'Width (px)',type:'number',min:1,max:12000,value:a.width},{id:'align',label:'Alignment',value:a.align,options:['left','center','right']}],v=>{
    const width=Number(v.width);if(!Number.isFinite(width)||width<1||width>12000||width*a.height/a.width>12000)throw Error('Enter a valid width (maximum image dimension 12000 px).');
    changeImage(view,{alt:v.alt,caption:v.caption,align:v.align,width,height:Math.max(1,Math.round(width*a.height/a.width))});
  });
}
function codeDialog(){
  const lang=currentCodeLanguage(view.state);if(lang===null){tell('Place the caret inside a code block.');return}
  detailDialog('Code language',[{id:'lang',label:'Language (optional)',value:lang,placeholder:'javascript'}],v=>setCodeLanguage(view,v.lang));
}
registry.add({id:'image',label:'Image',glyph:'▧',detail:'Embed local image',group:'block',run:insertImage});
registry.add({id:'link',label:'Insert / edit link',glyph:'↗',key:'Mod-k',group:'mark',run:linkDialog});
registry.add({id:'removeLink',label:'Remove link',glyph:'×',group:'mark',run:()=>changeLink(view,'')});
registry.add({id:'imageOptions',label:'Image properties',glyph:'▧',group:'imageAction',run:imageDialog});
registry.add({id:'codeLanguage',label:'Code language',glyph:'<>',group:'codeAction',run:codeDialog});
const tableCommands=[['addRowBefore','Insert row above','↑'],['addRowAfter','Insert row below','↓'],['deleteRow','Delete row','×'],['addColumnBefore','Insert column left','←'],['addColumnAfter','Insert column right','→'],['deleteColumn','Delete column','×'],['mergeCells','Merge selected cells','⊞'],['splitCell','Split cell','⊟'],['toggleHeaderRow','Toggle header row','▤'],['deleteTable','Delete table','×']];
for(const [id,label,glyph] of tableCommands)registry.add({id,label,glyph,group:'tableAction',run:()=>apply(id)||tell('Select the relevant table cells first.')});
registry.add({id:'selectTable',label:'Select table cells',glyph:'▦',group:'tableAction',run:()=>selectTable(view)});
const openFile=guard(async(file,newHandle=null,{associated=false}={})=>{
  if(!file)return;
  const claim=await openDocuments.reserve(newHandle);
  if(claim.alreadyHere){window.focus();tell('This document is already open here.');return true}
  if(claim.duplicate){const focused=await duplicateNotice(claim.duplicate);if(focused&&associated&&!dirty&&!handle&&!baseline&&!view.state.doc.textContent&&!filePanel?.active())window.close();return true}
  try{
  if(!canReplace())return;
  const before=view.state.doc, beforeTitle=title.value;
  const kind=fileFormat(file.name);if(!kind)throw Error('Choose a .docx, .md or .txt file.');
  if(file.size>100*1024*1024)throw Error('Document exceeds 100 MB limit.');
  const bytes=await file.arrayBuffer();
  if(kind==='txt'){
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),doc=readPlainText(text);
    if((before!==view.state.doc||beforeTitle!==title.value)&&!canReplace())return;
    reset(doc,baseName(file.name),newHandle,bytes,{safe:true},file.name,defaultStyles,'txt');
    await openDocuments.adopt(claim.token);
    if(newHandle)localFiles?.remember(newHandle,kind).catch(()=>{});else{clean('Opened copy');tell('Browser opened a copy without a writable file handle. Save creates a separate file.')}
    return true;
  }
  if(kind==='md'){
    const parsed=await readMarkdown(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),roundtrip=await exportMarkdown(parsed.doc);
    if((before!==view.state.doc||beforeTitle!==title.value)&&!canReplace())return;
    const warnings=[...new Set([...parsed.warnings,...roundtrip.warnings])];
    reset(parsed.doc,baseName(file.name),newHandle,bytes,{safe:!warnings.length,warnings},file.name,defaultStyles,'md');
    if(!newHandle&&!warnings.length){clean('Opened copy');tell('Browser opened a copy without a writable file handle. Save downloads or creates a separate file.')}
    await openDocuments.adopt(claim.token);
    if(newHandle)localFiles?.remember(newHandle,kind).catch(()=>{});
    if(warnings.length)tell('Markdown is copy-only: '+warnings.join(' '));
    return true;
  }
  const pkg=await readPackage(bytes),doc=parseContent(pkg.fragment);
  if((before!==view.state.doc||beforeTitle!==title.value)&&!canReplace())return;
  const check=overwriteAssessment(pkg,makeParts(serializeContent(doc),pkg.styles));
  reset(doc,file.name.replace(/\.docx$/i,''),newHandle,bytes,check,file.name,pkg.styles);
  if(!newHandle&&check.safe){clean('Opened copy');tell('Browser opened a copy without a writable file handle. Save downloads or creates a separate file.')}
  await openDocuments.adopt(claim.token);
  if(newHandle)localFiles?.remember(newHandle,kind).catch(()=>{});
  if(!check.safe)tell('This Word file includes XML or package parts outside the verified subset. Editing is available, but save a separate copy.');
  return true;
  }finally{await openDocuments.cancel(claim.token)}
});
async function requestOpen(){
  if(busy)return;
  try{
    if(!globalThis.showOpenFilePicker){$('file').click();return}
    const picked=await pickOpen();if(picked)await openFile(picked.file,picked.handle);
  }catch(e){if(e.name==='AbortError')return;if(e.name==='SecurityError'||e.name==='NotSupportedError')$('file').click();else tell(e.message)}
}
function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  tell('Download requested. The browser controls the destination; the editor cannot verify that it was written.');
}
function checkedParts(doc,outputStyles){
  const parts=makeParts(serializeContent(doc),outputStyles);
  const reconstructed=parseContent(parseDoc(new Map(Object.entries(parts))));
  if(JSON.stringify(readDocumentStyles(new Map(Object.entries(parts))))!==JSON.stringify(outputStyles))throw Error('Document styles cannot round-trip.');
  if(!doc.eq(reconstructed))throw Error('This document structure cannot yet round-trip through DOCX. Simplify it before saving.');
  return parts;
}
const saveDoc=guard(async(as=false)=>{
  const revision=view.state.doc,revisionTitle=title.value,detached=!!baseline&&!handle,fixedStyles=normalizeStyles(defaultStyles);
  let target=handle,format=sourceFormat;
  const initialMD=format==='md'?await exportMarkdown(revision):null;
  const copyOnly=!assessment.safe||!!initialMD&&!initialMD.safe;
  if(as||!target||copyOnly){
    if(copyOnly&&!confirm('Some source content cannot be safely overwritten. Save a separate editable copy? '+(assessment.warnings||[]).concat(initialMD?.warnings||[]).join(' ')))return;
    const name=exportName(revisionTitle+(copyOnly||detached||protectedSource?' copy':''),format);
    target=await pickSave(name,globalThis,format,true);
    if(!target){
      if(globalThis.showSaveFilePicker)return;
      const choice=prompt('Save as format: docx, md or txt',format);if(choice===null)return;
      format=choice.trim().toLowerCase();if(!['docx','md','txt'].includes(format))throw Error('Choose docx, md or txt.');
      if(!confirm('Download a separate file? Do not replace the original if it cannot be safely overwritten.'))return;
    }else format=fileFormat(target.name);
  }
  if(!format)throw Error('Choose a .docx, .md or .txt filename.');
  if(target){
    await assertRecoveryDestination(target,protectedSource);
    if(detached&&target.name.toLowerCase()===originalName.toLowerCase())throw Error('Choose a different filename for the copy.');
  }
  const claim=await openDocuments.reserve(target);
  if(claim.duplicate){await duplicateNotice(claim.duplicate);return}
  try{
  const expected=target?await chooseDestination(target,handle,{...assessment,safe:!copyOnly},baseline):null;
  const outputStyles=expected!==null&&format==='docx'?originalStyles:fixedStyles;
  let blob,lossy=false;
  if(format==='md'){
    const md=format===sourceFormat&&initialMD?initialMD:await exportMarkdown(revision);
    if(!md.safe){if(expected!==null)throw Error('Markdown cannot preserve: '+md.warnings.join(' ')+' Save As a separate file.');if(!confirm('Markdown export limitations:\n'+md.warnings.join('\n')+'\nSave a separate copy?'))return;lossy=true}
    blob=md.blob;
  }else if(format==='txt'){
    const previous=expected!==null?new TextDecoder().decode(expected):'',ending=previous.includes('\r\n')&&!previous.replace(/\r\n/g,'').includes('\n')?'\r\n':'\n';
    const plain=exportPlainText(revision,ending);
    if(!plain.plain){if(expected!==null)throw Error('Plain text cannot retain formatting or images. Use Save As to save a rich document, or a separate TXT copy.');if(!confirm('TXT cannot retain formatting, images or structured blocks. Save a separate plain-text copy?'))return;lossy=true}
    blob=plain.blob;
  }else blob=exportPackage(checkedParts(revision,outputStyles));
  if(!target){download(blob,exportName(revisionTitle+(copyOnly||detached||protectedSource?' copy':''),format));return}
  await writeFile(target,blob,expected);
  localFiles?.remember(target,format).catch(()=>{});
  if(lossy){tell('Saved separate copy with format limitations. Current document remains unchanged.');return}
  await openDocuments.adopt(claim.token);
  handle=target;baseline=await blob.arrayBuffer();assessment={safe:true};originalName=target.name;sourceFormat=format;originalStyles=outputStyles;protectedSource=null;
  if(revisionTitle===title.value)title.value=baseName(target.name);
  if(revision===view.state.doc&&title.value===baseName(target.name))clean('Saved');else{dirty=true;status('Unsaved');queueDraft()}
  tell('Saved '+originalName);
  }finally{await openDocuments.cancel(claim.token)}
});
const exportMd=guard(async(mode='embedded')=>{
  const name=baseName(title.value),format=mode==='assets'?'zip':'md',result=await exportMarkdown(view.state.doc,mode,name);
  if(result.warnings.length&&!confirm('Markdown export limitations:\n'+result.warnings.join('\n')+'\nExport a separate copy?'))return;
  const target=await pickSave(exportName(name,format),globalThis,format);
  if(!target){if(!globalThis.showSaveFilePicker)download(result.blob,exportName(name,format));return}
  if(!target.name.toLowerCase().endsWith('.'+format))throw Error('Choose a .'+format+' filename.');
  if(handle&&(target===handle||await target.isSameEntry(handle))||!handle&&baseline&&target.name.toLowerCase()===originalName.toLowerCase())throw Error('Export to a different file; use Save for the current document.');
  await assertRecoveryDestination(target,protectedSource);
  await withDestination(target,async()=>{await writeFile(target,result.blob);tell('Exported '+target.name)});
});
const exportPublication=guard(async(format)=>{
 const doc=view.state.doc,name=baseName(title.value);
 // Acquire the destination while user activation is available, before layout work.
 const target=await pickSave(exportName(name,format),globalThis,format);
 if(!target&&globalThis.showSaveFilePicker)return;
 if(target){
  if(!target.name.toLowerCase().endsWith('.'+format))throw Error('Choose a .'+format+' filename.');
  if(handle&&(target===handle||await target.isSameEntry(handle))||!handle&&baseline&&target.name.toLowerCase()===originalName.toLowerCase())throw Error('Export to a separate file.');
  await assertRecoveryDestination(target,protectedSource);
 }
 let blob;
 if(format==='html')blob=new Blob([publicationHTML(doc,name)],{type:'text/html;charset=utf-8'});
 else if(format==='svg')blob=(await exportSVG(doc)).blob;
 else {const output=await exportPNG(doc,size=>confirm('This document exceeds the default PNG size budget. Export at '+size.width+' × '+size.height+' pixels instead?'));if(!output)return;blob=output.blob}
 if(target){await withDestination(target,async()=>{await writeFile(target,blob);tell('Exported '+target.name)})}else download(blob,exportName(name,format));
});
const exportWord=guard(async()=>{
  const name=exportName(title.value,'docx'),blob=exportPackage(checkedParts(view.state.doc,normalizeStyles(defaultStyles))),target=await pickSave(name);
  if(!target){if(!globalThis.showSaveFilePicker)download(blob,name);return}
  if(fileFormat(target.name)!=='docx'||handle&&(target===handle||await target.isSameEntry(handle))||!handle&&baseline&&target.name.toLowerCase()===originalName.toLowerCase())throw Error('Choose a separate .docx file.');
  await assertRecoveryDestination(target,protectedSource);
  await withDestination(target,async()=>{await writeFile(target,blob);tell('Exported '+target.name)});
});
for(const c of [
  {id:'new',label:'New document',glyph:'+',run:fresh},
  {id:'recoverDrafts',label:'Recover unsaved work',glyph:'↺',run:()=>filePanel.show('drafts')},
  {id:'recentFiles',label:'Recent files',glyph:'◷',run:()=>filePanel.show('recent')},
  {id:'switchOpen',label:'Switch to open document',glyph:'↗',run:guard(async()=>{const focused=await openDocuments.retryFocus();tell(focused===null?'No previous open document to switch to.':focused?'Switched to existing window.':'Browser could not switch windows. Use the taskbar or window switcher.')})},
  {id:'open',label:'Open document',glyph:'↗',key:'Mod-o',run:requestOpen},
  {id:'save',label:'Save document',glyph:'↓',key:'Mod-s',run:()=>saveDoc()},
  {id:'saveAs',label:'Save As',glyph:'↘',key:'Mod-Shift-s',run:()=>saveDoc(true)},
  {id:'exportMarkdown',label:'Export Markdown (embedded images)',glyph:'↓',run:()=>exportMd()},
  {id:'exportMarkdownAssets',label:'Export Markdown + images (ZIP)',glyph:'↓',run:()=>exportMd('assets')},
  {id:'exportDOCX',label:'Export DOCX copy',glyph:'↓',run:exportWord},
  {id:'exportPDF',label:'Export PDF',glyph:'↓',run:()=>printDocument()},
  {id:'exportHTML',label:'Export HTML',glyph:'↓',run:()=>exportPublication('html')},
  {id:'exportSVG',label:'Export SVG',glyph:'↓',run:()=>exportPublication('svg')},
  {id:'exportPNG',label:'Export PNG',glyph:'↓',run:()=>exportPublication('png')},
  {id:'undo',label:'Undo',glyph:'↶',key:'Mod-z',run:()=>apply('undo')},
  {id:'redo',label:'Redo',glyph:'↷',key:'Mod-Shift-z',run:()=>apply('redo')},
  {id:'commands',label:'Command palette',glyph:'…',key:'Mod-p',run:()=>showMenu('all')},
  {id:'find',label:'Find / replace',glyph:'⌕',key:'Mod-f',run:()=>panels.open('find')},
  {id:'settings',label:'Settings',glyph:'⚙',run:()=>panels.open('settings')},
  {id:'shortcuts',label:'Keyboard shortcuts',glyph:'⌨',run:()=>panels.open('shortcuts')},
  {id:'outline',label:'Toggle outline',glyph:'☰',run:toggleOutline},
  {id:'about',label:'About',glyph:'?',run:()=>$('help').showModal()}
])registry.add({...c,group:'action'});
function toggleOutline(){if(matchMedia('(max-width:900px)').matches){const show=$('outline').classList.toggle('show');$('outlineToggle').setAttribute('aria-expanded',String(show))}else{prefs.outline=prefs.outline===false;applyPreferences();persistPrefs()}}
registry.add({id:'queuedFile',label:'Open queued file',glyph:'↗',group:'action',run:()=>{if(fileLaunch.count())fileLaunch.next();else tell('No associated files waiting.')}});
registry.add({id:'discardQueued',label:'Discard queued file',glyph:'×',group:'action',run:()=>{if(fileLaunch.count()&&confirm('Discard the next waiting file launch? The file itself is unchanged.')){fileLaunch.discard();tell('Queued file discarded.')}}});
registry.validate();
function slashTrigger(v){return !v.composing&&menu.hidden&&v.state.selection.empty&&v.state.selection.$from.parent.type===schema.nodes.paragraph&&v.state.selection.$from.parent.content.size===0}
const seed=mount.cloneNode(true);mount.replaceChildren();view=mountEditor(mount,parseContent(seed),registry,(changed)=>{refresh(changed);updateFormat();if(typeof richBar!=='undefined')updateRichBar();panels?.updateFind()},{handleKeyDown(v,e){if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&slashTrigger(v)){e.preventDefault();showMenu('slash',v.coordsAtPos(v.state.selection.from));return true}return false},handleTextInput(v,from,to,text){if(text==='/'&&from===to&&slashTrigger(v)){v.dispatch(v.state.tr.setMeta('addToHistory',false));showMenu('slash',v.coordsAtPos(from));return true}return false},handleScrollToSelection:()=>holdScroll,onError:tell});
const richBar=$('richBar');
panels=installPanels({view,registry,prefs,persistPrefs,applyPreferences,getAppearance:()=>prefs.appearance,setAppearance,hideMenu,tell});
applyPreferences();
localFiles=createLocalFiles({notify:tell});
const recover=guard(async(key)=>{
 if(!canReplace())return false;
 let recovered=false;
 await localFiles.useDraft(key,async record=>{
  const doc=schema.nodeFromJSON(record.doc);doc.check();
  reset(doc,record.name||'Untitled',null,null,{safe:true},'',defaultStyles,['md','txt'].includes(record.format)?record.format:'docx');
  await openDocuments.adopt(null);
  protectedSource={name:record.sourceName||'',handle:record.sourceHandle||null};
  refresh(true);
  // Keep the previous snapshot if the new recovery write fails.
  await localFiles.flush();
  recovered=true;return true;
 });
 if(recovered){tell('Recovered an unsaved copy. Save as a separate file.');view.focus()}
 return recovered;
});
filePanel=installLocalFilesPanel({store:localFiles,recover,openFile,pickOpen:requestOpen,notify:tell});
localFiles.drafts().then(rows=>{if(rows.length&&!dirty&&!handle&&!busy)filePanel.show('drafts')}).catch(e=>tell('Local recovery unavailable: '+e.message));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&dirty)localFiles.flush().catch(()=>{})});
window.addEventListener('pagehide',()=>{if(dirty)localFiles.flush().catch(()=>{})});
const fileLaunch=installFileLaunch({canOpen:()=>!busy&&!dirty&&!handle&&!baseline&&!filePanel.active()&&!imagePreviewOpen(),open:(file,h)=>openFile(file,h,{associated:true}),notify:tell});
registerOfflineShell();
const printDocument=installPrint(()=>view.state.doc,tell);
function updateRichBar(){
  if(!view||!menu.hidden||detail.open||panels?.active()){richBar.hidden=true;return}
  const mode=imageAt(view.state)?'image':tableContext(view.state)?'table':currentCodeLanguage(view.state)!==null?'code':null;
  richBar.hidden=!mode;if(!mode)return;
  for(const b of richBar.querySelectorAll('button'))b.hidden=b.dataset.rich!==mode;
  const sel=view.state.selection,anchor=imageAt(view.state)?view.nodeDOM(sel.from):tableContext(view.state)?view.domAtPos(sel.from).node.parentElement?.closest('table'):null;
  const rect=anchor?.getBoundingClientRect?.()||view.coordsAtPos(sel.from);
  richBar.style.left=Math.max(8,Math.min(rect.left,innerWidth-richBar.offsetWidth-8))+'px';richBar.style.top=Math.max(50,Math.min(rect.top-32,innerHeight-richBar.offsetHeight-8))+'px';
}
richBar.onmousedown=e=>e.preventDefault();richBar.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.cmd==='tableMenu')showMenu('tableAction',b.getBoundingClientRect());else registry.run(b.dataset.cmd)};
function hideMenu(){menu.hidden=true;slash=null;menuBookmark=null;menu.classList.remove('type-menu')}
function showMenu(next,rect=null){
  panels?.closeAll();mode=next;richBar.hidden=true;scrollAtMenu=window.scrollY;menuBookmark=view.state.selection.getBookmark();format.hidden=next!=='formatBlock';menu.hidden=false;menu.classList.toggle('type-menu',next==='formatBlock');search.hidden=next==='formatBlock';search.value='';active=0;renderMenu();$('items').scrollTop=0;
  const x=rect?.left??innerWidth-290,y=rect?.bottom??55;
  menu.style.left=Math.max(8,Math.min(x,innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top=Math.max(50,Math.min(y+4,innerHeight-menu.offsetHeight-8))+'px';if(next==='formatBlock'){menu.tabIndex=-1;menu.focus({preventScroll:true})}else search.focus({preventScroll:true});
}
function renderMenu(){
  const q=search.value.toLowerCase();
  visible=(mode==='slash'?registry.list('block'):mode==='tableAction'?registry.list('tableAction'):mode==='formatBlock'?registry.list('block').filter(c=>!['divider','image','table'].includes(c.id)):registry.list()).filter(c=>(c.label+' '+(c.detail||'')).toLowerCase().includes(q));
  active=Math.min(active,Math.max(0,visible.length-1));$('items').replaceChildren();
  visible.forEach((c,i)=>{const b=document.createElement('button');b.className=i===active?'active':'';const icon=document.createElement('span');icon.className='glyph';icon.textContent=c.glyph;const label=document.createElement('span');label.textContent=c.label;if(mode!=='formatBlock')b.append(icon);b.append(label);if(mode==='formatBlock'&&c.id===currentBlockType(view.state)){const tick=document.createElement('span');tick.className='type-tick';tick.textContent='✓';b.append(tick)}if(c.key){const k=document.createElement('small');k.textContent=formatShortcut(c.key);b.append(k)}b.onclick=()=>choose(i);$('items').append(b)});
  if(!visible.length)$('items').textContent='No commands';
}
function restoreMenuSelection(){
  const bookmark=menuBookmark,y=scrollAtMenu;
  hideMenu();holdScroll=true;
  if(bookmark)try{view.dispatch(view.state.tr.setSelection(bookmark.resolve(view.state.doc)).setMeta('addToHistory',false))}catch{}
  view.focus();window.scrollTo(0,y);
  return ()=>{window.scrollTo(0,y);requestAnimationFrame(()=>{window.scrollTo(0,y);holdScroll=false})};
}
function choose(i){
  const c=visible[i];if(!c)return;
  const preserve=mode==='slash'||mode==='tableAction'||mode==='formatBlock';
  if(preserve){const restore=restoreMenuSelection();try{registry.run(c.id)}finally{restore()}}
  else{hideMenu();registry.run(c.id)}
}
search.oninput=()=>{active=0;renderMenu();$('items').scrollTop=0};
function menuKey(e){
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();active=(active+(e.key==='ArrowDown'?1:-1)+visible.length)%Math.max(1,visible.length);renderMenu();$('items').children[active]?.scrollIntoView({block:'nearest'})}
  else if(e.key==='Enter'){e.preventDefault();choose(active)}
  else if(e.key==='Escape'){restoreMenuSelection()()}
}
search.onkeydown=menuKey;menu.onkeydown=e=>{if(e.target!==search)menuKey(e)};
let selectingText=false;
view.dom.addEventListener('pointerdown',e=>{if(e.button===0){selectingText=true;format.hidden=true}});
document.addEventListener('pointerup',()=>{if(selectingText){selectingText=false;requestAnimationFrame(updateFormat)}});
document.addEventListener('pointercancel',()=>{selectingText=false});
function updateFormat(){
  if(!view)return;if(selectingText){format.hidden=true;return}if(!menu.hidden&&mode==='formatBlock')return;
  if(!menu.hidden||panels?.active()||detail.open||view.state.selection instanceof BlockSelection||view.state.selection.empty||(!view.hasFocus()&&!format.contains(document.activeElement))){format.hidden=true;return}
  const {from,to}=view.state.selection;const a=view.coordsAtPos(from),b=view.coordsAtPos(to);
  if(a.bottom<48||b.top>innerHeight){format.hidden=true;return}
  format.hidden=false;
  const type=registry.list('block').find(c=>c.id===currentBlockType(view.state));format.querySelector('[data-cmd=formatBlock]').textContent=(type?.label||'Text')+' ⌄';
  const markNames={bold:'strong',italic:'em',underline:'underline',strikeThrough:'strike',highlight:'highlight',inlineCode:'code',link:'link',superscript:'superscript',subscript:'subscript'};
  for(const b of format.querySelectorAll('[data-cmd]')){const mark=schema.marks[markNames[b.dataset.cmd]];if(mark)b.setAttribute('aria-pressed',String(view.state.doc.rangeHasMark(from,to,mark)))}
  format.style.left=Math.max(8,Math.min((a.left+b.right-format.offsetWidth)/2,innerWidth-format.offsetWidth-8))+'px';
  format.style.top=Math.max(54,Math.min(a.top>54+format.offsetHeight?a.top-format.offsetHeight-8:b.bottom+8,innerHeight-format.offsetHeight-8))+'px';
}
document.addEventListener('selectionchange',()=>{updateFormat();updateRichBar()});
window.addEventListener('scroll',()=>{updateRichBar();updateFormat()},{passive:true});window.addEventListener('resize',()=>{updateRichBar();updateFormat()});
format.onmousedown=e=>e.preventDefault();format.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.cmd==='formatBlock')showMenu('formatBlock',b.getBoundingClientRect());else{if(!menu.hidden&&mode==='formatBlock'){const restore=restoreMenuSelection();try{registry.run(b.dataset.cmd)}finally{restore()}}else registry.run(b.dataset.cmd);requestAnimationFrame(updateFormat)}};
format.onkeydown=e=>{if(e.key==='Escape'){format.hidden=true;view.focus()}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const buttons=[...format.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);buttons[(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length].focus({preventScroll:true})}};
document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!format.contains(e.target)&&!$('commands').contains(e.target))hideMenu();if(!format.contains(e.target)&&!menu.contains(e.target)&&!view.dom.contains(e.target))format.hidden=true});
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||detail.open||imagePreviewOpen()||$('help').open||filePanel?.active()||panels?.isCapturing())return;
  const id=registry.match(e);if(!id)return;
  const global=['open','save','saveAs','commands','find','settings','shortcuts','outline','new','about'];
  if(!view.dom.contains(e.target)&&!format.contains(e.target)&&!global.includes(id))return;
  if(panels?.active()&&!global.includes(id))return;
  e.preventDefault();e.stopPropagation();registry.run(id);
},true);
// The title is the filename display, not an independently editable field.
$('commands').onclick=()=>registry.run('commands');$('open').onclick=()=>registry.run('open');$('save').onclick=()=>registry.run('save');$('outlineToggle').onclick=toggleOutline;$('findButton').onclick=()=>registry.run('find');$('settingsButton').onclick=()=>registry.run('settings');$('shortcutsButton').onclick=()=>registry.run('shortcuts');
$('file').onchange=()=>{const f=$('file').files[0];$('file').value='';if(f)openFile(f)};
document.addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{const f=e.dataTransfer.files[0];if(f){e.preventDefault();if(f.type.startsWith('image/')){if(!view.dom.contains(e.target))insertImages(view,[...e.dataTransfer.files].filter(x=>x.type.startsWith('image/')),tell);return}if(!fileFormat(f.name)){tell('Choose a .docx, .md or .txt file.');return}const item=e.dataTransfer.items?.[0];if(item?.getAsFileSystemHandle){item.getAsFileSystemHandle().then(h=>openFile(f,h?.kind==='file'?h:null)).catch(()=>openFile(f))}else openFile(f)}});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
refresh();
