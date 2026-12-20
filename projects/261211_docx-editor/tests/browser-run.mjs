
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
const [browser,base]=process.argv.slice(2);
const profile=await mkdtemp(join(tmpdir(),'docx-chrome-'));
const chrome=spawn(browser,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-default-apps','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let socket;
async function until(fn,ms=30000){
  const end=Date.now()+ms;
  while(Date.now()<end){
    const result=await fn();if(result)return result;
    await delay(200);
  }
  throw Error('Browser check timed out');
}
try{
 const port=await until(async()=>{try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{return null}},25000);
 const target=await until(async()=>{try{return (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page')}catch{return null}});
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})});
 let id=0;
 const pending=new Map();
 socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result)}});
 function send(method,params={}){return new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}))})}
 async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true});return r.result?.value}
 await send('Page.navigate',{url:new URL('browser.html',base).href});
 let result;
 try{
   result=await until(()=>evaluate("document.body?.dataset.testResult || ''"));
 }finally{console.log(await evaluate("document.querySelector('output')?.textContent || document.body?.innerText || ''"))}
 if(result!=='pass')throw Error('Chromium document-model checks failed: '+result);
 await send('Page.navigate',{url:base});
 await until(()=>evaluate("!!document.querySelector('.ProseMirror')"));
 if(await evaluate("document.querySelector('.ProseMirror').textContent!==''||document.querySelector('#title').value!==''"))throw Error('New editor is not blank');
 if(!await evaluate("document.querySelector('#title').readOnly"))throw Error('Filename display must be read-only');
 console.log('Production entry point rendered with blank document and read-only filename');
 const initialState=await evaluate("document.querySelector('#state').textContent");
 await evaluate("document.querySelector('#settingsButton').click()");
 await evaluate("(()=>{const f=document.querySelector('[data-field=font]');f.value='Courier New';f.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
 await until(()=>evaluate("getComputedStyle(document.querySelector('.ProseMirror')).fontFamily.includes('Courier New')&&getComputedStyle(document.querySelector('#title')).fontFamily.includes('Courier New')"),5000);
 if(await evaluate("document.querySelector('#state').textContent")!==initialState)throw Error('Appearance changed dirty state');
 if(await evaluate("document.querySelector('#optionsBody').textContent.includes('Word page layout')"))throw Error('Document layout settings remain');
 await evaluate("(()=>{const f=document.querySelector('[data-field=background]');f.value='#f5eee0';f.dispatchEvent(new Event('input',{bubbles:true}));const t=document.querySelector('[data-field=textColor]');t.value='#342819';t.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
 await until(()=>evaluate("getComputedStyle(document.body).backgroundColor==='rgb(245, 238, 224)'&&getComputedStyle(document.body).color==='rgb(52, 40, 25)'"),5000);
 await evaluate("document.querySelector('#optionsClose').click()");
 await send('Runtime.evaluate',{expression:"(async()=>{const root=await navigator.storage.getDirectory();window.__appearanceHandle=await root.getFileHandle('appearance-test.docx',{create:true});window.showSaveFilePicker=async()=>window.__appearanceHandle;window.showOpenFilePicker=async()=>[window.__appearanceHandle];return true})()",awaitPromise:true,returnByValue:true});
 await evaluate("document.querySelector('#save').click()");
 await until(()=>evaluate("document.querySelector('#state').textContent==='Saved'"),5000);
 const savedProfile=await send('Runtime.evaluate',{expression:"(async()=>new TextDecoder().decode(await (await window.__appearanceHandle.getFile()).arrayBuffer()))()",awaitPromise:true,returnByValue:true});
 if(await evaluate("document.querySelector('#title').value!=='appearance-test'||!document.title.includes('appearance-test')"))throw Error('Saved filename not synced');
 if(!savedProfile.result.value.includes('w:ascii="Calibri"')||savedProfile.result.value.includes('w:ascii="Courier New"'))throw Error('Editor font leaked into DOCX');
 await evaluate("document.querySelector('#open').click()");
 await until(()=>evaluate("document.querySelector('#notice').textContent==='This document is already open here.'"),5000);
 if(!await evaluate("getComputedStyle(document.querySelector('#title')).fontFamily.includes('Courier New')"))throw Error('Opening DOCX reset appearance');
 await send('Page.reload');
 await until(()=>evaluate("!!document.querySelector('.ProseMirror')&&getComputedStyle(document.querySelector('#title')).fontFamily.includes('Courier New')"),5000);
 await evaluate("document.querySelector('#settingsButton').click()");
 if(!await evaluate("getComputedStyle(document.body).backgroundColor==='rgb(245, 238, 224)'"))throw Error('Color preference did not persist');
 await evaluate("[...document.querySelectorAll('#optionsBody button')].find(b=>b.textContent==='Use theme colors').click()");
 await evaluate("[...document.querySelectorAll('#optionsBody button')].find(b=>b.textContent==='Reset appearance').click()");
 await evaluate("document.querySelector('#optionsClose').click()");
 console.log('Global appearance survives open and reload; title font and fixed DOCX profile verified');
 // Long document, keyboard slash menu and selection/scroll stability in production UI.
 const initial=await evaluate("(()=>{const ed=document.querySelector('.ProseMirror');ed.focus();const r=document.createRange();r.selectNodeContents(ed.lastElementChild);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);return true})()");
 await delay(150);
 for(let i=0;i<28;i++){await send('Input.insertText',{text:'A long line for scroll testing '+i});await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})}
 await evaluate("(()=>{const ed=document.querySelector('.ProseMirror');ed.focus();const r=document.createRange();r.selectNodeContents(ed.lastElementChild);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);window.scrollTo(0,document.body.scrollHeight);return true})()");
 await delay(150);
 const y=await evaluate("window.scrollY");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'/',code:'Slash',windowsVirtualKeyCode:191,text:'/'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'/',code:'Slash',windowsVirtualKeyCode:191});
 await until(()=>evaluate("!document.querySelector('#menu').hidden"),5000);
 await send('Input.insertText',{text:'Heading 2'});
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await until(()=>evaluate("document.querySelector('#menu').hidden"),5000);
 await delay(100);
 const resultUI=await evaluate("({y:window.scrollY,last:document.querySelector('.ProseMirror').lastElementChild.tagName,text:document.querySelector('.ProseMirror').lastElementChild.textContent})");
 if(Math.abs(resultUI.y-y)>40||resultUI.last!=='H2'||resultUI.text.includes('/'))throw Error('Slash selection/scroll regression: '+JSON.stringify({before:y,after:resultUI}));
 console.log('Production slash menu preserves scroll and transforms empty block');
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await delay(50);
 const beforeCancel=await evaluate("window.scrollY");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'/',code:'Slash',windowsVirtualKeyCode:191,text:'/'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'/',code:'Slash',windowsVirtualKeyCode:191});
 await until(()=>evaluate("!document.querySelector('#menu').hidden"),5000);
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await delay(100);
 const cancelled=await evaluate("({y:window.scrollY,text:document.querySelector('.ProseMirror').lastElementChild.textContent,focus:document.activeElement.classList.contains('ProseMirror')})");
 if(Math.abs(cancelled.y-beforeCancel)>40||cancelled.text.includes('/')||!cancelled.focus)throw Error('Slash dismissal regression: '+JSON.stringify(cancelled));
 console.log('Production slash dismissal restores focus without inserting marker');

 // Exercise rich-content controls in the production UI, not only model commands.
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'k',code:'KeyK',windowsVirtualKeyCode:75,modifiers:2});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'k',code:'KeyK',windowsVirtualKeyCode:75,modifiers:2});
 await until(()=>evaluate("document.querySelector('#detail').open"),5000);
 await evaluate("(()=>{const fields=document.querySelectorAll('#detailFields input');fields[0].value='https://example.com';fields[1].value='Example link';document.querySelector('#detailForm').requestSubmit();return true})()");
 await until(()=>evaluate("!!document.querySelector('.ProseMirror a[href=\"https://example.com\"]')"),5000);
 console.log('Production link dialog inserts link');
 await evaluate("(()=>{const ed=document.querySelector('.ProseMirror'),p=ed.querySelector('p');ed.focus();const r=document.createRange();r.selectNodeContents(p);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);return true})()");
 await delay(100);
 await evaluate("(()=>{const d=new DataTransfer();const b=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='),c=>c.charCodeAt(0));d.items.add(new File([b],'pixel.png',{type:'image/png'}));document.querySelector('.ProseMirror').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));return true})()");
 await until(()=>evaluate("!!document.querySelector('.ProseMirror figure[data-image]')"),5000);
 await evaluate("document.querySelector('.ProseMirror figure[data-image]').click()");
 await until(()=>evaluate("!document.querySelector('#richBar').hidden&&!document.querySelector('[data-cmd=imageOptions]').hidden"),5000);
 await evaluate("document.querySelector('[data-cmd=imageOptions]').click()");
 await until(()=>evaluate("document.querySelector('#detail').open"),5000);
 await evaluate("(()=>{document.querySelector('#detailFields textarea').value='Image caption';document.querySelector('#detailFields input[type=number]').value='120';document.querySelector('#detailForm').requestSubmit();return true})()");
 await until(()=>evaluate("document.querySelector('.ProseMirror figure figcaption')?.textContent==='Image caption'"),5000);
 await evaluate("document.querySelector('.ProseMirror figure[data-image] img').click()");
 await until(()=>evaluate("document.querySelector('#imagePreview')?.open&&!!document.querySelector('#imagePreview img[src]')"),5000);
 await evaluate("document.querySelector('#imagePreview .preview-close').click()");
 await until(()=>evaluate("!document.querySelector('#imagePreview').open&&!!document.querySelector('.ProseMirror figure.ProseMirror-selectednode')"),5000);
 console.log('Production image preview opens and closes, retaining image selection');
 console.log('Production clipboard image and image properties dialog');
 await evaluate("(()=>{const ed=document.querySelector('.ProseMirror'),p=ed.querySelector('p');ed.focus();const r=document.createRange();r.selectNodeContents(p);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);return true})()");
 await delay(100);
 await evaluate("(()=>{const d=new DataTransfer();d.setData('text/plain','A\\tB\\nC\\tD');document.querySelector('.ProseMirror').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));return true})()");
 await until(()=>evaluate("document.querySelectorAll('.ProseMirror table td').length===4"),5000);
 await evaluate("(()=>{const ed=document.querySelector('.ProseMirror'),p=ed.querySelector('td p');ed.focus();const r=document.createRange();r.selectNodeContents(p);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);return true})()");
 await until(()=>evaluate("!document.querySelector('#richBar').hidden&&!document.querySelector('[data-cmd=tableMenu]').hidden"),5000);
 await evaluate("document.querySelector('[data-cmd=tableMenu]').click()");
 await until(()=>evaluate("!document.querySelector('#menu').hidden"),5000);
 await evaluate("(()=>{const b=[...document.querySelectorAll('#items button')].find(b=>b.textContent.includes('Insert row below'));if(!b)return false;b.click();return true})()");
 await until(()=>evaluate("document.querySelectorAll('.ProseMirror table tr').length===3"),5000);
 console.log('Production spreadsheet paste and contextual table row insertion');

 // #124: actual preferences, shortcuts, find and responsive shell.
 await evaluate("document.querySelector('#settingsButton').click()");
 await until(()=>evaluate("document.querySelector('#optionsPanel').dataset.panel==='settings'&&!document.querySelector('#optionsPanel').hidden"),5000);
 await evaluate("(()=>{const f=document.querySelector('[data-field=font]'),s=document.querySelector('[data-field=size]');f.value='Arial';s.value='14';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
 await until(()=>evaluate("getComputedStyle(document.querySelector('.ProseMirror')).fontFamily.includes('Arial')"),5000);
 await evaluate("(()=>{const n=[...document.querySelectorAll('#optionsBody label')].find(l=>l.textContent.includes('Canvas width')).querySelector('input');n.value='920';n.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
 await until(()=>evaluate("document.documentElement.style.getPropertyValue('--canvas-width')==='920px'"),5000);
 await evaluate("document.querySelector('#optionsClose').click()");
 console.log('Production editor appearance and local canvas preference');
 // Independent known-text fixture: earlier rich paste and table edits may
 // replace the selection from the scroll test. Do not depend on that text.
 await evaluate("(()=>{const ed=document.querySelector('.ProseMirror'),p=ed.querySelector('p');ed.focus();const r=document.createRange();r.selectNodeContents(p);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r);return true})()");
 await delay(150);
 await send('Input.insertText',{text:' find-target-135 '});
 await until(()=>evaluate("document.querySelector('.ProseMirror').textContent.includes('find-target-135')"),5000);
 await evaluate("document.querySelector('#shortcutsButton').click()");
 await until(()=>evaluate("!!document.querySelector('[data-command=find] .shortcut-key')"),5000);
 await evaluate("document.querySelector('[data-command=find] .shortcut-key').click()");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'s',code:'KeyS',windowsVirtualKeyCode:83,modifiers:2});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'s',code:'KeyS',windowsVirtualKeyCode:83,modifiers:2});
 await until(()=>evaluate("document.querySelector('.option-error').textContent.includes('Already assigned')"),5000);
 await evaluate("document.querySelector('[data-command=find] .shortcut-key').click()");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'g',code:'KeyG',windowsVirtualKeyCode:71,modifiers:2});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'g',code:'KeyG',windowsVirtualKeyCode:71,modifiers:2});
 await until(()=>evaluate("document.querySelector('[data-command=find] .shortcut-key').textContent==='Ctrl+G'"),5000);
 await evaluate("document.querySelector('#optionsClose').click()");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'g',code:'KeyG',windowsVirtualKeyCode:71,modifiers:2});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'g',code:'KeyG',windowsVirtualKeyCode:71,modifiers:2});
 await until(()=>evaluate("document.querySelector('#optionsPanel').dataset.panel==='find'&&!document.querySelector('#optionsPanel').hidden"),5000);
 await evaluate("(()=>{const n=document.querySelector('#findQuery');n.value='find-target-135';n.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
 await until(()=>evaluate("parseInt(document.querySelector('#findCount').textContent,10)>0"),5000);
 await evaluate("(()=>{document.querySelector('#replaceQuery').value='replace-target-135';[...document.querySelectorAll('#optionsBody button')].find(b=>b.textContent==='Replace all').click();return true})()");
 await until(()=>evaluate("document.querySelector('.ProseMirror').textContent.includes('replace-target-135')&&!document.querySelector('.ProseMirror').textContent.includes('find-target-135')"),5000);
 await evaluate("document.querySelector('#optionsClose').click()");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});
 await until(()=>evaluate("document.querySelector('.ProseMirror').textContent.includes('long line')"),5000);
 await evaluate("document.querySelector('#shortcutsButton').click()");
 await evaluate("[...document.querySelectorAll('#optionsBody button')].find(b=>b.textContent==='Restore all defaults').click()");
 await until(()=>evaluate("document.querySelector('[data-command=find] .shortcut-key').textContent==='Ctrl+F'"),5000);
 await evaluate("document.querySelector('#optionsClose').click()");
 console.log('Production shortcut conflicts, reassignment, find/replace and undo/reset');
 await evaluate("(()=>{const script=document.createElement('script');script.src='/prototype-shell.js';document.head.append(script);return true})()");
 await until(()=>evaluate("!!document.querySelector('.testlab-theme-button')"),5000);
 const theme=await evaluate("document.documentElement.dataset.theme");
 await evaluate("document.querySelector('.testlab-theme-button').click()");
 await until(()=>evaluate("document.documentElement.dataset.theme!=="+JSON.stringify(theme)),5000);
 const themeInfo=await evaluate("({color:document.querySelector('meta[name=theme-color]').content,bg:getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),border:getComputedStyle(document.querySelector('header')).borderBottomWidth})");
 if(themeInfo.color!==themeInfo.bg||themeInfo.border!=='0px')throw Error('Theme or header mismatch '+JSON.stringify(themeInfo));
 console.log('Shared shell theme-color matches app palette; borderless chrome');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await delay(100);
 await evaluate("document.querySelector('#settingsButton').click()");
 const mobile=await evaluate("(()=>{const p=document.querySelector('#optionsPanel').getBoundingClientRect(),header=document.querySelector('header').getBoundingClientRect();return {width:innerWidth,scroll:document.documentElement.scrollWidth,left:p.left,right:p.right,header:header.right}})()");
 if(mobile.left<0||mobile.right>mobile.width+1||mobile.scroll>mobile.width+1||mobile.header>mobile.width+1)throw Error('Mobile layout overflow '+JSON.stringify(mobile));
 await evaluate("document.querySelector('#optionsClose').click()");
 console.log('Mobile 390px layout and popover fit viewport');

 // Verify regular text selection and heading hover without block chrome.
 await evaluate("document.querySelector('#optionsClose')?.click()");
 await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 await send('Emulation.setTouchEmulationEnabled',{enabled:false});
 await delay(100);
 await evaluate("(()=>{const ed=document.querySelector('.ProseMirror');ed.focus();const r=document.createRange();r.selectNodeContents(ed);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);return true})()");
 await delay(100);
 await evaluate("(()=>{const d=new DataTransfer();d.setData('text/plain','- alpha item\\n- beta item\\n- gamma item');document.querySelector('.ProseMirror').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));return true})()");
 await until(()=>evaluate("[...document.querySelectorAll('.ProseMirror li')].some(e=>e.textContent==='beta item')"),5000);
 if(await evaluate("!!document.querySelector('.block-tools,.block-gutter,.block-drop-line')"))throw Error('Removed block controls still mounted');
 console.log('No custom block controls mounted');
 await evaluate("(()=>{const p=[...document.querySelectorAll('.ProseMirror li p')].find(e=>e.textContent==='beta item');p.scrollIntoView({block:'center'});document.querySelector('.ProseMirror').focus();const r=document.createRange();r.setStart(p.firstChild,2);r.collapse(true);getSelection().removeAllRanges();getSelection().addRange(r);return true})()");
 await delay(150);
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38,modifiers:1});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38,modifiers:1});
 await until(()=>evaluate("[...document.querySelectorAll('.ProseMirror li')].find(e=>e.textContent==='beta item')?.nextElementSibling?.textContent==='alpha item'"),5000);
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40,modifiers:1});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40,modifiers:1});
 await until(()=>evaluate("[...document.querySelectorAll('.ProseMirror li')].find(e=>e.textContent==='beta item')?.previousElementSibling?.textContent==='alpha item'"),5000);
 console.log('Production Alt+Up/Down restored without drag controls');
 const titleMetrics=await evaluate("(()=>{const t=document.querySelector('#title'),s=getComputedStyle(t);return {height:t.getBoundingClientRect().height,font:parseFloat(s.fontSize),line:parseFloat(s.lineHeight)}})()");
 if(titleMetrics.height<titleMetrics.font*1.4||titleMetrics.line<titleMetrics.font*1.3)throw Error('Title vertical room '+JSON.stringify(titleMetrics));
 console.log('Title has descender clearance');
 await evaluate("(()=>{const li=[...document.querySelectorAll('.ProseMirror li')].find(e=>e.textContent==='beta item'),p=li.querySelector('p'),ed=document.querySelector('.ProseMirror');ed.focus();const r=document.createRange();r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r);return true})()");
 await until(()=>evaluate("!document.querySelector('#format').hidden&&document.querySelector('[data-cmd=formatBlock]').textContent.includes('Bulleted list')"),5000);
 await evaluate("document.querySelector('[data-cmd=formatBlock]').click()");
 await until(()=>evaluate("!document.querySelector('#format').hidden&&!document.querySelector('#menu').hidden&&document.querySelector('#search').hidden&&!!document.querySelector('.type-tick')"),5000);
 await evaluate("[...document.querySelectorAll('#items button')].find(b=>b.textContent.includes('Checklist')).click()");
 await until(()=>evaluate("[...document.querySelectorAll('.ProseMirror ul[data-task-list] > li')].some(e=>e.textContent.includes('beta item'))"),5000);
 console.log('Production contextual block type dropdown stays anchored and changes only selected item');


 await delay(300);
 await evaluate("(()=>{document.activeElement.blur();getSelection()?.removeAllRanges();const h=document.querySelector('.section-toggle').closest('h1,h2,h3,h4,h5,h6');window.scrollTo({top:Math.max(0,window.scrollY+h.getBoundingClientRect().top-180),behavior:'instant'});return true})()");
 await until(()=>evaluate("(()=>{const r=document.querySelector('.section-toggle').getBoundingClientRect();return r.top>50&&r.bottom<innerHeight})()"),5000);
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:3,y:5});
 await delay(200);
 const arrow=await evaluate("(()=>{const b=document.querySelector('.section-toggle'),r=b.closest('h1,h2,h3,h4,h5,h6').getBoundingClientRect(),a=b.getBoundingClientRect();return {opacity:getComputedStyle(b).opacity,hasHover:matchMedia('(hover:hover)').matches,x:r.left+Math.min(25,r.width/2),y:r.top+r.height/2,bx:a.left+a.width/2,by:a.top+a.height/2}})()");
 if(Number(arrow.opacity)!==(arrow.hasHover?0:1))throw Error('Unexpected heading affordance at rest '+JSON.stringify(arrow));
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:arrow.x,y:arrow.y});
 await delay(250);
 const hover=await evaluate("(()=>{const b=document.querySelector('.section-toggle');return {opacity:getComputedStyle(b).opacity,hover:b.closest('h1,h2,h3,h4,h5,h6').matches(':hover'),target:document.elementFromPoint("+arrow.x+","+arrow.y+")?.outerHTML.slice(0,200)}})()");
 if(Number(hover.opacity)!==1)throw Error('Heading hover failed '+JSON.stringify({arrow,hover}));
 const hit=await evaluate("(()=>{const b=document.querySelector('.section-toggle'),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:document.elementFromPoint(x,y)?.closest('.section-toggle')===b}})()");
 if(!hit.hit)throw Error('Heading control not hittable '+JSON.stringify(hit));
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:hit.x,y:hit.y});
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x:hit.x,y:hit.y,button:'left',buttons:1,clickCount:1});
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:hit.x,y:hit.y,button:'left',buttons:0,clickCount:1});
 await until(()=>evaluate("document.querySelector('.section-toggle').getAttribute('aria-expanded')==='false'&&!!document.querySelector('.section-collapsed')"),5000);
 await evaluate("document.querySelector('.section-toggle').click()");
 await until(()=>evaluate("document.querySelector('.section-toggle').getAttribute('aria-expanded')==='true'"),5000);
 console.log('Heading chevron hidden at rest, revealed on hover, collapses and expands');

 // A minimal existing-style app without a root background or theme meta.
 await evaluate("(()=>{const f=document.createElement('iframe');f.id='shellFixture';f.hidden=true;f.src='/shell-fixture.html';document.body.append(f);return true})()");
 await until(()=>evaluate("!!document.querySelector('#shellFixture')?.contentDocument?.querySelector('.testlab-theme-button')"),5000);
 const fallback=await evaluate("(()=>{const f=document.querySelector('#shellFixture'),d=f.contentDocument;return {meta:d.querySelector('meta[name=theme-color]')?.content,body:f.contentWindow.getComputedStyle(d.body).backgroundColor}})()");
 if(fallback.meta!==fallback.body)throw Error('Shared body-background fallback failed '+JSON.stringify(fallback));
 console.log('Shared shell creates missing theme metadata using body background');


}finally{
 socket?.close();
 chrome.kill();
 await new Promise(resolve=>{if(chrome.exitCode!==null||chrome.signalCode!==null)resolve();else{chrome.once('exit',resolve);setTimeout(()=>{chrome.kill('SIGKILL');resolve()},3000).unref()}});
 await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
