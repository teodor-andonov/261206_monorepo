import {PAGE_WIDTH,fitWidth,zoomAt} from './canvas-camera.mjs';
import {tracks,cellAt,areaRect,moveAreas,resizeArea,fitArea,locate,canContain,contains} from './canvas-geometry.mjs';

const input = el => el?.closest('input,textarea,select,[contenteditable="true"]');
const boxStyle = (el,r) => Object.assign(el.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
const rectBetween = (a,b) => ({left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)});
const intersects = (a,b) => a.left<=b.left+b.width&&a.left+a.width>=b.left&&a.top<=b.top+b.height&&a.top+a.height>=b.top;

// Browser adapter: measure the renderer's resolved tracks, including intrinsic rows.
export function measureGrid(el,zoom=1) {
  const css=getComputedStyle(el),r=el.getBoundingClientRect();
  const sizes=value=>(value.match(/[\d.]+px/g)||[]).map(parseFloat);
  return {x:tracks(sizes(css.gridTemplateColumns).map(n=>n*zoom),r.left+(parseFloat(css.borderLeftWidth)+parseFloat(css.paddingLeft))*zoom,parseFloat(css.columnGap)*zoom||0),
    y:tracks(sizes(css.gridTemplateRows).map(n=>n*zoom),r.top+(parseFloat(css.borderTopWidth)+parseFloat(css.paddingTop))*zoom,parseFloat(css.rowGap)*zoom||0)};
}

// Each mount owns its listeners and transient DOM. No gesture mutates the document.
export function createStudioCanvas(host) {
  const cameras=new Map(),selections=new Map();
  let mounted=null;
  function mount(page,scope,selected) {
    mounted?.destroy();mounted=null;
    if(!page)return;
    const abort=new AbortController(),on=(el,type,fn,options={})=>el.addEventListener(type,fn,{...options,signal:abort.signal});
    const shell=page.closest('.editor-shell');shell.classList.add('has-canvas');
    const bar=host.controls,status=host.status;
    const viewport=document.createElement('div');viewport.className='canvas-viewport';viewport.tabIndex=0;viewport.setAttribute('aria-label','Design canvas. Space drag to pan; control wheel to zoom; select then drag to move.');
    const stage=document.createElement('div');stage.className='canvas-stage';stage.style.width=PAGE_WIDTH+'px';
    const overlay=document.createElement('div');overlay.className='canvas-overlay';
    page.before(viewport);stage.append(page);viewport.append(stage,overlay);
    let camera=cameras.get(scope)||fitWidth(viewport.clientWidth),ids=selections.get(scope)||[],gesture=null,space=false,menu=null,cycle=null,drop=null;
    if(selected&&!ids.includes(selected))ids=[selected];
    ids=ids.filter(id=>locate(host.nodes(),id));
    const element=id=>[...page.querySelectorAll('[data-node-id]')].find(el=>el.dataset.nodeId===id);
    const point=event=>({x:event.clientX,y:event.clientY});
    const local=p=>{const r=viewport.getBoundingClientRect();return {x:p.x-r.left,y:p.y-r.top}};
    const info=id=>locate(host.nodes(),id);
    const grid=id=>{const el=element(id);if(!el)return null;const measured=measureGrid(el,camera.zoom);return measured.x.length&&measured.y.length?measured:null};
    const viewportRect=el=>{const r=el.getBoundingClientRect(),v=viewport.getBoundingClientRect();return {left:r.left-v.left,top:r.top-v.top,width:r.width,height:r.height}};
    let hovered=null,hoverPoint=null;
    function paintHover(){
      overlay.querySelector('.canvas-hover')?.remove();
      for(const row of document.querySelectorAll('#structureTree .is-hovered'))row.classList.remove('is-hovered');
      if(!hovered||gesture||drop||menu||space)return;
      let visible=hovered;
      while(visible&&!document.querySelector('#structureTree [data-row-id="'+CSS.escape(visible)+'"]'))visible=info(visible)?.parent?.id;
      document.querySelector('#structureTree [data-row-id="'+CSS.escape(visible||'')+'"]')?.classList.add('is-hovered');
      const el=element(hovered);
      if(!el||ids.includes(hovered))return;
      const frame=document.createElement('div');frame.className='canvas-hover';frame.dataset.hoverId=hovered;boxStyle(frame,viewportRect(el));overlay.prepend(frame);
    }
    function hover(id,p=null){const changed=hovered!==id;hovered=id;hoverPoint=p;if(changed)paintHover()}
    function say(text) {status.textContent=text}
    function paintCamera() {
      cameras.set(scope,{...camera});stage.style.transform=`translate(${camera.x}px,${camera.y}px) scale(${camera.zoom})`;
      bar.querySelector('.canvas-zoom').textContent=Math.round(camera.zoom*100)+'%';paint();
      if(hoverPoint)hover(hits(hoverPoint)[0]||null,hoverPoint);
    }
    function paint() {
      overlay.replaceChildren();
      for(const el of page.querySelectorAll('[data-canvas-movable]'))el.removeAttribute('data-canvas-movable');
      for(const el of page.querySelectorAll('.chosen'))el.classList.remove('chosen');
      for(const id of ids){
        const el=element(id);if(!el)continue;
        const frame=document.createElement('div');frame.className='canvas-selection';frame.dataset.selectedId=id;boxStyle(frame,viewportRect(el));overlay.append(frame);
        if(ids.length===1&&info(id)?.parent&&info(id)?.node.area){
          if(info(id).node.slot!=='main'&&info(id).node.variant!=='site-logo')el.dataset.canvasMovable='true';
          for(const handle of ['nw','n','ne','e','se','s','sw','w']){const h=document.createElement('button');h.className='canvas-handle '+handle;h.dataset.handle=handle;h.setAttribute('aria-label','Resize '+handle);frame.append(h)}
        }
      }
      if(!gesture&&!drop)say(ids.length>1?ids.length+' selected':'');
      paintHover();
    }
    function select(next,notify=true) {
      ids=next;selections.set(scope,[...ids]);if(notify)host.select(ids);paint();
    }
    function hits(p) {
      const result=[];
      for(const candidate of document.elementsFromPoint(p.x,p.y)){
        const el=candidate.closest('[data-node-id]');
        if(el&&page.contains(el)&&!result.includes(el.dataset.nodeId)&&info(el.dataset.nodeId))result.push(el.dataset.nodeId);
      }
      // Keep paint order among siblings, but always prefer authored descendants.
      return result.sort((a,b)=>contains(info(a).node,b)?1:contains(info(b).node,a)?-1:0);
    }
    function toggle(id) {
      if(!id)return;
      if(ids.length&&info(ids[0])?.parent!==info(id)?.parent){say('Select siblings inside the same Box.');return}
      select(ids.includes(id)?ids.filter(n=>n!==id):[...ids,id]);
    }
    function targetAt(p,exclude=[]) {
      const stack=hits(p).map(info);
      if(stack[0]?.node.type==='card'&&(stack[0].node.source||stack[0].node.reference))return null;
      return stack.find(f=>canContain(f.node)&&!exclude.some(id=>contains(info(id).node,f.node.id)));
    }
    function cue(parent,areas,label) {
      paint();const g=grid(parent);if(!g)return;
      const v=viewport.getBoundingClientRect();
      const r={left:g.x[0].start-v.left,top:g.y[0].start-v.top,width:g.x.at(-1).end-g.x[0].start,height:g.y.at(-1).end-g.y[0].start};
      const background=document.createElement('div');background.className='canvas-grid-cue';boxStyle(background,r);overlay.append(background);
      for(const axis of ['x','y'])for(const t of g[axis]){
        const line=document.createElement('i');line.className='grid-line '+axis;
        if(axis==='x')Object.assign(line.style,{left:t.start-v.left+'px',top:r.top+'px',height:r.height+'px'});
        else Object.assign(line.style,{left:r.left+'px',top:t.start-v.top+'px',width:r.width+'px'});
        overlay.append(line);
      }
      for(const a of areas){const footprint=document.createElement('div');footprint.className='canvas-footprint';const r=areaRect(g,a);boxStyle(footprint,{...r,left:r.left-v.left,top:r.top-v.top});overlay.append(footprint)}
      const node=info(parent)?.node,occupied=(node?.children||[]).filter(n=>!ids.includes(n.id)&&n.area&&areas.some(a=>a.x1<n.area.x2&&a.x2>n.area.x1&&a.y1<n.area.y2&&a.y2>n.area.y1)).length;
      say(label+' · '+areas.map(a=>`${a.x1},${a.y1} → ${a.x2},${a.y2}`).join(' / ')+(occupied?' · overlaps '+occupied+' object(s)':''));
    }
    function closeMenu(){menu?.remove();menu=null}
    function cancel() {
      if(gesture?.preview)for(const [el,style] of gesture.preview)el.style.transform=style;
      gesture=null;drop=null;viewport.classList.remove('is-panning','is-manipulating');paint();
    }
    function restorePreview(g){for(const [el,style] of g.preview||[])el.style.transform=style}
    function previewMove(g,areas){
      g.preview??=g.ids.map(id=>[element(id),element(id).style.transform]);
      g.preview.forEach(([el,style],i)=>{
        const before=areaRect(g.grid,g.areas[i]),after=areaRect(g.grid,areas[i]);
        el.style.transform=(style?style+' ':'')+`translate(${(after.left-before.left)/camera.zoom}px,${(after.top-before.top)/camera.zoom}px)`;
      });
    }
    function commit(operation) {
      if(!host.ready()){say('Finish the current edit or resolve file changes first.');return}
      const current=[...ids];cancel();host.commit(current,operation);
    }
    function edit(kind){if(kind==='forward'||kind==='backward')commit({kind:'order',direction:kind});else commit({kind})}
    function changeView(action){cancel();closeMenu();const p={x:viewport.clientWidth/2,y:viewport.clientHeight/2};camera=action==='fit'?fitWidth(viewport.clientWidth):zoomAt(camera,action==='actual'?1:camera.zoom*(action==='in'?1.2:1/1.2),p);paintCamera()}
    on(bar,'click',event=>{const button=event.target.closest('[data-view]');if(button)changeView(button.dataset.view)});
    on(viewport,'wheel',event=>{
      event.preventDefault();if(gesture)return;
      if(event.ctrlKey||event.metaKey)camera=zoomAt(camera,camera.zoom*Math.exp(-event.deltaY*.002),local(point(event)));
      else {const unit=event.deltaMode===1?16:event.deltaMode===2?viewport.clientHeight:1;camera={...camera,x:camera.x-event.deltaX*unit,y:camera.y-event.deltaY*unit}}
      closeMenu();paintCamera();
    },{passive:false});
    on(viewport,'pointerdown',event=>{
      if(event.button!==0&&event.button!==1)return;
      if(event.target.closest('.canvas-menu'))return;
      event.preventDefault();event.stopPropagation();viewport.focus({preventScroll:true});closeMenu();
      const p=point(event),pan=space||event.button===1;
      hover(null);
      if(pan){gesture={kind:'pan',start:p,camera:{...camera}};viewport.classList.add('is-panning')}
      else if(!host.ready()){say('Finish the current field or resolve file changes before editing.');return}
      else if(event.shiftKey){const hit=hits(p)[0],parent=ids.length?info(ids[0])?.parent:info(hit)?.parent;gesture={kind:'marquee',start:p,hit,parent:parent?.id,previous:[...ids]}}
      else if(event.altKey){const stack=hits(p);if(!stack.length)return;const same=cycle&&Math.hypot(cycle.p.x-p.x,cycle.p.y-p.y)<6&&cycle.stack.join()===stack.join();const index=same?(cycle.index+1)%stack.length:0;cycle={p,stack,index};select([stack[index]]);return}
      else {
        const handle=event.target.closest('[data-handle]')?.dataset.handle;
        const hit=handle?ids[0]:hits(p)[0];
        if(!hit){select([]);return}
        if(!ids.includes(hit)){select([hit]);gesture={kind:'select',start:p}}
        else {
          const f=info(hit);if(!f?.parent||!f.node.area)return;
          const g=grid(f.parent.id);if(!g)return;
          gesture={kind:handle?'resize':'move',handle,start:p,parent:f.parent.id,grid:g,areas:ids.map(id=>({...info(id).node.area})),startCell:{x:cellAt(g.x,p.x),y:cellAt(g.y,p.y)},revision:host.revision(),ids:[...ids]};
        }
      }
      if(gesture)viewport.setPointerCapture(event.pointerId);
    });
    on(viewport,'pointermove',event=>{
      if(!gesture){if(event.target.closest('.canvas-handle'))hover(null);else if(!event.target.closest('.canvas-menu')&&!document.querySelector('[role="menu"]:not([hidden]),[role="dialog"]'))hover(hits(point(event))[0]||null,point(event));return}const p=point(event),g=gesture;
      if(g.kind==='pan'){camera={...camera,x:g.camera.x+p.x-g.start.x,y:g.camera.y+p.y-g.start.y};paintCamera();return}
      if(g.kind==='select')return;
      if(Math.hypot(p.x-g.start.x,p.y-g.start.y)<4&&!g.moved)return;
      g.moved=true;viewport.classList.add('is-manipulating');
      if(g.kind==='marquee'){
        paint();const rect=rectBetween(local(g.start),local(p)),frame=document.createElement('div');frame.className='canvas-marquee';boxStyle(frame,rect);overlay.append(frame);
        say('Select siblings in '+(g.parent||'this scope'));return;
      }
      if(host.revision()!==g.revision||!host.ready()){cancel();say('Document changed; gesture cancelled.');return}
      if(g.kind==='move'&&(event.ctrlKey||event.metaKey)&&ids.length===1){
        restorePreview(g);
        const target=targetAt(p,ids),targetGrid=target&&grid(target.node.id);
        if(targetGrid){g.operation={kind:'reparent',parent:target.node.id,area:fitArea(g.areas[0],target.node.columns,target.node.rows,cellAt(targetGrid.x,p.x),cellAt(targetGrid.y,p.y))};cue(target.node.id,[g.operation.area],'Move into '+target.node.id);return}
        g.operation=null;paint();say('Hold over an editable Box to move into it.');return;
      }
      const areas=g.kind==='resize'?[resizeArea(g.areas[0],g.handle,g.grid,p)]:moveAreas(g.areas,cellAt(g.grid.x,p.x)-g.startCell.x,cellAt(g.grid.y,p.y)-g.startCell.y,g.grid.x.length,g.grid.y.length);
      if(g.kind==='move')previewMove(g,areas);
      g.operation={kind:'areas',areas};cue(g.parent,areas,g.kind==='resize'?'Resize':'Move');
    });
    on(viewport,'pointerleave',()=>hover(null));
    on(document,'pointerover',event=>{const row=event.target.closest('#structureTree [data-row-id]');if(row&&info(row.dataset.rowId))hover(row.dataset.rowId)});
    on(document,'pointerout',event=>{const row=event.target.closest('#structureTree [data-row-id]');if(row&&!row.contains(event.relatedTarget))hover(null)});
    on(viewport,'pointerup',event=>{
      if(!gesture)return;const g=gesture;
      if(viewport.hasPointerCapture(event.pointerId))viewport.releasePointerCapture(event.pointerId);
      if(g.kind==='marquee'){
        if(!g.moved){cancel();toggle(g.hit);return}
        const rect=rectBetween(local(g.start),local(point(event))),siblings=g.parent?info(g.parent)?.node.children:host.nodes();
        const next=(siblings||[]).filter(n=>element(n.id)&&intersects(rect,viewportRect(element(n.id)))).map(n=>n.id);
        cancel();select([...new Set([...g.previous,...next])]);return;
      }
      const operation=g.operation;
      if(g.moved&&operation&&g.revision===host.revision()&&host.ready())commit(operation);else cancel();
    });
    on(viewport,'pointercancel',cancel);on(viewport,'lostpointercapture',()=>{if(gesture)cancel()});
    on(viewport,'click',event=>{if(!event.target.closest('.canvas-menu')){
      if(event.detail===0){const id=event.target.closest('[data-node-id]')?.dataset.nodeId;if(id&&info(id))select([id])}
      event.preventDefault();event.stopPropagation()
    }},{capture:true});
    on(viewport,'dblclick',event=>{event.preventDefault();event.stopPropagation();const hit=hits(point(event))[0];if(hit){select([hit]);host.focusText(hit)}});
    function openMenu(p,stack=[]) {
      hover(null);
      closeMenu();menu=document.createElement('div');menu.className='canvas-menu';menu.setAttribute('role','menu');menu.style.left=Math.max(4,Math.min(p.x,viewport.clientWidth-205))+'px';menu.style.top=Math.max(4,Math.min(p.y,viewport.clientHeight-260))+'px';
      const label=document.createElement('strong');label.textContent=stack.length?'Select underneath':'Selection';menu.append(label);
      const parent=document.createElement('button');parent.textContent='Select parent';parent.dataset.selectParent='';parent.disabled=ids.length!==1||!info(ids[0])?.parent;parent.onclick=()=>{const id=info(ids[0])?.parent?.id;closeMenu();if(id)select([id]);viewport.focus({preventScroll:true})};menu.append(parent);
      for(const id of stack){const button=document.createElement('button');button.textContent=host.label?.(info(id).node)||info(id).node.name||id;button.onclick=()=>{select([id]);closeMenu()};menu.append(button)}
      for(const [kind,label] of [['duplicate','Duplicate · Ctrl/⌘ D'],['delete','Delete'],['forward','Bring forward'],['backward','Send back']]){const button=document.createElement('button');button.textContent=label;button.disabled=!ids.length||ids.some(id=>host.protected?.(id));button.onclick=()=>{closeMenu();edit(kind)};menu.append(button)}
      viewport.append(menu);
      menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    }
    on(viewport,'contextmenu',event=>{event.preventDefault();openMenu(local(point(event)),hits(point(event)))});
    on(document,'pointerdown',event=>{if(!viewport.contains(event.target))hover(null);if(menu&&!menu.contains(event.target))closeMenu()});
    on(document,'keydown',event=>{
      if(input(event.target))return;
      if(menu&&menu.contains(event.target)&&['ArrowDown','ArrowUp','Home','End','Tab'].includes(event.key)){
        const items=[...menu.querySelectorAll('button:not(:disabled)')],index=items.indexOf(document.activeElement);event.preventDefault();
        items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowUp'||event.shiftKey?-1:1)+items.length)%items.length]?.focus();return;
      }
      if(event.code==='Space'&&viewport.contains(document.activeElement)){space=true;hover(null);viewport.classList.add('can-pan');event.preventDefault()}
      if(event.key==='Escape'){if(gesture||menu){event.preventDefault();event.stopImmediatePropagation();cancel();closeMenu();viewport.focus({preventScroll:true})}return}
      if(!viewport.contains(document.activeElement)||!ids.length||!host.ready())return;
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='d'){event.preventDefault();edit('duplicate')}
      else if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();edit('delete')}
      else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
        const f=info(ids[0]);if(!f?.parent||ids.some(id=>!info(id)?.node.area))return;event.preventDefault();
        commit({kind:'areas',areas:moveAreas(ids.map(id=>info(id).node.area),event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0,event.key==='ArrowUp'?-1:event.key==='ArrowDown'?1:0,f.parent.columns,f.parent.rows)});
      }
    },{capture:true});
    on(document,'keyup',event=>{if(event.code==='Space'){space=false;viewport.classList.remove('can-pan')}});
    on(window,'blur',()=>{space=false;cancel();closeMenu()});
    function dropTarget(event,count) {
      const p=point(event),stack=hits(p),first=stack[0]&&info(stack[0]),image=count===1&&first?.node.type==='image'?first:null;
      if(image)return {image:image.node.id,scope};
      const target=targetAt(p),g=target&&grid(target.node.id);
      if(!g)return null;
      return {parent:target.node.id,area:fitArea({x1:1,y1:1,x2:2,y2:2},target.node.columns,target.node.rows,cellAt(g.x,p.x),cellAt(g.y,p.y)),scope};
    }
    on(viewport,'dragover',event=>{
      const transfer=event.dataTransfer;
      if(![...transfer.types].some(t=>t==='Files'||t==='application/x-ta-asset'))return;
      event.preventDefault();event.stopPropagation();closeMenu();
      const count=Math.max(1,transfer.items.length),target=host.ready()?dropTarget(event,count):null;drop=target;
      transfer.dropEffect=target?'copy':'none';
      if(target?.parent)cue(target.parent,[target.area],`Place ${count} image${count===1?'':'s'} in ${target.parent}`);
      else if(target?.image){paint();const frame=document.createElement('div');frame.className='canvas-footprint';boxStyle(frame,viewportRect(element(target.image)));overlay.append(frame);say('Replace this Image’s source · preserve fit and binding')}
      else {paint();say('Drop into an authored Box. Generated content is read-only.')}
    });
    on(viewport,'dragleave',event=>{if(!viewport.contains(event.relatedTarget)){drop=null;paint()}});
    on(viewport,'drop',event=>{
      event.preventDefault();event.stopPropagation();const transfer=event.dataTransfer,files=[...transfer.files],asset=transfer.getData('application/x-ta-asset');
      const target=host.ready()?dropTarget(event,files.length||1):null;drop=null;paint();
      if(!target){say('No editable destination. Choose an authored Box.');return}
      host.drop({target,files,assets:asset?[asset]:[]});
    });
    const observer=new ResizeObserver(()=>{paint()});observer.observe(viewport);observer.observe(page);
    mounted={scope,view:changeView,menu:()=>openMenu({x:viewport.clientWidth-208,y:4}),select:next=>select(next,false),message:say,destroy(){hover(null);cancel();status.textContent='';abort.abort();observer.disconnect();closeMenu();cameras.set(scope,{...camera});selections.set(scope,[...ids])}};
    paintCamera();
  }
  return {mount,view:action=>mounted?.view(action),menu:()=>mounted?.menu(),select:ids=>mounted?.select(ids),message:text=>mounted?.message(text),destroy(){mounted?.destroy();mounted=null},clearSelection(scope,ids){selections.set(scope,ids);if(mounted?.scope===scope)mounted.select(ids)}};
}
