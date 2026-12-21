// Browser-local drafts and file handles; no document content is sent to a server.
export function createLocalFiles({notify=()=>{},dbName='testlab-docx-editor-local-v1',id=crypto.randomUUID(),locks=navigator.locks}={}){
 const prefix=dbName+':draft:',recentLock=dbName+':recent';
 let dbPromise,tail=Promise.resolve(),pending=null,timer,reported=false,release,disposed=false;
 function db(){return dbPromise??=new Promise((resolve,reject)=>{
  const request=indexedDB.open(dbName,1);
  request.onupgradeneeded=()=>{for(const name of ['drafts','recent'])request.result.createObjectStore(name,{keyPath:'id'})};
  request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result)};
  request.onerror=()=>reject(request.error);request.onblocked=()=>reject(Error('Local storage upgrade blocked by another window.'));
 })}
 async function operate(name,mode,fn){
  const database=await db();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction(name,mode);let request;
   tx.oncomplete=()=>resolve(request?.result);
   tx.onerror=()=>reject(tx.error||request?.error||Error('Local storage transaction failed.'));
   tx.onabort=()=>reject(tx.error||Error('Local storage transaction aborted.'));
   try{request=fn(tx.objectStore(name))}catch(e){tx.abort();reject(e)}
  });
 }
 const all=name=>operate(name,'readonly',s=>s.getAll());
 const read=(name,key)=>operate(name,'readonly',s=>s.get(key));
 const put=(name,value)=>operate(name,'readwrite',s=>s.put(value));
 const remove=(name,key)=>operate(name,'readwrite',s=>s.delete(key));
 function enqueue(fn){const result=tail.then(fn);tail=result.catch(e=>{if(!reported){reported=true;notify('Local recovery or recent files unavailable: '+(e.message||e)+'. Save your work manually.')}});return result}
 // A separate ID per runtime prevents collisions, even on duplicated tabs.
 // An exclusive lifetime lock protects a live draft from other windows.
 const ready=locks?new Promise(resolve=>{
  locks.request(prefix+id,()=>{resolve();return new Promise(r=>release=r)}).catch(e=>{notify('Draft lock unavailable: '+e.message);resolve()});
 }):Promise.resolve();
 function schedule(snapshot){if(disposed)return;pending={...snapshot,id,updatedAt:Date.now()};clearTimeout(timer);timer=setTimeout(()=>flush().catch(()=>{}),180)}
 function flush(){
  clearTimeout(timer);const record=pending;pending=null;
  if(!record)return tail;
  return enqueue(async()=>{
   await ready;
   try{await put('drafts',record)}
   catch(e){if(!record.sourceHandle||e.name!=='DataCloneError')throw e;await put('drafts',{...record,sourceHandle:null})}
  });
 }
 function clearCurrent(){clearTimeout(timer);pending=null;return enqueue(()=>remove('drafts',id))}
 async function drafts(){
  await ready;await tail;
  const held=new Set((locks?await locks.query():{held:[]}).held.map(l=>l.name));
  return (await all('drafts')).filter(r=>r.id!==id&&!held.has(prefix+r.id)).sort((a,b)=>b.updatedAt-a.updatedAt);
 }
 async function useDraft(key,fn,{discard=false}={}){
  if(key===id)throw Error('This draft is currently open.');
  const action=async()=>{const record=await read('drafts',key);if(!record)throw Error('Draft no longer exists.');if(await fn(record)&&(locks||discard))await remove('drafts',key)};
  if(locks)return locks.request(prefix+key,{ifAvailable:true},lock=>{if(!lock)throw Error('Draft is open in another window.');return action()});
  // Without cross-window locking, only restore copies; explicit discard still
  // requires the caller to confirm. Unique IDs keep subsequent writes separate.
  return action();
 }
 async function remember(handle,format){
  if(!handle?.getFile)return;
  const action=async()=>{
   const records=await all('recent');let match;
   for(const r of records){try{if(await handle.isSameEntry(r.handle)){match=r;break}}catch{}}
   await put('recent',{id:match?.id||crypto.randomUUID(),name:handle.name,format,handle,updatedAt:Date.now()});
   const ordered=(await all('recent')).sort((a,b)=>b.updatedAt-a.updatedAt);
   for(const r of ordered.slice(20))await remove('recent',r.id);
  };
  return enqueue(()=>locks?locks.request(recentLock,action):action());
 }
 async function recent(){await tail;return (await all('recent')).sort((a,b)=>b.updatedAt-a.updatedAt)}
 function removeRecent(key){return enqueue(()=>locks?locks.request(recentLock,()=>remove('recent',key)):remove('recent',key))}
 function clearRecent(){const action=()=>operate('recent','readwrite',s=>s.clear());return enqueue(()=>locks?locks.request(recentLock,action):action())}
 async function dispose(){await flush();disposed=true;await ready;release?.();(await db()).close()}
 return {id,schedule,flush,clearCurrent,drafts,useDraft,remember,recent,removeRecent,clearRecent,dispose};
}
export async function reopenRecent(record){
 const handle=record.handle;if(!handle?.getFile)throw Error('File handle no longer available. Open the file again.');
 if(handle.queryPermission&&await handle.queryPermission({mode:'read'})!=='granted'){
  if(!handle.requestPermission||await handle.requestPermission({mode:'read'})!=='granted')throw Error('File access not granted. Open the file again using the picker.');
 }
 return {handle,file:await handle.getFile()};
}
export async function assertRecoveryDestination(target,source){
 if(!source)return;
 if(source.handle&&(target===source.handle||await target.isSameEntry(source.handle))||!source.handle&&source.name&&target.name.toLowerCase()===source.name.toLowerCase())throw Error('Recovered work must be saved as a separate file.');
}
