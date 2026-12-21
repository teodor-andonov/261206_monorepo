export function shortcutFromEvent(e,mac=/Mac|iPhone|iPad/.test(globalThis.navigator?.platform||'')){
  if(e.isComposing||['Control','Meta','Alt','Shift','AltGraph','Dead','Unidentified'].includes(e.key))return null;
  const mod=mac?e.metaKey:e.ctrlKey;
  if(!mod&&!e.altKey&&!/^F(?:[1-9]|1[0-2])$/.test(e.key))return null;
  if(mac&&e.ctrlKey||!mac&&e.metaKey||e.getModifierState?.('AltGraph'))return null;
  let key=e.key.length===1?e.key.toLowerCase():e.key;
  if(e.shiftKey&&e.code?.startsWith('Digit'))key=e.code.slice(5);
  if(key===' ')key='Space';
  if(!/^[a-z0-9]$|^Arrow(?:Up|Down|Left|Right)$|^F(?:[1-9]|1[0-2])$|^Space$/.test(key))return null;
  return (mod?'Mod-':'')+(e.altKey?'Alt-':'')+(e.shiftKey?'Shift-':'')+key;
}
export function formatShortcut(key,mac=/Mac|iPhone|iPad/.test(globalThis.navigator?.platform||'')){
  if(!key)return '—';
  return key.replace(/Mod-/g,mac?'⌘+':'Ctrl+').replace(/Alt-/g,mac?'⌥+':'Alt+').replace(/Shift-/g,mac?'⇧+':'Shift+').replace(/Arrow/g,'').replace(/[a-z]$/,c=>c.toUpperCase());
}
const reserved=new Set(['Mod-l','Mod-t','Mod-w','Mod-n','Mod-r','Mod-Shift-t','Mod-Shift-w','Mod-Shift-n','Mod-Shift-r','Mod-Tab','Mod-c','Mod-x','Mod-v','Mod-a','F5','F11','F12','Alt-F4','Alt-ArrowLeft','Alt-ArrowRight']);
const valid=/^(?:Mod-)?(?:Alt-)?(?:Shift-)?(?:[a-z0-9]|Arrow(?:Up|Down|Left|Right)|F(?:[1-9]|1[0-2])|Space)$/;
export function createCommands(initial={}){
  const map=new Map(),overrides={...initial};
  function key(id){const c=map.get(id);return c?Object.hasOwn(overrides,id)?overrides[id]:c.key||null:null}
  function owner(shortcut,except){return [...map.keys()].find(id=>id!==except&&key(id)===shortcut)}
  function assign(id,value){
    if(!map.has(id))throw Error('Unknown command');
    if(value!==null&&(!valid.test(value)||reserved.has(value)||(!/^(Mod-|Alt-|F)/.test(value))))throw Error('Reserved or unsupported shortcut. Use Ctrl/Cmd, Alt or an available function key.');
    const conflict=value&&owner(value,id);if(conflict)throw Error('Already assigned to '+map.get(conflict).label+'.');
    overrides[id]=value;
  }
  return {
    add(command){if(map.has(command.id))throw Error('Duplicate command '+command.id);map.set(command.id,command)},
    list(group){return [...map.values()].filter(c=>!group||c.group===group).map(c=>({...c,key:key(c.id)}))},
    run(id){return map.get(id)?.run()},
    key,assign,owner,
    validate(){for(const [id,v] of Object.entries(overrides)){delete overrides[id];if(map.has(id))try{assign(id,v)}catch{}}},
    reset(id){if(id){const c=map.get(id),conflict=c?.key&&owner(c.key,id);if(conflict)throw Error('Default shortcut is assigned to '+map.get(conflict).label+'.');delete overrides[id]}else for(const id of Object.keys(overrides))delete overrides[id]},
    overrides(){return {...overrides}},
    match(event){const k=shortcutFromEvent(event);return k?owner(k):undefined},
    keys(){return Object.fromEntries([...map.values()].filter(c=>key(c.id)).map(c=>[key(c.id),()=>{c.run();return true}]))}
  };
}
