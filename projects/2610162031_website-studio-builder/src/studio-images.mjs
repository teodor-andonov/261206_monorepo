import {iconButton} from './studio-ui.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// One browser in the existing workspace panel, for browsing, choosing and dragging.
export function createImageBrowser(root,host) {
  let query='',progress='';
  const cards=()=>host.assets().filter(a=>(a.name+' '+(a.tags||[]).join(' ')+' '+(a.properties?.projectCode||'')).toLowerCase().includes(query.toLowerCase())).map(a=>'<button class="asset-card" draggable="true" data-act="choose-image" data-id="'+escape(a.id)+'"><img loading="lazy" draggable="false" src="'+escape(host.src(a))+'" alt="'+escape(a.alt||'')+'"><div class="asset-info"><strong>'+escape(a.name)+'</strong></div></button>').join('');
  function render() {
    root.innerHTML='<div class="image-browser"><div class="image-browser-tools"><input class="search" id="imageBrowserSearch" aria-label="Search images" placeholder="Search images" value="'+escape(query)+'">'+iconButton('upload','Upload images','data-image-upload')+'</div><div class="image-browser-progress" role="status">'+escape(progress)+'</div><div class="image-browser-grid">'+cards()+'</div></div>';
  }
  root.addEventListener('input',event=>{if(event.target.id==='imageBrowserSearch'){query=event.target.value;root.querySelector('.image-browser-grid').innerHTML=cards()}});
  root.addEventListener('click',event=>{
    const tab=event.target.closest('[data-workspace-tab]');if(tab){event.stopPropagation();host.tab(tab.dataset.workspaceTab);return}
    if(event.target.closest('[data-image-upload]')){event.stopPropagation();host.upload();return}
    const card=event.target.closest('.image-browser [data-act="choose-image"]');if(card){event.stopPropagation();host.choose(card.dataset.id)}
  });
  root.addEventListener('dragstart',event=>{const card=event.target.closest('.image-browser [draggable="true"]');if(!card)return;event.dataTransfer.setData('application/x-ta-asset',card.dataset.id);event.dataTransfer.effectAllowed='copy'});
  root.addEventListener('dragover',event=>{if(!root.querySelector('.image-browser')||![...event.dataTransfer.types].includes('Files'))return;event.preventDefault();root.classList.add('image-browser-drop')});
  root.addEventListener('dragleave',event=>{if(!root.contains(event.relatedTarget))root.classList.remove('image-browser-drop')});
  root.addEventListener('drop',event=>{if(!root.querySelector('.image-browser'))return;event.preventDefault();root.classList.remove('image-browser-drop');host.files([...event.dataTransfer.files])});
  return {render,progress(text){progress=text;const el=root.querySelector('.image-browser-progress');if(el)el.textContent=text}};
}
