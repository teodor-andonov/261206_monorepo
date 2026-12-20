// Local-only file identity and lifetime coordination. No document data or paths.
const sameEntry=async(a,b)=>a===b||await a.isSameEntry(b);
function workerRequest(message,timeout=1200){
 const worker=navigator.serviceWorker?.controller;if(!worker)return Promise.resolve(null);
 return new Promise(resolve=>{
  const channel=new MessageChannel();let timer;
  const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value)};
  channel.port1.onmessage=e=>finish(e.data);
  timer=setTimeout(()=>finish(null),timeout);
  try{worker.postMessage({type:'doc-editor-window',...message},[channel.port2])}catch{finish(null)}
 });
}
export function createOpenDocuments({dbName='testlab-doc-editor-open-v1',locks=navigator.locks,notify=()=>{},windowFocus=()=>window.focus(),channelFactory=name=>new BroadcastChannel(name),worker=workerRequest}={}){
 const owner=crypto.randomUUID(),prefix=dbName+':owner:',mutex=dbName+':registry';
 let dbPromise,ready,unlock,active=null,lastDuplicate=null,clientId=null,closed=false;
 const owned=new Set(),focusReplies=new Map();
 const channel=typeof BroadcastChannel==='function'?channelFactory(dbName):null;
 if(channel)channel.onmessage=async e=>{
  const m=e.data;
  if(m?.type==='focus'&&m.owner===owner&&owned.has(m.id)){
   windowFocus();notify('This document is already open here.');
   if(m.request){
    // A file may have been opened before the service worker acquired control.
    // Resolve its current client ID from the live owner rather than a stale guess.
    const id=(await worker({action:'identify'}))?.clientId||clientId;
    channel.postMessage({type:'focus-reply',request:m.request,clientId:id,focused:document.hasFocus()});
   }
  }else if(m?.type==='focus-reply')focusReplies.get(m.request)?.(m);
 };
 function db(){return dbPromise??=new Promise((resolve,reject)=>{
  const request=indexedDB.open(dbName,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('open',{keyPath:'id'});
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Open-document registry is blocked.'));
 })}
 async function operation(mode,fn){
  const database=await db();return new Promise((resolve,reject)=>{
   const tx=database.transaction('open',mode);let req;
   tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Open-document registry transaction aborted.'));
   req=fn(tx.objectStore('open'));
  });
 }
 function init(){
  if(!locks||typeof indexedDB==='undefined')throw Error('This browser cannot coordinate open files. Use a separate copy or a supported desktop browser.');
  return ready??=new Promise((resolve,reject)=>{
   locks.request(prefix+owner,()=>{resolve();return new Promise(r=>unlock=r)}).catch(reject);
  });
 }
 const remove=id=>operation('readwrite',s=>s.delete(id));
 async function liveEntries(){
  const held=new Set((await locks.query()).held.map(l=>l.name)),rows=await operation('readonly',s=>s.getAll()),live=[];
  for(const row of rows){if(held.has(prefix+row.owner))live.push(row);else await remove(row.id)}
  return live;
 }
 async function reserve(handle){
  if(!handle)return {token:null};
  if(closed)throw Error('Document window is closed.');
  await init();
  if(active&&await sameEntry(handle,active.handle))return {token:active,alreadyHere:true};
  // Identity lookup and reservation are atomic across simultaneous launches/saves.
  // A per-runtime Web Lock makes crashed/closed entries reclaimable without timers.
  if(!clientId)clientId=(await worker({action:'identify'}))?.clientId||null;
  return locks.request(mutex,async()=>{
   for(const row of await liveEntries()){
    if(row.owner===owner)continue;
    // Do not guess based on filenames or silently ignore identity errors.
    if(await sameEntry(handle,row.handle))return {duplicate:row};
   }
   const token={id:crypto.randomUUID(),owner,handle,clientId};
   await operation('readwrite',s=>s.put(token));owned.add(token.id);return {token};
  });
 }
 async function release(token){
  if(!token||!owned.has(token.id))return;
  await locks.request(mutex,()=>remove(token.id));owned.delete(token.id);
 }
 async function adopt(token){
  const previous=active;active=token;
  if(previous&&previous!==token)await release(previous);
 }
 async function cancel(token){if(token&&token!==active)await release(token)}
 async function focus(row){
  if(!row)return false;
  lastDuplicate=row;
  let id=row.clientId,reply=null;
  if(channel&&!id){
   reply=await new Promise(resolve=>{
    const request=crypto.randomUUID(),finish=value=>{clearTimeout(timer);focusReplies.delete(request);resolve(value)};
    const timer=setTimeout(()=>finish(null),1400);focusReplies.set(request,finish);
    channel.postMessage({type:'focus',owner:row.owner,id:row.id,request});
   });
   id=reply?.clientId;
  }else channel?.postMessage({type:'focus',owner:row.owner,id:row.id});
  if(reply?.focused)return true;
  const result=id?await worker({action:'focus',clientId:id}):null;
  return result?.focused===true;
 }
 async function retryFocus(){
  if(!lastDuplicate)return null;
  await init();
  const row=await locks.request(mutex,async()=>(await liveEntries()).find(r=>r.id===lastDuplicate.id));
  if(!row){lastDuplicate=null;return null}
  return focus(row);
 }
 async function dispose(){
  if(closed)return;closed=true;
  if(ready){await ready;for(const id of [...owned])await release({id});unlock?.()}
  channel?.close();if(dbPromise)(await dbPromise).close();
 }
 return {reserve,adopt,cancel,focus,retryFocus,dispose,owner};
}
