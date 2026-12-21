import {centredPoint,pointFromPointer} from './image-position.mjs';

// Transient sidebar gesture. Only pointerup accepts a document edit.
export function installImagePosition({node,scope,revision,ready,preview,commit,invalid}){
  let drag=null;
  const clear=restore=>{
    if(!drag)return;const previous=drag;drag=null;
    if(previous.el.hasPointerCapture(previous.pointer))previous.el.releasePointerCapture(previous.pointer);
    if(restore)preview(previous.before);
  };
  const paint=(control,p)=>{control.querySelector('.focal-marker').style.left=p.x+'%';control.querySelector('.focal-marker').style.top=p.y+'%';
    for(const k of ['x','y'])document.querySelector('[data-focal-axis="'+k+'"]')?.setAttribute('value',String(p[k]));
    for(const k of ['x','y']){const field=document.querySelector('[data-focal-axis="'+k+'"]');if(field)field.value=p[k]}
  };
  const valid=()=>drag&&drag.scope===scope()&&drag.revision===revision()&&drag.id===node()?.id&&ready();
  document.addEventListener('pointerdown',event=>{
    const control=event.target.closest('[data-focal-preview]');if(!control||control.getAttribute('aria-disabled')==='true'||event.button!==0||!ready())return;
    event.preventDefault();const n=node();if(!n)return;
    control.focus({preventScroll:true});drag={el:control,pointer:event.pointerId,id:n.id,scope:scope(),revision:revision(),before:n.focalPoint||centredPoint(),point:n.focalPoint||centredPoint()};
    control.setPointerCapture(event.pointerId);drag.point=pointFromPointer(control.getBoundingClientRect(),{x:event.clientX,y:event.clientY});paint(control,drag.point);preview(drag.point);
  });
  document.addEventListener('pointermove',event=>{if(!drag)return;if(!valid()){clear(true);return}
    drag.point=pointFromPointer(drag.el.getBoundingClientRect(),{x:event.clientX,y:event.clientY});paint(drag.el,drag.point);preview(drag.point);
  });
  document.addEventListener('pointerup',()=>{if(!drag)return;if(!valid()){clear(true);return}const p=drag.point;clear(false);commit(p)});
  document.addEventListener('pointercancel',()=>clear(true));
  document.addEventListener('lostpointercapture',()=>clear(true));
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&drag){event.preventDefault();clear(true);return}
    const control=event.target.closest('[data-focal-preview]');if(!control||control.getAttribute('aria-disabled')==='true'||!ready())return;
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();const p={...(node()?.focalPoint||centredPoint())},axis=['ArrowLeft','ArrowRight'].includes(event.key)?'x':'y';
    p[axis]=Math.max(0,Math.min(100,p[axis]+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1)*(event.shiftKey?10:1)));commit(p);
  });
  document.addEventListener('change',event=>{
    const k=event.target.dataset.focalAxis;if(!k||!ready())return;
    const value=Number(event.target.value);if(!Number.isFinite(value)||value<0||value>100||event.target.value.trim()===''){invalid(Error('Choose a percentage from 0 to 100.'));return}
    event.target.setCustomValidity('');commit({...node()?.focalPoint||centredPoint(),[k]:value});
  });
  document.addEventListener('input',event=>{if(event.target.dataset.focalAxis)event.target.setCustomValidity('')});
  document.addEventListener('click',event=>{if(event.target.closest('[data-focal-reset]')&&ready())commit(centredPoint())});
  window.addEventListener('blur',()=>clear(true));
  return {cancel:()=>clear(true)};
}
