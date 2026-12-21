// Shared editor chrome. Never imported by the public renderer.
const paths={menu:'M4 6h16M4 12h16M4 18h16',workspace:'M3 5h18v15H3zM3 9h18M8 9v11',layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',image:'M3 4h18v16H3zM4 17l6-6 4 4 3-3 4 4M8 8h.01',design:'m4 16-1 5 5-1L21 7l-4-4zM14 6l4 4',preview:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',fields:'M4 5h16M4 12h16M4 19h16M8 3v4M16 10v4M10 17v4',code:'m8 5-7 7 7 7m8-14 7 7-7 7',add:'M12 4v16M4 12h16',more:'M5 12h.01M12 12h.01M19 12h.01',undo:'M8 4 3 9l5 5M3 9h11a7 7 0 0 1 0 14',redo:'m16 4 5 5-5 5M21 9H10a7 7 0 0 0 0 14',left:'M3 4h18v16H3zM8 4v16',right:'M3 4h18v16H3zM16 4v16',focus:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',check:'m5 12 4 4L19 6',upload:'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',download:'M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3',info:'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',close:'m5 5 14 14M19 5 5 19',back:'m10 5-7 7 7 7M3 12h18',zoom:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6',fit:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M7 7h10v10H7z'};
export const escapeUI=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const icon=name=>'<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[name]||paths.more)+'"/></svg>';
export function iconButton(name,label,attributes=''){return '<button class="ui-button" aria-label="'+escapeUI(label)+'" data-tooltip="'+escapeUI(label)+'" '+attributes+'>'+icon(name)+'</button>'}

export function installStudioUI(){
 let menu=null,returnFocus=null,tipTarget=null,timer;
 const tooltip=document.createElement('div');tooltip.id='studioTooltip';tooltip.className='studio-tooltip';tooltip.role='tooltip';tooltip.hidden=true;document.body.append(tooltip);
 function hideTip(){clearTimeout(timer);tooltip.hidden=true;tipTarget?.removeAttribute('aria-describedby');tipTarget=null}
 function showTip(target,delay=0){hideTip();if(!target?.dataset.tooltip)return;tipTarget=target;timer=setTimeout(()=>{if(!target.isConnected)return;tooltip.textContent=target.dataset.tooltip;tooltip.hidden=false;target.setAttribute('aria-describedby',tooltip.id);const r=target.getBoundingClientRect();tooltip.style.left=Math.max(8,Math.min(r.left,innerWidth-tooltip.offsetWidth-8))+'px';tooltip.style.top=(r.bottom+tooltip.offsetHeight+12<innerHeight?r.bottom+7:r.top-tooltip.offsetHeight-7)+'px'},delay)}
 function closeMenu(restore=false){if(!menu)return;menu.hidden=true;returnFocus?.setAttribute('aria-expanded','false');menu=null;if(restore&&returnFocus?.isConnected)returnFocus.focus();returnFocus=null}
 function openMenu(id,anchor){const next=document.getElementById(id);if(!next)return;if(menu===next){closeMenu(true);return}closeMenu();hideTip();menu=next;returnFocus=anchor;menu.hidden=false;menu.tabIndex=-1;anchor.setAttribute('aria-expanded','true');const r=anchor.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(r.left,innerWidth-menu.offsetWidth-8))+'px';menu.style.top=Math.min(r.bottom+6,innerHeight-menu.offsetHeight-8)+'px';(menu.querySelector('button:not(:disabled),a[href]')||menu).focus()}
 document.addEventListener('pointerover',event=>{const target=event.target.closest('[data-tooltip]');if(target&&target!==tipTarget)showTip(target,350)});
 document.addEventListener('pointerout',event=>{if(tipTarget&&!tipTarget.contains(event.relatedTarget))hideTip()});
 document.addEventListener('focusin',event=>showTip(event.target.closest('[data-tooltip]')));
 document.addEventListener('focusout',hideTip);
 document.addEventListener('pointerdown',event=>{hideTip();for(const grid of document.querySelectorAll('.grid-preview[open]'))if(!grid.contains(event.target))grid.open=false;if(menu&&!menu.contains(event.target)&&!returnFocus?.contains(event.target))closeMenu()});
 document.addEventListener('click',event=>{if(menu?.contains(event.target)&&event.target.closest('button,a[href]')&&!event.target.closest('[data-menu-target]'))queueMicrotask(()=>closeMenu(!document.querySelector('[role="dialog"]')))},true);
 document.addEventListener('click',event=>{const toggle=event.target.closest('[data-menu-target]');if(toggle){openMenu(toggle.dataset.menuTarget,toggle);return}if(menu&&menu.contains(event.target)&&event.target.closest('button,a[href]'))closeMenu(true)});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){hideTip();for(const grid of document.querySelectorAll('.grid-preview[open]')){grid.open=false;grid.querySelector('summary').focus()}if(menu){event.preventDefault();closeMenu(true)}}
  if(!menu)return;
  const items=[...menu.querySelectorAll('button:not(:disabled),a[href]')],index=items.indexOf(document.activeElement);
  if(!items.length){if(event.key==='Tab')closeMenu(true);return}
  if(['ArrowDown','ArrowUp','Home','End','Tab'].includes(event.key)){event.preventDefault();const step=event.key==='ArrowUp'||event.shiftKey?-1:1;items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+step+items.length)%items.length]?.focus()}
 },true);
 return {close:()=>closeMenu(),iconify(root=document){
  for(const button of root.querySelectorAll('button[data-icon]')){const label=button.getAttribute('aria-label')||button.title||button.textContent.trim();button.classList.add('ui-button');button.setAttribute('aria-label',label);button.dataset.tooltip||=label;button.removeAttribute('title');button.innerHTML=icon(button.dataset.icon);if(button.dataset.menuTarget){button.setAttribute('aria-haspopup','menu');if(!button.hasAttribute('aria-expanded'))button.setAttribute('aria-expanded','false')}}
 }};
}

// Reuse the existing validated field controls, but give them a single hierarchy.
export function organizeProperties(root,node,{label,actions=''}){
 const advanced=document.createElement('details');advanced.className='property-section advanced';advanced.innerHTML='<summary>Advanced</summary>';
 const groups=new Map(['Content','Layout','Appearance'].map(name=>{const section=document.createElement('details');section.className='property-section';section.open=true;section.innerHTML='<summary>'+name+'</summary>';return [name,section]}));
 const notes=[];
 const fieldGroup=el=>{
  if(el.matches('.area-editor'))return 'Layout';
  if(el.matches('.focal-field'))return 'Layout';
  if(el.querySelector('[data-node-style-ref],[data-node-appearance]'))return 'Appearance';
  const key=el.querySelector('[data-node-prop]')?.dataset.nodeProp||el.querySelector('[data-asset-prop]')?.dataset.assetProp||'';
  if(el.querySelector('[data-asset-prop="src"]'))return 'Advanced';
  if(['columns','rows','fit','overflow','constrainHeight','heightFactor'].includes(key))return 'Layout';
  if(['background','gap','padding','border','role','tone','weight','style'].includes(key))return 'Appearance';
  if(node?.type==='image'&&key==='source')return 'Advanced';
  return 'Content';
 };
 for(const help of root.querySelectorAll('.help')){
  if(!help.textContent.trim()){help.remove();continue}
  const field=help.closest('.field');
  if(field){const label=field.querySelector('label');if(label){const button=document.createElement('button');button.className='ui-help';button.type='button';button.innerHTML=icon('info');button.setAttribute('aria-label','About '+label.textContent);button.dataset.tooltip=help.textContent;label.append(button)}}
  else notes.push(help.textContent);
  help.remove();
 }
 for(const el of [...root.children]){
  if(el.matches('.area-editor')){const grid=el.querySelector('.area-grid');if(grid){const picker=document.createElement('details');picker.className='grid-preview';const summary=document.createElement('summary');summary.className='ui-button';summary.setAttribute('aria-label','Grid picker');summary.dataset.tooltip='Grid picker';summary.innerHTML=icon('fit');picker.append(summary,grid);grid.style.width=Math.min(220,Number(grid.style.gridTemplateColumns.match(/\d+/)?.[0]||1)*22+12)+'px';el.querySelector('.area-title').append(picker)}}
  if(el.matches('.selection-path')){advanced.append(el);continue}
  if(el.matches('.info-title,.info-sub,.rule,.upper')){el.remove();continue}
  if(el.matches('details')){while(el.children.length>1)advanced.append(el.children[1]);el.remove();continue}
  if(el.matches('p')){if(el.textContent)notes.push(el.textContent);el.remove();continue}
  if(el.matches('.field,.area-editor')){const group=fieldGroup(el);(group==='Advanced'?advanced:groups.get(group)).append(el);continue}
  if(el.matches('[data-section="styles"]')){el.className='ui-button';el.setAttribute('aria-label','Open style library');el.dataset.tooltip='Open style library';el.innerHTML=icon('layers');const label=groups.get('Appearance').querySelector('[data-node-style-ref]')?.closest('.field')?.querySelector('label');if(label){label.firstChild.textContent='Style';label.append(el)}else groups.get('Appearance').append(el);continue}
  if(el.matches('div[style]')&&el.querySelector('[data-act="duplicate-node"]')){el.remove();continue}
  groups.get('Content').append(el);
 }
 if(node){const id=document.createElement('div');id.className='property-id';id.textContent='ID · '+node.id;advanced.querySelector('summary').after(id)}
 const heading=document.createElement('div');heading.className='property-heading';heading.innerHTML='<strong>'+escapeUI(label)+'</strong>'+actions+(notes.length?iconButton('info','About this object','data-property-help'):'');
 if(notes.length)heading.querySelector('[data-property-help]').dataset.tooltip=notes.join('\n\n');
 root.replaceChildren(heading,...[...groups.values()].filter(el=>el.children.length>1),...(advanced.children.length>1?[advanced]:[]));
}
