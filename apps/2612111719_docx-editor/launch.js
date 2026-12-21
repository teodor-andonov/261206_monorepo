// File launches normally receive one handle per new PWA window.
 // A reused/busy/dirty client retains pending handles instead of discarding edits.
export function installFileLaunch({queue=globalThis.launchQueue,canOpen,open,notify=()=>{}}){
 const pending=[];let processing=false;
 async function next(force=false){
   if(processing||!pending.length||(!force&&!canOpen()))return false;
   processing=true;
   try{const h=pending[0];if(await open(await h.getFile(),h)){pending.shift();return true}return false}
   catch(e){notify(e.message||String(e));return false}
   finally{processing=false;if(pending.length)notify(pending.length+' associated file(s) waiting. Use Open queued file in Commands.')}
 }
 queue?.setConsumer?.(async params=>{
   const handles=Array.from(params?.files||[]).filter(h=>h?.kind==='file'&&/\.(?:docx|md|markdown|txt)$/i.test(h.name));
   pending.push(...handles);
   if(pending.length){if(canOpen())await next();else notify('Associated file waiting. Save your work, then use Open queued file.')}
 });
 return {next:()=>next(true),count:()=>pending.length,discard:()=>{pending.shift();return pending.length}};
}
export function registerOfflineShell(){
 if(!('serviceWorker' in navigator)||!location.pathname.includes('/docx-editor/'))return;
 // Only the published independent route owns a worker, not source previews.
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(error=>console.warn('DOCX Editor offline shell:',error));
}
