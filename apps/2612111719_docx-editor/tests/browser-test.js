
import {schema,parseContent,serializeContent,formatting,stateFor,mountEditor,currentBlockType} from '../editor.js';
import {makeParts,parseDoc,readPackage,overwriteAssessment,exportPackage} from '../docx.js';
import {createCommands} from '../commands.js';
import {changeLink,linkRange,insertImages,changeImage,imageAt,spreadsheetRows,pasteSpreadsheet,setCodeLanguage,selectTable} from '../rich.js';
import {bytesToData,dataToBytes} from '../images.js';
import {CellSelection,TableMap} from 'prosemirror-tables';
import {normalizeStyles,readDocumentStyles,defaultStyles} from '../document-styles.js';
import {findMatches,findKey,searchDocument,navigateMatch,replaceMatches} from '../find.js';
import {TextSelection,NodeSelection} from 'prosemirror-state';
import {markdownFragment,markdownInput,sanitizeHTML,looksLikeMarkdown} from '../markdown.js';
import {moveLine,selectedBlocks,selectRow,duplicateBlocks,deleteBlocks,BlockSelection} from '../line-commands.js';
import {toggleSection,toggleTask,collapsedAt,topBlocks} from '../sections.js';
import {writeFile,chooseDestination} from '../files.js';
const out=document.querySelector('output');
function check(condition,message){if(!condition)throw Error(message);out.textContent+=message+'\n'}
try{
 const template=document.createElement('template');
 template.innerHTML='<p>Plain <strong>bold</strong> <em>italic</em> <u>underline</u> <s>strike</s></p><h1>Heading</h1><h2>Section</h2><ul><li><p>One</p></li><li><p>Two</p></li></ul><ol><li><p>Numbered</p></li></ol><blockquote><p>Quote</p></blockquote><table><tbody><tr><th><p>Header</p></th><th><p>Header 2</p></th></tr><tr><td><p>Cell</p></td><td><p></p></td></tr></tbody></table><p></p>';
 const doc=parseContent(template.content);
 const parts=makeParts(serializeContent(doc));
 const restored=parseContent(parseDoc(new Map(Object.entries(parts))));
 check(doc.eq(restored),'Model/XML round-trip'+(doc.eq(restored)?'':'\noriginal: '+JSON.stringify(doc.toJSON())+'\nrestored: '+JSON.stringify(restored.toJSON())));
 const pkg=await readPackage(await exportPackage(parts).arrayBuffer());
 check(overwriteAssessment(pkg,makeParts(serializeContent(parseContent(pkg.fragment)))).safe,'Canonical package accepted');
 pkg.names.add('word/comments.xml');check(!overwriteAssessment(pkg,parts).safe,'Unsupported part requires copy');
 const view=mountEditor(document.querySelector('#mount'),doc,createCommands(),()=>{});
 view.dispatch(view.state.tr.insertText('Edited ',1));
 check(view.state.doc.textContent.startsWith('Edited '),'Real editor transaction');
 formatting.undo(view.state,view.dispatch,view);check(view.state.doc.eq(doc),'Undo restores model');
 formatting.redo(view.state,view.dispatch,view);check(view.state.doc.textContent.startsWith('Edited '),'Redo restores edit');
 const edited=makeParts(serializeContent(view.state.doc));
 check(parseContent(parseDoc(new Map(Object.entries(edited)))).eq(view.state.doc),'Edited document round-trip');
 view.destroy();
 const original=new TextEncoder().encode('original').buffer;
 let stored=original, staged, closed=false;
 const mock={getFile:async()=>({arrayBuffer:async()=>stored}),isSameEntry:async other=>other===mock,createWritable:async()=>({write:async blob=>{staged=await blob.arrayBuffer()},close:async()=>{stored=staged;closed=true},abort:async()=>{}})};
 await writeFile(mock,exportPackage(edited),original);check(closed,'Writable close commits');
 check((await readPackage(stored)).files.has('word/document.xml'),'Saved bytes reopen');
 try{await chooseDestination(mock,mock,{safe:false},stored);throw Error('unsafe overwrite allowed')}catch(e){check(e.message.includes('different file'),'Unsafe original protected')}
 const root=await navigator.storage.getDirectory();
 const actual=await root.getFileHandle('roundtrip.docx',{create:true});
 try{
   const first=exportPackage(parts);
   await writeFile(actual,first);
   const originalBytes=await (await actual.getFile()).arrayBuffer();
   const expected=await chooseDestination(actual,actual,{safe:true},originalBytes);
   await writeFile(actual,exportPackage(edited),expected);
   const reopened=await readPackage(await (await actual.getFile()).arrayBuffer());
   check(parseContent(reopened.fragment).eq(parseContent(parseDoc(new Map(Object.entries(edited))))),'Native browser handle: write and reopen the same file');
   try{await writeFile(actual,first,originalBytes);throw Error('external modification allowed')}catch(e){check(e.message.includes('changed outside'),'Native browser handle: external modification protected')}
 }finally{await root.removeEntry('roundtrip.docx')}

 // Task #122: document schema, Markdown parsing, real transactions and DOCX mapping.
 const rich=markdownFragment('# Title\n#### Heading four\nText **bold** and *italic* and ==highlight== and ~~strike~~ and \x60code\x60 and [link](https://example.com).\n- parent\n  3. nested numbered\n    - [x] checked child\n    - [ ] unchecked child\n- sibling\n- [ ] task\n- [x] done\n> quoted\n---\n\x60\x60\x60js\nconst x = 1;\n  console.log(x);\n\x60\x60\x60');
 const richDoc=parseContent(rich);
 const richParts=makeParts(serializeContent(richDoc)),richBack=parseContent(parseDoc(new Map(Object.entries(richParts))));
 check(richDoc.eq(richBack),'Rich nested blocks/marks DOCX round-trip'+(richDoc.eq(richBack)?'':'\noriginal: '+JSON.stringify(richDoc.toJSON())+'\nrestored: '+JSON.stringify(richBack.toJSON())));
 let types=[],marks=[];
 richDoc.descendants(n=>{types.push(n.type.name);marks.push(...n.marks.map(m=>m.type.name))});
 check(['heading','bullet_list','ordered_list','task_list','horizontal_rule','code_block','blockquote'].every(t=>types.includes(t)),'Markdown creates structured blocks');
 check(['strong','em','highlight','strike','code','link'].every(t=>marks.includes(t)),'Markdown creates inline marks');
 check(!looksLikeMarkdown('ordinary_text_with_underscores')||!parseContent(markdownFragment('ordinary_text_with_underscores')).firstChild.firstChild.marks.length,'Ordinary underscore text remains plain');
 const html=sanitizeHTML('<p onclick="bad()"><b>bold</b><span style="font-style:italic;color:red">italic</span><a href="javascript:bad()">unsafe</a><img src="https://example.com/pixel"><script>bad()</script></p>');
 const rt=document.createElement('template');rt.innerHTML=html;
 const cleanDoc=parseContent(rt.content);
 check(!html.includes('javascript:')&&!html.includes('onclick')&&!html.includes('<img')&&!html.includes('<script')&&cleanDoc.textContent==='bolditalicunsafe','Rich HTML clipboard sanitisation');
 const additional=document.createElement('template');
 additional.innerHTML='<h6>Six</h6><p><sup>2</sup> <sub>3</sub> <mark>yellow</mark> <code>inline</code></p><blockquote><p>A</p></blockquote><blockquote><p>B</p></blockquote><ol start="4"><li><p>First</p><p>Continuation</p><ul><li><p>Nested</p></li></ul><p>More</p></li></ol>';
 const ad=parseContent(additional.content);
 check(ad.eq(parseContent(parseDoc(new Map(Object.entries(makeParts(serializeContent(ad))))))),'Additional marks, list continuations and separate quotes round-trip');
 const testMount=document.createElement('div');document.body.append(testMount);
 const bv=mountEditor(testMount,richDoc,createCommands(),()=>{});
 const rows=topBlocks(bv.state.doc),head=rows[0].from;
 toggleSection(bv,head);check(collapsedAt(bv.state,head)&&bv.dom.querySelector('.section-collapsed'),'Heading section collapses');
 toggleSection(bv,head);check(!collapsedAt(bv.state,head)&&!bv.dom.querySelector('.section-collapsed'),'Heading section expands');
 let taskPos=null;
 bv.state.doc.descendants((n,pos,parent)=>{if(taskPos===null&&n.type.name==='list_item'&&parent?.type.name==='task_list')taskPos=pos});
 const checked=bv.state.doc.nodeAt(taskPos).attrs.checked;
 toggleTask(bv,taskPos);check(bv.state.doc.nodeAt(taskPos).attrs.checked!==checked,'Checklist toggles via transaction');
 formatting.undo(bv.state,bv.dispatch,bv);check(bv.state.doc.nodeAt(taskPos).attrs.checked===checked,'Checklist undo');
 bv.destroy();testMount.remove();
 const inputMount=document.createElement('div');document.body.append(inputMount);
 const iv=mountEditor(inputMount,schema.topNodeType.createAndFill(),createCommands(),()=>{});
 function type(s){for(const c of s){const {from,to}=iv.state.selection;if(!markdownInput(iv,from,to,c))iv.dispatch(iv.state.tr.insertText(c,from,to))}}
 type('###### ');check(iv.state.doc.firstChild.type.name==='heading'&&iv.state.doc.firstChild.attrs.level===6,'Heading typing shortcut');
 formatting.undo(iv.state,iv.dispatch,iv);check(iv.state.doc.firstChild.textContent==='###### ','Undo restores literal Markdown');
 iv.updateState(stateFor(schema.topNodeType.createAndFill(),createCommands()));
 type('**bold**');check(iv.state.doc.textContent==='bold'&&iv.state.doc.firstChild.firstChild.marks[0].type.name==='strong','Bold typing shortcut does not prematurely convert italic');
 formatting.undo(iv.state,iv.dispatch,iv);check(iv.state.doc.textContent==='**bold**','Undo restores inline Markdown');
 iv.updateState(stateFor(schema.topNodeType.createAndFill(),createCommands()));
 type('- [x] ');check(iv.state.doc.firstChild.type.name==='task_list'&&iv.state.doc.firstChild.firstChild.attrs.checked,'Checklist typing shortcut');
 iv.updateState(stateFor(schema.topNodeType.createAndFill(),createCommands()));
 type('---');check(iv.state.doc.firstChild.type.name==='horizontal_rule','Divider typing shortcut');
 iv.updateState(stateFor(schema.topNodeType.createAndFill(),createCommands()));
 const clipboard=new DataTransfer();clipboard.setData('text/plain','## Pasted\n- [x] done\nText ==marked==');
 const paste=new ClipboardEvent('paste',{clipboardData:clipboard});
 iv.someProp('handlePaste',f=>f(iv,paste,null));
 check(iv.state.doc.firstChild.type.name==='heading'&&iv.state.doc.child(1).type.name==='task_list','Structured Markdown clipboard paste');

 iv.updateState(stateFor(schema.topNodeType.create(null,schema.nodes.paragraph.create(null,schema.text('before after'))),createCommands()));
 iv.dispatch(iv.state.tr.setSelection(TextSelection.create(iv.state.doc,8)));
 const inlineData=new DataTransfer();inlineData.setData('text/plain','**bold** ');
 iv.someProp('handlePaste',f=>f(iv,new ClipboardEvent('paste',{clipboardData:inlineData}),null));
 check(iv.state.doc.childCount===1&&iv.state.doc.textContent==='before bold after'&&iv.state.doc.firstChild.child(1).marks.some(m=>m.type.name==='strong'),'Inline Markdown paste stays within paragraph: '+JSON.stringify(iv.state.doc.toJSON()));
 iv.updateState(stateFor(schema.topNodeType.create(null,schema.nodes.heading.create({level:2},schema.text('Transform me'))),createCommands()));
 check(formatting.bullet(iv.state,iv.dispatch,iv)&&iv.state.doc.firstChild.type.name==='bullet_list'&&iv.state.doc.textContent==='Transform me','Transform heading into bullet list');
 check(formatting.checklist(iv.state,iv.dispatch,iv)&&iv.state.doc.firstChild.type.name==='task_list','Transform existing list into checklist');
 iv.destroy();inputMount.remove();


 // #123: rich media, table merges and safe Word relationships.
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
 const bytes=Uint8Array.from(atob(png),c=>c.charCodeAt(0));
 const src=bytesToData(bytes);
 const fixture=document.createElement('template');
 fixture.innerHTML='<p>Read <a href="https://example.com/?a=1&amp;b=2"><strong>linked text</strong></a> and <code>code</code>.</p><pre data-language="python"><code></code></pre><figure data-image data-align="right"><img width="160" height="80" alt="Test image"><figcaption>Caption</figcaption></figure><table><tbody><tr><th rowspan="2" data-colwidth="100"><p>V</p></th><th colspan="2" data-colwidth="120,0"><p>H</p></th></tr><tr><td data-colwidth="120"><p>A</p></td><td><p>B</p></td></tr></tbody></table>';
 fixture.content.querySelector('img').setAttribute('src',src);fixture.content.querySelector('figcaption').textContent='Caption\nSecond line';
 fixture.content.querySelector('code:last-child');fixture.content.querySelector('pre code').textContent='def x():\n\treturn  1\n';
 const fd=parseContent(fixture.content),fp=makeParts(serializeContent(fd));
 const fr=parseContent(parseDoc(new Map(Object.entries(fp))));
 check(fd.eq(fr),'Rich media/code/merged table DOCX round-trip'+(fd.eq(fr)?'':'\nOriginal '+JSON.stringify(fd.toJSON())+'\nRestored '+JSON.stringify(fr.toJSON())));
 check(fp['word/media/image1.png'] instanceof Uint8Array&&fp['word/media/image1.png'].every((b,i)=>b===bytes[i]),'DOCX embeds original image bytes');
 check(fp['[Content_Types].xml'].includes('image/png')&&fp['word/_rels/document.xml.rels'].includes('media/image1.png')&&fp['word/document.xml'].includes('r:embed="rImage1"'),'Image content type and relationship');
 check(fp['word/document.xml'].includes('w:gridSpan')&&fp['word/document.xml'].includes('w:vMerge'),'Word native gridSpan and vMerge');
 const zp=await readPackage(await exportPackage(fp).arrayBuffer());
 check(overwriteAssessment(zp,fp).safe,'Canonical image package accepted');
 zp.files.get('word/media/image1.png')[9]^=1;check(!overwriteAssessment(zp,fp).safe,'Changed media bytes block canonical overwrite');
 const foreign=new Map(Object.entries(fp));
 foreign.set('word/document.xml',fp['word/document.xml'].replace('w:pStyle w:val="ImageBlock"','w:pStyle w:val="Normal"').replace('r:embed="rImage1"','r:embed="foreignId"'));
 foreign.set('word/_rels/document.xml.rels',fp['word/_rels/document.xml.rels'].replace('Id="rImage1"','Id="foreignId"'));
 const imported=parseContent(parseDoc(foreign));check(imported.child(2).type.name==='image_block','Word-like drawing imported via arbitrary relationship ID');
 check(!overwriteAssessment({files:foreign,names:new Set(foreign.keys())},makeParts(serializeContent(imported))).safe,'Noncanonical Word package remains copy-only');
 const richMount=document.createElement('div');document.body.append(richMount);
 const rv=mountEditor(richMount,fd,createCommands(),()=>{});
 rv.dispatch(rv.state.tr.setSelection(TextSelection.create(rv.state.doc,7)));
 check(linkRange(rv.state).href.includes('example.com'),'Existing link found at caret');
 changeLink(rv,'https://example.org');check(linkRange(rv.state).href==='https://example.org','Edit link');
 formatting.undo(rv.state,rv.dispatch,rv);check(rv.state.doc.eq(fd),'Undo link edit');
 changeLink(rv,'');check(!linkRange(rv.state).href,'Remove link');
 formatting.undo(rv.state,rv.dispatch,rv);
 const rr=topBlocks(rv.state.doc);
 rv.dispatch(rv.state.tr.setSelection(NodeSelection.create(rv.state.doc,rr[2].from)));
 changeImage(rv,{width:200,height:100,caption:'Updated',align:'left'});
 check(imageAt(rv.state)?.node.attrs.width===200&&imageAt(rv.state)?.node.attrs.caption==='Updated','Resize and edit image properties');
 formatting.undo(rv.state,rv.dispatch,rv);check(rv.state.doc.eq(fd),'Undo image edits');
 rv.dispatch(rv.state.tr.setSelection(TextSelection.create(rv.state.doc,rr[1].from+1)));
 setCodeLanguage(rv,'javascript');check(rv.state.doc.child(1).attrs.language==='javascript','Code language editing');
 formatting.undo(rv.state,rv.dispatch,rv);
 rv.updateState(stateFor(schema.topNodeType.createAndFill(),createCommands()));
 const errors=[];const file=new File([bytes],'pixel.png',{type:'image/png'});
 await insertImages(rv,[file],e=>errors.push(e));
 check(!errors.length&&rv.state.doc.firstChild.type.name==='image_block','Local image file insertion'+errors.join(';'));
 const imageData=new DataTransfer();imageData.items.add(file);
 const clipboardEvent=new ClipboardEvent('paste',{clipboardData:imageData});
 rv.updateState(stateFor(schema.topNodeType.createAndFill(),createCommands()));
 rv.someProp('handlePaste',f=>f(rv,clipboardEvent,null));
 for(let i=0;i<50&&rv.state.doc.firstChild.type.name!=='image_block';i++)await new Promise(r=>setTimeout(r,20));
 check(rv.state.doc.firstChild.type.name==='image_block','Clipboard image insertion');
 const tsv=spreadsheetRows('A\tB\nC\tD');
 check(tsv?.length===2&&tsv[1][1]==='D','Spreadsheet TSV parsed');
 rv.updateState(stateFor(schema.topNodeType.createAndFill(),createCommands()));
 check(pasteSpreadsheet(rv,tsv)&&rv.state.doc.firstChild.type.name==='table','Spreadsheet paste creates table');
 let table=rv.state.doc.firstChild,map=TableMap.get(table);
 rv.dispatch(rv.state.tr.setSelection(CellSelection.create(rv.state.doc,1+map.map[0],1+map.map[3])));
 check(formatting.mergeCells(rv.state,rv.dispatch,rv),'Merge selected table cells');
 check(rv.state.doc.firstChild.firstChild.firstChild.attrs.colspan===2&&rv.state.doc.firstChild.firstChild.firstChild.attrs.rowspan===2,'Merged cell spans');
 const merged=rv.state.doc,mergedParts=makeParts(serializeContent(merged));
 check(parseContent(parseDoc(new Map(Object.entries(mergedParts)))).eq(merged),'Merged table after command round-trip');
 check(formatting.splitCell(rv.state,rv.dispatch,rv),'Split merged cell');
 check(TableMap.get(rv.state.doc.firstChild).width===2,'Split restores columns');
 rv.dispatch(rv.state.tr.setSelection(TextSelection.create(rv.state.doc,4)));
 check(formatting.addRowAfter(rv.state,rv.dispatch,rv),'Add table row');
 check(formatting.addColumnAfter(rv.state,rv.dispatch,rv),'Add table column');
 check(formatting.toggleHeaderRow(rv.state,rv.dispatch,rv),'Toggle header row');
 check(formatting.deleteColumn(rv.state,rv.dispatch,rv),'Delete table column');
 check(formatting.deleteRow(rv.state,rv.dispatch,rv),'Delete table row');
 check(pasteSpreadsheet(rv,[['X','Y'],['Z','W']]),'Spreadsheet paste into existing table');
 check(rv.state.doc.textContent.includes('X')&&rv.state.doc.textContent.includes('W'),'Spreadsheet cells populated');
 rv.destroy();richMount.remove();


 // #124: native document settings, search across inline runs, undo.
 const custom=normalizeStyles({font:'Arial',size:13.5,line:1.5,after:9,headings:[25,20,16,14,12,10],width:15840,height:12240,margins:{top:720,right:1080,bottom:900,left:1440}});
 const styledParts=makeParts(serializeContent(fd),custom);
 const readStyles=readDocumentStyles(new Map(Object.entries(styledParts)));
 check(JSON.stringify(readStyles)===JSON.stringify(custom),'Native DOCX font, heading, spacing, page and margin round-trip');
 check(styledParts['word/document.xml'].includes('w:orient="landscape"')&&styledParts['word/styles.xml'].includes('w:ascii="Arial"'),'Native Word page and font XML');
 const stylePkg=await readPackage(await exportPackage(styledParts).arrayBuffer());
 check(overwriteAssessment(stylePkg,makeParts(serializeContent(parseContent(stylePkg.fragment)),stylePkg.styles)).safe,'Styled DOCX remains eligible for same-file save');
 const searchTemplate=document.createElement('template');searchTemplate.innerHTML='<p>Alpha <b>be</b>ta, BETA.</p><h2>Beta</h2><p>Other.</p>';
 const searchDoc=parseContent(searchTemplate.content);
 check(findMatches(searchDoc,'beta').length===3&&findMatches(searchDoc,'beta',true).length===1,'Find across marks, case insensitive and case sensitive');
 const findMount=document.createElement('div');document.body.append(findMount);const sv=mountEditor(findMount,searchDoc,createCommands(),()=>{});
 searchDocument(sv,'beta');navigateMatch(sv,1);
 check(findKey.getState(sv.state).index===1&&sv.state.doc.textBetween(sv.state.selection.from,sv.state.selection.to)==='BETA','Find next selects match');
 replaceMatches(sv,'word',true);
 check(sv.state.doc.textContent==='Alpha word, word.wordOther.','Replace all across inline marks');
 formatting.undo(sv.state,sv.dispatch,sv);check(sv.state.doc.eq(searchDoc),'Undo replace all restores content and formatting');
 sv.destroy();findMount.remove();


 // Integrated release fixture: all supported feature families in one file.
 const combinedDoc=schema.topNodeType.create(null,[...richDoc.content.content,...fd.content.content,schema.nodes.paragraph.create(null,schema.text('Two  spaces, Unicode café 日本語.'))]);
 const combinedParts=makeParts(serializeContent(combinedDoc),custom);
 const combinedBlob=exportPackage(combinedParts);
 const combinedHandle=await root.getFileHandle('combined-release.docx',{create:true});
 const copyHandle=await root.getFileHandle('combined-copy.docx',{create:true});
 try{
   await writeFile(combinedHandle,combinedBlob);
   const sourceBytes=await (await combinedHandle.getFile()).arrayBuffer(),opened=await readPackage(sourceBytes),openedDoc=parseContent(opened.fragment);
   check(combinedDoc.eq(openedDoc),'Integrated fixture preserves all feature families and whitespace');
   check(JSON.stringify(opened.styles)===JSON.stringify(custom),'Integrated fixture document styles');
   const cv=mountEditor(document.createElement('div'),openedDoc,createCommands(),()=>{});
   cv.dispatch(cv.state.tr.insertText('Edited ',1));const changed=cv.state.doc;
   const nextParts=makeParts(serializeContent(changed),opened.styles);
   const expected=await chooseDestination(combinedHandle,combinedHandle,overwriteAssessment(opened,combinedParts),sourceBytes);
   await writeFile(combinedHandle,exportPackage(nextParts),expected);
   const saved=await readPackage(await (await combinedHandle.getFile()).arrayBuffer());
   check(parseContent(saved.fragment).eq(changed)&&JSON.stringify(saved.styles)===JSON.stringify(custom),'Integrated same-file edit, save and reopen');
   cv.destroy();
   const unsupported=exportPackage({...combinedParts,'word/comments.xml':'<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>'});
   await writeFile(combinedHandle,unsupported);
   const unsupportedBytes=await (await combinedHandle.getFile()).arrayBuffer(),foreignPkg=await readPackage(unsupportedBytes);
   const safety=overwriteAssessment(foreignPkg,makeParts(serializeContent(parseContent(foreignPkg.fragment)),foreignPkg.styles));
   check(!safety.safe&&safety.extra.includes('word/comments.xml'),'Actual unsupported package is copy-only');
   let refused=false;try{await chooseDestination(combinedHandle,combinedHandle,safety,unsupportedBytes)}catch{refused=true}
   check(refused,'Unsupported package cannot overwrite original');
   await writeFile(copyHandle,combinedBlob,await chooseDestination(copyHandle,combinedHandle,safety,unsupportedBytes));
   check(new Uint8Array(await (await combinedHandle.getFile()).arrayBuffer()).every((b,i)=>b===new Uint8Array(unsupportedBytes)[i]),'Save As leaves unsupported original bytes unchanged');
   check(parseContent((await readPackage(await (await copyHandle.getFile()).arrayBuffer())).fragment).eq(combinedDoc),'Saved copy reopens');
 }finally{await root.removeEntry('combined-release.docx');await root.removeEntry('combined-copy.docx')}


 // Native text selection preserves per-item formatting and Word checklist mapping.
 const listDoc=parseContent(markdownFragment('Before\n- first\n- second\n- third\nAfter'));
 const listMount=document.createElement('div');document.body.append(listMount);
 const lv=mountEditor(listMount,listDoc,createCommands(),()=>{});
 let secondPos=0;lv.state.doc.descendants((n,p)=>{if(n.type.name==='paragraph'&&n.textContent==='second')secondPos=p+3});
 lv.dispatch(lv.state.tr.setSelection(TextSelection.create(lv.state.doc,secondPos)));
 const caret=lv.state.selection.from-selectedBlocks(lv.state)[0].from;
 check(moveLine(lv,-1)&&lv.state.doc.child(1).firstChild.textContent==='second','Move line up keeps individual list item');
 check(lv.state.selection.from-selectedBlocks(lv.state)[0].from===caret&&lv.state.selection.empty,'Move line keeps caret');
 check(moveLine(lv,1)&&lv.state.doc.eq(listDoc),'Move line down restores order');
 formatting.undo(lv.state,lv.dispatch,lv);formatting.undo(lv.state,lv.dispatch,lv);check(lv.state.doc.eq(listDoc),'Undo restores original list');
 lv.dispatch(lv.state.tr.setSelection(TextSelection.create(lv.state.doc,secondPos)));
 check(formatting.checklist(lv.state,lv.dispatch,lv)&&lv.state.doc.child(1).type.name==='bullet_list'&&lv.state.doc.child(2).type.name==='task_list'&&lv.state.doc.child(3).type.name==='bullet_list','Convert only selected list item, preserving siblings');
 check(currentBlockType(lv.state)==='checklist','Current block type follows item');
 const checkParts=makeParts(serializeContent(lv.state.doc));
 check(checkParts['word/document.xml'].includes('[ ] ')&&checkParts['word/numbering.xml'].includes('w:numFmt w:val="bullet"')&&!checkParts['word/document.xml'].includes('☐'),'Checklist exports literal Markdown marker with native Word bullet');
 check(lv.state.doc.eq(parseContent(parseDoc(new Map(Object.entries(checkParts))))),'New checklist mapping round-trips');
 formatting.undo(lv.state,lv.dispatch,lv);check(lv.state.doc.eq(listDoc),'Undo item conversion');
 lv.dispatch(lv.state.tr.setSelection(TextSelection.create(lv.state.doc,secondPos)));
 selectRow(lv,selectedBlocks(lv.state)[0]);check(lv.state.selection instanceof BlockSelection,'Palette block selection available');
 duplicateBlocks(lv.state,lv.dispatch);check(lv.state.doc.child(1).childCount===4,'Duplicate line');
 deleteBlocks(lv.state,lv.dispatch);check(lv.state.doc.eq(listDoc),'Delete selected duplicate');
 lv.destroy();listMount.remove();

 // File association consumer: actual OPFS handles, sequential launch and busy/dirty protection.
 const {installFileLaunch}=await import('../launch.js');
 let consumer,canLaunch=true,opened=[],notice='';
 const handleA=await root.getFileHandle('launch-a.docx',{create:true}),handleB=await root.getFileHandle('launch-b.docx',{create:true});
 await writeFile(handleA,combinedBlob);await writeFile(handleB,combinedBlob);
 const launch=installFileLaunch({queue:{setConsumer:fn=>consumer=fn},canOpen:()=>canLaunch,open:async(file,h)=>{opened.push(file.name);canLaunch=false;return true},notify:s=>notice=s});
 await consumer({files:[handleA]});check(opened[0]==='launch-a.docx'&&launch.count()===0,'File launch opens real handle');
 await consumer({files:[handleB]});check(opened.length===1&&launch.count()===1&&notice.includes('waiting'),'Dirty/reused window retains queued file');
 await launch.next();check(opened[1]==='launch-b.docx'&&launch.count()===0,'Explicit queued launch opens next file');
 await root.removeEntry('launch-a.docx');await root.removeEntry('launch-b.docx');
 // Markdown file adapter: CommonMark/GFM and two image export modes.
 {
 const {readMarkdown,exportMarkdown}=await import('../markdown-file.js');
 const mdSource='# Title\n\nPlain **bold** *italic* ~~strike~~ [link](https://example.com) and \x60code\x60.\n\n- outer\n  - nested\n- second\n\n3. numbered\n4. next\n\n- [ ] todo\n- [x] done\n\n> quote\n\n\x60\x60\x60js\nconst x = 1;\n\x60\x60\x60\n\n| A | B |\n| --- | --- |\n| one | two |\n\n---\n';
 const mdParsed=await readMarkdown(mdSource);
 check(mdParsed.warnings.length===0&&mdParsed.doc.textContent.includes('nested')&&mdParsed.doc.content.content.some(n=>n.type.name==='task_list'),'Markdown imports headings, marks, nested lists, tasks, code and table');
 const mdExport=await exportMarkdown(mdParsed.doc);
 check(mdExport.safe&&mdParsed.doc.eq((await readMarkdown(mdExport.text)).doc),'Markdown supported semantics round-trip '+JSON.stringify(mdExport.warnings));
 const sampleImage=fd.content.content.find(n=>n.type.name==='image_block');check(!!sampleImage,'Embedded image fixture exists');
 const mdImageDoc=schema.nodes.doc.create(null,[sampleImage]),embedded=await exportMarkdown(mdImageDoc),reopenedImage=(await readMarkdown(embedded.text)).doc.firstChild;
 check(reopenedImage.type.name==='image_block'&&reopenedImage.eq(sampleImage)&&embedded.safe,'Self-contained resized/aligned image round-trips via HTML');
 const assets=await exportMarkdown(mdImageDoc,'assets','Fixture'),zipText=new TextDecoder().decode(await assets.blob.arrayBuffer());
 check(assets.blob.type==='application/zip'&&zipText.includes('Fixture.md')&&zipText.includes('assets/image-001.'),'Asset ZIP includes Markdown and binary image entries');
 const extended=await readMarkdown('<u>underlined</u> and <mark>**highlighted bold**</mark> x<sup>2</sup> H<sub>2</sub>O\n\n<table><tbody><tr><th style="width:160px"><p>First</p><p><u>Second</u></p></th><th><p>Other</p></th></tr><tr><td style="width:160px"><p>Cell</p></td><td><p>Value</p></td></tr></tbody></table>');
 check(!extended.warnings.length&&extended.doc.firstChild.firstChild.marks.some(m=>m.type.name==='underline'),'Restricted HTML marks and rich tables import');
 const extendedOut=await exportMarkdown(extended.doc);
 check(extendedOut.safe&&extended.doc.eq((await readMarkdown(extendedOut.text)).doc)&&extendedOut.text.includes('<table'),'Rich Markdown round-trip '+JSON.stringify(extendedOut.warnings));
 const refs=await readMarkdown('[Link][id]\n\n[id]: https://example.com');check(!refs.warnings.length&&(await exportMarkdown(refs.doc)).safe,'Reference link normalisation is safe');
 const hostile=await readMarkdown('<p onclick="alert(1)">Unsafe</p>\n\n<img src="https://example.invalid/pixel.png">');check(hostile.warnings.length>=2&&!hostile.doc.content.content.some(n=>n.type.name==='image_block'),'Unsupported HTML attributes and external images are inert');
 const allRich=await exportMarkdown(combinedDoc);check(allRich.safe&&combinedDoc.eq((await readMarkdown(allRich.text)).doc),'Combined document DOCX and extended Markdown preserve same model '+JSON.stringify(allRich.warnings));
 const native=await readMarkdown('# Title\n\n**Bold** and *italic*.\n\n- First\n- Second\n\n<u>Underlined</u>');
 const extraBlank=schema.nodes.paragraph.create();
 const nativeDoc=schema.nodes.doc.create(null,[native.doc.child(0),extraBlank,...native.doc.content.content.slice(1)]);
 const nativeOut=await exportMarkdown(nativeDoc);check(nativeOut.safe&&nativeOut.text.includes('# Title')&&nativeOut.text.includes('**Bold**')&&nativeOut.text.includes('- First')&&!nativeOut.text.includes('<p>')&&!nativeOut.text.includes('<ul>'),'Ordinary Markdown remains native despite blank lines and rich marks');
 const {readPlainText,exportPlainText}=await import('../plain-text.js');
 const plainSource='A literal **bold**\n\n- literal bullet\n';const plainDoc=readPlainText(plainSource);
 check(exportPlainText(plainDoc).plain&&exportPlainText(plainDoc).text===plainSource,'TXT preserves literal characters, blank lines and trailing newline');
 check(!exportPlainText(native.doc).plain,'TXT detects unsupported rich content');
 const punctuation=schema.nodes.doc.create(null,[schema.nodes.paragraph.create(null,schema.text('Hello... version 1.2.3 - ordinary text!')),schema.nodes.paragraph.create(null,schema.text('1. Literal numbered text')),schema.nodes.paragraph.create(null,schema.text('- Literal bullet'))]);
 const punctuationOut=await exportMarkdown(punctuation);check(punctuationOut.safe&&punctuationOut.text.includes('Hello... version 1.2.3 - ordinary text!')&&!punctuationOut.text.includes('Hello\\.')&&punctuation.eq((await readMarkdown(punctuationOut.text)).doc),'Markdown punctuation escaped only when syntax requires it '+punctuationOut.text);
 const basicImage=await readMarkdown('![Pixel](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=)');
 const basicImageOut=await exportMarkdown(basicImage.doc);check(basicImageOut.safe&&basicImageOut.text.startsWith('![Pixel](data:image/png;base64,')&&!basicImageOut.text.includes('<figure'),'Default embedded image uses native Markdown syntax');
 const literal=await readMarkdown('`&amp;` and &amp;');check(literal.doc.textContent==='&amp; and &','Markdown code literals retain entity text');
 const unsafe=await readMarkdown('![External](https://example.invalid/image.png)\n\n<script>throw Error("never")</script>');
 check(unsafe.warnings.length>=2&&unsafe.doc.textContent.includes('External'),'External images and raw HTML remain inert and reported');
 }
 // Actual publication files, using a measured full document snapshot.
 {
 const {publicationHTML}=await import('../publication.js');
 const {exportSVG,exportPNG,pngDimensions}=await import('../publication-vector.js');
 const html=publicationHTML(combinedDoc,'Publication fixture');
 check(html.includes('<style>')&&html.includes('data:image/')&&!html.includes('<script'),'HTML embeds style and image bytes without scripts');
 check(html.includes('class="html-outline"')&&html.includes('href="#heading-1"')&&html.includes('id="heading-1"'),'Exported HTML has heading navigation');
 check(html.includes('popovertarget=')&&html.includes('popover="auto"')&&html.includes('border-radius:8px'),'HTML export uses scriptless image preview and rounded corners');
 const previewFrame=document.createElement('iframe');previewFrame.srcdoc=html;previewFrame.style.cssText='position:fixed;left:-2000px;width:800px;height:800px';await new Promise(resolve=>{previewFrame.onload=resolve;document.body.append(previewFrame)});
 try{const pd=previewFrame.contentDocument,trigger=pd.querySelector('.image-preview-trigger'),panel=pd.querySelector('.publication-preview');check(!!trigger&&!!panel&&!panel.matches(':popover-open'),'Exported HTML preview starts closed');trigger.click();check(panel.matches(':popover-open'),'Exported HTML image opens native popover');panel.querySelector('.preview-close').click();check(!panel.matches(':popover-open'),'Exported HTML image preview closes')}finally{previewFrame.remove()}
 const svg=await exportSVG(combinedDoc),xml=new DOMParser().parseFromString(svg.text,'image/svg+xml');
 check(!xml.querySelector('parsererror')&&xml.querySelector('text')&&xml.querySelector('image')&&!xml.querySelector('foreignObject')&&svg.height>0&&!!xml.querySelector('clipPath rect[rx]')&&!!xml.querySelector('image[clip-path]'),'Native vector SVG includes text and rounded image');
 const png=await exportPNG(combinedDoc,()=>true);
 const bytes=new Uint8Array(await png.blob.arrayBuffer()),dims=new DataView(bytes.buffer);
 check(bytes[0]===137&&dims.getUint32(16)===png.width&&dims.getUint32(20)===png.height,'PNG actual encoded dimensions');
 const bitmap=await createImageBitmap(png.blob),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let ink=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]<200||pixels[i+1]<200||pixels[i+2]<200)ink++;check(ink>100,'PNG contains rendered nonblank content');canvas.width=canvas.height=1;
 check(pngDimensions(794,30000).reduced,'Long document PNG resolution budget');
 const tall=schema.nodes.doc.create(null,Array.from({length:100},(_,i)=>schema.nodes.paragraph.create(null,schema.text('Publication paragraph '+i))));
 const long=await exportSVG(tall);check(long.height>2000&&long.text.includes('Publication paragraph 99'),'Continuous SVG contains final paragraph');
 }
 // Atomic file claims across independent runtime owners using actual OPFS handles.
 {
 const {createOpenDocuments}=await import('../open-documents.js');
 const dbName='open-test-'+crypto.randomUUID(),notices=[];
 const options={dbName,worker:async()=>null,windowFocus:()=>{},notify:m=>notices.push(m)};
 const first=createOpenDocuments(options),second=createOpenDocuments(options);
 const root=await navigator.storage.getDirectory(),dirA=await root.getDirectoryHandle('open-a',{create:true}),dirB=await root.getDirectoryHandle('open-b',{create:true});
 const fileA=await dirA.getFileHandle('same.md',{create:true}),fileB=await dirB.getFileHandle('same.md',{create:true}),again=await dirA.getFileHandle('same.md');
 try{
  const [one,two]=await Promise.all([first.reserve(fileA),second.reserve(again)]);
  check(!!one.token!==!!two.token&&!!one.duplicate!==!!two.duplicate,'Concurrent opens grant exactly one file claim');
  const winner=one.token?first:second,loser=one.token?second:first,win=one.token||two.token,dup=one.duplicate||two.duplicate;
  await winner.adopt(win);
  check((await winner.reserve(again)).alreadyHere,'Same-window reopen preserves current session');
  check((await loser.reserve(again)).duplicate.id===win.id,'Other window detects actual file identity');
  await loser.focus(dup);await new Promise(r=>setTimeout(r,50));
  check(notices.includes('This document is already open here.'),'Duplicate sends focus notification to existing owner');
  const different=await loser.reserve(fileB);check(!!different.token&&!different.duplicate,'Same filename in another folder is independent');
  await loser.cancel(different.token);await winner.adopt(null);
  const reclaimed=await loser.reserve(again);check(!!reclaimed.token,'Released file can be reopened');await loser.cancel(reclaimed.token);
 }finally{await first.dispose();await second.dispose();await root.removeEntry('open-a',{recursive:true});await root.removeEntry('open-b',{recursive:true})}
 }
 // Real IndexedDB handles and independent recovery ownership.
 {
 const {createLocalFiles,reopenRecent,assertRecoveryDestination}=await import('../local-files.js');
 const dbName='testlab-docx-editor-test-'+crypto.randomUUID(),options={dbName,notify:msg=>{throw Error(msg)}};
 const localA=createLocalFiles(options),localB=createLocalFiles(options);
 const source=await root.getFileHandle('recovery-source.docx',{create:true});
 await writeFile(source,combinedBlob);
 localA.schedule({name:'Draft A',format:'docx',doc:fd.toJSON(),sourceName:source.name,sourceHandle:source});
 localB.schedule({name:'Draft B',format:'md',doc:fd.toJSON(),sourceName:''});
 await Promise.all([localA.flush(),localB.flush()]);
 check((await localA.drafts()).length===0&&(await localB.drafts()).length===0,'Active windows own independent protected drafts');
 let blocked=false;try{await localB.useDraft(localA.id,()=>true)}catch{blocked=true}check(blocked,'Cannot remove a live draft in another window');
 await localA.dispose();
 const recoverable=await localB.drafts();check(recoverable.length===1&&recoverable[0].name==='Draft A','Interrupted session exposes only its abandoned draft');
 await localB.useDraft(localA.id,async record=>{
   check(schema.nodeFromJSON(record.doc).eq(fd),'Recover full structured document including embedded images');
   let protectedFile=false;try{await assertRecoveryDestination(source,{name:record.sourceName,handle:record.sourceHandle})}catch{protectedFile=true}
   check(protectedFile,'Recovered draft cannot overwrite source');
   return true
 });
 check((await localB.drafts()).length===0,'Recovered entry removed');
 await localB.remember(source,'docx');await localB.remember(source,'docx');
 const recent=await localB.recent();check(recent.length===1&&recent[0].name===source.name,'Recent native handles deduplicated');
 const reopened=await reopenRecent(recent[0]);check((await reopened.file.arrayBuffer()).byteLength===combinedBlob.size,'Recent file reopens from real handle');
 let denied=false;try{await reopenRecent({handle:{getFile:()=>{throw Error('Must not open denied file')},queryPermission:async()=> 'denied',requestPermission:async()=> 'denied'}})}catch(e){denied=e.message.includes('not granted')}
 check(denied,'Denied recent-file permission offers picker fallback');
 await localB.clearRecent();check((await localB.recent()).length===0,'Clear recent history');
 await localB.clearCurrent();await localB.dispose();
 const localC=createLocalFiles(options);check((await localC.drafts()).length===0,'Saved/discarded draft entries stay cleared');await localC.dispose();
 await root.removeEntry('recovery-source.docx');
 }
 document.body.dataset.testResult='pass';
}catch(e){out.textContent+=e.stack;document.body.dataset.testResult='fail'}
