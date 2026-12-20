(function(){
'use strict';
const systems=new Map(), instances=new Map();
const $=id=>document.getElementById(id);
let active=null, statusTimer;
function notify(message){$('appStatus').textContent=message;clearTimeout(statusTimer);statusTimer=setTimeout(()=>$('appStatus').textContent='',5000);}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Exported '+name);}
function register(def){if(!def.id||!def.title||!def.format||typeof def.mount!=='function'||systems.has(def.id))throw Error('Invalid or duplicate system');systems.set(def.id,def);}
function activate(id){
 const def=systems.get(id);if(!def)throw Error('Unknown system');
 if(active?.def.id===id)return active;
 let entry=instances.get(id);
 if(!entry){const root=document.createElement('main');root.className='system-root';root.dataset.system=id;const instance=def.mount(root,{download,notify});if(!root.querySelector('aside')||!instance.snapshot||!instance.load)throw Error('Invalid system interface: '+id);entry={root,def,instance};instances.set(id,entry);}
 const picker=$('systemPicker');
 if(active){active.instance.suspend?.();active.root.remove();}
 active=entry;$('workspace').replaceChildren(entry.root);entry.root.querySelector('aside').prepend(picker);$('systemSelect').value=id;entry.instance.resume?.();return entry;
}
function showNotes(){if(!active)return;const {def}=active;$('noteTitle').textContent=def.title+' / algorithm';const host=$('noteBody');host.replaceChildren();for(const [title,body] of def.notes||[]){const h=document.createElement('h3'),p=document.createElement('p');h.textContent=title;p.textContent=body;host.append(h,p);}$('notes').showModal();}
function save(){const data=active.instance.snapshot();download(active.def.id+'.json',JSON.stringify(data,null,2),'application/json');}
function commands(){return [['Algorithm notes',showNotes],['Save project JSON',save],['Open project JSON',()=>$('projectFile').click()],...(active?.instance.commands||[])];}
function renderCommands(){const q=$('search').value.trim().toLowerCase();$('commands').replaceChildren();for(const [name,fn] of commands().filter(([name])=>name.toLowerCase().includes(q))){const b=document.createElement('button');b.textContent=name;b.onclick=()=>{$('palette').close();try{fn();}catch(e){notify(e.message);}};$('commands').append(b);}}
function openPalette(){if($('palette').open){$('palette').close();return;}if($('notes').open)return;$('search').value='';renderCommands();$('palette').showModal();$('search').focus();}
async function openProject(){const input=$('projectFile');try{const file=input.files[0];if(!file)return;if(file.size>1000000)throw Error('Project file too large');const data=JSON.parse(await file.text());const def=[...systems.values()].find(d=>d.format===data?.format);if(!def)throw Error('Unsupported Field Lab project');const previous=active?.def.id;const target=activate(def.id);try{target.instance.load(data);}catch(e){if(previous)activate(previous);throw e;}notify('Opened '+file.name);}catch(e){notify(e.message);}finally{input.value='';}}
function start(){const select=$('systemSelect');for(const def of systems.values()){const o=document.createElement('option');o.value=def.id;o.textContent=def.title;select.append(o);}select.onchange=()=>activate(select.value);$('noteButton').onclick=showNotes;$('closeNotes').onclick=()=>$('notes').close();$('paletteButton').onclick=openPalette;$('search').oninput=renderCommands;$('search').onkeydown=e=>{if(e.key==='Enter'){$('commands').querySelector('button')?.click();}else if(e.key==='ArrowDown'){e.preventDefault();$('commands').querySelector('button')?.focus();}};$('projectFile').onchange=openProject;document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openPalette();}});if(systems.size)activate(systems.keys().next().value);}
window.FieldLab={register,start};
})();
