// Retain local editing context when existing views need to be refreshed.
export function createContinuity(key,selectors){
  let previousKey=null;
  return render=>{
    const nextKey=key(),same=nextKey===previousKey,active=document.activeElement;
    const panes=same?selectors.flatMap(selector=>Array.from(document.querySelectorAll(selector),(el,index)=>({selector,index,top:el.scrollTop,left:el.scrollLeft,
      details:Array.from(el.querySelectorAll('details'),d=>({name:d.querySelector('summary')?.textContent,open:d.open}))}))):[];
    let focus=null;
    if(same&&active&&selectors.some(s=>active.closest(s))){
      const attributes=Array.from(active.attributes).filter(a=>a.name==='id'||a.name==='name'||a.name.startsWith('data-'));
      if(attributes.length)focus={selector:active.tagName.toLowerCase()+attributes.map(a=>'['+a.name+'="'+CSS.escape(a.value)+'"]').join(''),start:active.selectionStart,end:active.selectionEnd,direction:active.selectionDirection};
    }
    render();previousKey=nextKey;
    for(const pane of panes){const el=document.querySelectorAll(pane.selector)[pane.index];if(!el)continue;
      for(const d of el.querySelectorAll('details')){const state=pane.details.find(s=>s.name===d.querySelector('summary')?.textContent);if(state)d.open=state.open}
      el.scrollTop=pane.top;el.scrollLeft=pane.left;
    }
    if(focus){const el=document.querySelector(focus.selector);if(el&&!el.disabled){el.focus({preventScroll:true});if(typeof focus.start==='number'&&el.setSelectionRange)try{el.setSelectionRange(focus.start,focus.end,focus.direction)}catch{}}}
  };
}
