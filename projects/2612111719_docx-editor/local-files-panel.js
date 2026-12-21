import {reopenRecent} from './local-files.js';
export function installLocalFilesPanel({store,recover,openFile,pickOpen,notify}){
 const dialog=document.createElement('dialog');dialog.id='localFiles';dialog.setAttribute('aria-labelledby','localFilesTitle');
 const heading=document.createElement('h2');heading.id='localFilesTitle';
 const body=document.createElement('div');body.className='local-files-list';
 const actions=document.createElement('div');actions.className='detail-actions';
 const error=document.createElement('p');error.className='quiet';error.setAttribute('role','alert');
 dialog.append(heading,body,error,actions);document.body.append(dialog);
 let mode='drafts',generation=0;
 const button=(label,action)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{if(b.disabled)return;b.disabled=true;error.textContent='';try{await action()}catch(e){error.textContent=e.message||String(e)}finally{b.disabled=false}};return b};
 async function render(){
  const token=++generation;heading.textContent=mode==='drafts'?'Recover unsaved work':'Recent files';body.textContent='Loading…';error.textContent='';actions.replaceChildren(button('Close',()=>dialog.close()));
  try{
   const drafts=mode==='drafts',rows=await (drafts?store.drafts():store.recent());
   if(token!==generation)return;
   body.replaceChildren();
   if(drafts){const p=document.createElement('p');p.className='quiet';p.textContent='Recovered documents open as unsaved copies. The original file is not overwritten.';body.append(p)}
   if(!rows.length){const p=document.createElement('p');p.className='quiet';p.textContent=drafts?'No recoverable drafts.':'No recent files.';body.append(p)}
   for(const row of rows){
    const line=document.createElement('div');line.className='local-file-row';
    const info=document.createElement('div'),name=document.createElement('strong'),date=document.createElement('small');
    name.textContent=row.name||'Untitled';date.textContent=(row.format||'docx').toUpperCase()+' · '+new Date(row.updatedAt).toLocaleString();info.append(name,date);
    const primary=button(drafts?'Recover':'Open',async()=>{
     if(drafts){if(await recover(row.id))dialog.close()}
     else{let entry;try{entry=await reopenRecent(row)}catch(e){error.textContent=e.message;return}
      if(await openFile(entry.file,entry.handle))dialog.close()}
    });primary.dataset[drafts?'recoverId':'recentId']=row.id;
    const secondary=button(drafts?'Discard':'Remove',async()=>{
     if(drafts){if(!confirm('Discard this unsaved recovery copy?'))return;await store.useDraft(row.id,()=>true,{discard:true})}
     else await store.removeRecent(row.id);
     await render();
    });secondary.dataset[drafts?'discardId':'removeRecentId']=row.id;
    line.append(info,primary,secondary);body.append(line);
   }
   if(!drafts){actions.prepend(button('Browse files',async()=>{dialog.close();await pickOpen()}));if(rows.length)actions.prepend(button('Clear history',async()=>{await store.clearRecent();await render()}))}
  }catch(e){if(token===generation){body.replaceChildren();error.textContent=e.message||String(e);notify('Local file history unavailable.')}}
 }
 function show(next){mode=next;if(!dialog.open)dialog.showModal();render()}
 return {show,active:()=>dialog.open,close:()=>{if(dialog.open)dialog.close()}};
}
