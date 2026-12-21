import {chooseGitHubFile,restoreGitHubFile,forgetGitHubLogin} from '../../shared/storage/github.mjs';
import {sample} from './sample.js';
import {parse,serialize,link,isLink,display,keys,values,selectEntries,groupEntries,removeEntry,references,field,PROPERTY_TYPES,emptyDocument,typeOf,typeLabel,inferType,validKey,stamp,newEntry,applyTypeSchema,changeEntryType,visibleProperties,entryPropertySlots} from './model.js';

const $ = id=>document.getElementById(id);
const txt=(s)=>s==='now'?'In progress':(s?.[0]?.toUpperCase()??'')+(s?.slice(1)??'');
function el(tag,{className,text,attrs={}}={},...children){
  const n=document.createElement(tag);
  if(className)n.className=className;
  if(text!==undefined)n.textContent=text;
  for(const [a,v] of Object.entries(attrs))n.setAttribute(a,v);
  n.append(...children.filter(Boolean));
  return n;
}
function button(text,act,attrs={}){
  const b=el('button',{text,attrs:{type:'button',...attrs}});
  b.addEventListener('click',act);
  return b;
}
function select(label,items,value,change){
  const node=el('select',{attrs:{'aria-label':label,title:label}});
  for(const [id,label] of items)node.append(el('option',{text:label,attrs:{value:id}}));
  node.value=value??'';
  node.addEventListener('change',()=>change(node.value));
  return node;
}
function wrap(label,input){
  return el('label',{className:'field'},el('span',{text:label}),input);
}
let doc=emptyDocument(), byId=new Map(), current='all', activeId=null, dirty=false, fileHandle=null, fallbackFile=null, fileName='Untitled', isSample=false, working=false;
let remote=null;
const lastDocumentKey='flat-backlog-last-github-document';
function rememberDocument(){
  try {
    if(remote)localStorage.setItem(lastDocumentKey,JSON.stringify({repository:remote.provider.repository,branch:remote.provider.branch,path:remote.path}));
    else localStorage.removeItem(lastDocumentKey);
  }catch{}
}
async function restoreDocument(){
  let location;
  try{location=JSON.parse(localStorage.getItem(lastDocumentKey)||'null')}catch{return}
  if(!location)return;
  working=true;updateHeader();
  $('fileState').textContent='Opening saved GitHub document…';
  try{
    const f=await restoreGitHubFile(location);
    if(f)load(parse(f.text),f.path.split('/').pop(),null,null,f);
    else tell('Open → GitHub to reconnect to the saved document.');
  }catch(e){tell('Could not reopen GitHub document: '+e.message)}
  finally{working=false;updateHeader()}
}
const drafts=new Map();
const typeText=id=>{const t=typeOf(doc,id);return t?[t.emoji,t.label].filter(Boolean).join(' '):id};
const allKeys=()=>keys(doc.entries,doc.types);
const fieldLabel=k=>({createdAt:'Created',updatedAt:'Edited',kind:'Type',title:'Name',notes:'Notes'})[k]||txt(k);
const fieldTextValue=(e,k)=>k==='kind'?typeText(e.kind):['createdAt','updatedAt'].includes(k)?(e[k]?new Date(e[k]).toLocaleString():''):display(field(e,k),byId);
const blank=v=>v==null||v===''||(Array.isArray(v)&&!v.length)||(isLink(v)&&!v.ref);
const fileSuggestion=()=>isSample||(!remote&&!fileHandle&&!fallbackFile&&!fileName.endsWith('.json'))?'document.json':fileName;
const baseView=()=>doc.views.find(v=>v.id===current)??doc.views[0];
function view(){if(!drafts.has(current))drafts.set(current,structuredClone(baseView()));return drafts.get(current)}
function updateHeader(){
  $('fileName').textContent=fileName;
  $('fileState').textContent=(remote?'GitHub':fileHandle||fallbackFile?'Local':isSample?'Demo':'New document')+(dirty?' · Unsaved':'');
  $('fileName').title=remote?remote.provider.repository+'/'+remote.path:fileName;
  $('save').textContent='Save';
  $('open').disabled=working;
  $('saveAs').disabled=working;
  $('add').disabled=working;
  $('commands').disabled=working;
  $('types').disabled=working;
  $('save').disabled=working;
}
function tell(text){
  $('message').textContent=text;
  clearTimeout(tell.timer);
  tell.timer=setTimeout(()=>{$('message').textContent=''},6500);
}
function changed(){dirty=true; updateHeader()}
const refreshIndex=()=>{byId=new Map(doc.entries.map(x=>[x.id,x]))};
function drawViews(){
  $('views').replaceChildren(...doc.views.map(v=>button(v.label,()=>{
    current=v.id;drawViews();drawFilters();drawRows();
  },{'aria-pressed':v.id===current})));
  $('viewTitle').textContent=baseView().label;
}
function drawFilters(){
  const d=view(), f=d.filter??(d.filter={}), props=allKeys();
  const q=el('input',{attrs:{type:'search',placeholder:'Find an entry…','aria-label':'Find an entry'}});
  q.value=d.search??'';
  q.oninput=()=>{d.search=q.value;drawRows()};
  const filters=[q];
  const setFilter=(key,x)=>{if(x)f[key]=[x];else delete f[key];persistView();drawRows()};
  filters.push(select('Filter by type',[['','All types'],...doc.types.map(t=>[t.id,typeText(t.id)])],f.kind?.[0],x=>setFilter('kind',x)));
  const extra=d.filterField??Object.keys(f).find(k=>!['kind',...(current==='focus'?['status']:[])].includes(k))??'';
  filters.push(select('Filter property',[['','Filter property…'],...props.filter(k=>k!=='kind'&&k!=='title').map(k=>[k,fieldLabel(k)])],extra,x=>{
    if(extra)delete f[extra];d.filterField=x;persistView();drawFilters();drawRows();
  }));
  if(extra){
    filters.push(select('Filter value',[['','All '+txt(extra)],...values(doc.entries,extra).map(x=>[x,byId.get(x)?.title??txt(x)])],f[extra]?.[0],x=>setFilter(extra,x)));
  }
  filters.push(select('Group by',[['','No grouping'],...props.filter(k=>k!=='title').map(k=>[k,'Group: '+fieldLabel(k)])],d.group,x=>{d.group=x;persistView();drawRows()}));
  filters.push(select('Sort by',props.map(x=>[x,'Sort: '+fieldLabel(x)]),d.sort||'title',x=>{d.sort=x;persistView();drawRows()}));
  filters.push(button(d.direction==='desc'?'↓':'↑',()=>{d.direction=d.direction==='desc'?'asc':'desc';persistView();drawFilters();drawRows()},{'aria-label':'Toggle sort direction',title:'Toggle sort direction'}));
  filters.push(select('Layout',[['list','List'],['cards','Cards'],['board','Board'],['table','Table']],d.layout,x=>{d.layout=x;if(x==='board'&&!d.group)d.group='kind';persistView();drawFilters();drawRows()}));
  filters.push(button(d.layout==='table'?'Columns':'Properties',editColumns,{'aria-label':'Choose visible properties'}));
  $('filters').replaceChildren(...filters);
}
function editColumns(){
  const d=view(), modal=$('settingsDialog');
  if(modal.open)return;
  const opts=[...allKeys().filter(k=>k!=='title'),'notes'], checked=new Set(visibleProperties(doc,d));
  const list=el('div',{className:'column-options'});
  for(const k of opts){
    const c=el('input',{attrs:{type:'checkbox'}});c.checked=checked.has(k);
    c.onchange=()=>c.checked?checked.add(k):checked.delete(k);
    list.append(el('label',{className:'check-row'},c,el('span',{text:fieldLabel(k)})));
  }
  modal.replaceChildren(el('div',{className:'storage-head'},el('strong',{text:'Visible properties'}),button('Close',()=>modal.close())),el('p',{className:'storage-status',text:'Choose which properties appear in this view. The name and type icon are always visible.'}),list,
    button('Apply',()=>{d.columns=opts.filter(k=>checked.has(k));persistView();modal.close();drawRows()} ,{class:'primary'}));
  modal.showModal();
}
function rowEntry(e,v,columns){
  const compact=v.layout==='list';
  const b=button('',()=>show(e.id),{class:compact?'entry entry-line':'entry entry-card','aria-label':e.title,'aria-pressed':e.id===activeId});
  const emoji=typeOf(doc,e.kind)?.emoji||'';
  b.append(el('span',{className:'entry-title',text:[emoji,e.title].filter(Boolean).join(' '),attrs:{title:e.title}}));
  const slots=entryPropertySlots(e,columns,v.layout);
  if(slots.length){
    b.append(el('span',{className:'entry-meta'},...slots.map(({key,empty})=>{
      const value=empty?'':fieldTextValue(e,key);
      return el('span',{className:'entry-property'+(empty?' entry-property-empty':''),attrs:{title:fieldLabel(key)+': '+(empty?'Empty':value)}},
        compact?null:el('span',{className:'entry-property-label',text:fieldLabel(key)}),
        el('span',{className:'entry-property-value',text:empty?'—':value}));
    })));
  }
  return b;
}
function tableRows(rows,v){
  const cols=['title',...visibleProperties(doc,v)];
  const head=el('thead',{},el('tr',{},...cols.map(k=>el('th',{},button(fieldLabel(k)+(v.sort===k?(v.direction==='desc'?' ↓':' ↑'):''),()=>{
    v.direction=v.sort===k&&v.direction!=='desc'?'desc':'asc';v.sort=k;persistView();drawFilters();drawRows();
  })))));
  const body=el('tbody');
  for(const e of rows){
    const tr=el('tr',{attrs:{'data-selected':String(e.id===activeId)}});
    for(const k of cols){
      const val=k==='title'?[typeOf(doc,e.kind)?.emoji,e.title].filter(Boolean).join(' '):fieldTextValue(e,k);
      tr.append(el('td',{},k==='title'?button(val,()=>show(e.id),{'aria-label':'Open '+e.title}):el('span',{text:val})));
    }
    tr.onclick=event=>{if(!event.target.closest('button'))show(e.id)};
    body.append(tr);
  }
  return el('div',{className:'table-wrap'},el('table',{className:'data-table'},head,body));
}
function drawRows(){
  const v=view(), rows=selectEntries(doc,v,byId);
  const oldList=$('entries').querySelector('.list-scroll');
  const scrollLeft=oldList?.scrollLeft??0;
  $('viewHint').textContent=rows.length+' '+(rows.length===1?'entry':'entries');
  const seed=v.layout==='board'&&v.group==='status'?(v.filter?.status??[]):[];
  if(!rows.length&&!seed.length){
    $('entries').replaceChildren(el('p',{className:'empty',text:doc.entries.length?'No entries match this view.':'No entries yet.'}));return;
  }
  const layout=el('div',{className:v.layout==='board'&&v.group?'lanes':v.layout==='list'?'groups list-scroll':'groups'});
  const columns=visibleProperties(doc,v);
  for(const g of groupEntries(rows,v.group,byId,seed)){
    const section=el('section',{className:'group'});
    if(v.group)section.append(el('h3',{},el('span',{text:v.group==='kind'&&g.key?typeText(g.key):g.label}),el('small',{text:String(g.rows.length)})));
    if(!g.rows.length)section.append(el('p',{className:'lane-empty',text:'Nothing here'}));
    else if(v.layout==='table')section.append(tableRows(g.rows,v));
    else {
      const items=el('div',{className:v.layout==='cards'?'card-grid':v.layout==='list'?'entry-list':'board-stack'});
      for(const e of g.rows)items.append(rowEntry(e,v,columns));
      section.append(items);
    }
    layout.append(section);
  }
  $('entries').replaceChildren(layout);
  if(v.layout==='list')layout.scrollLeft=scrollLeft;
}
function show(id){
  activeId=id;
  drawRows(); drawInspector();
}
function updateEntry(e=byId.get(activeId)){if(e){stamp(e);const label=$('editedTimestamp');if(label)label.textContent='Edited · '+new Date(e.updatedAt).toLocaleString()}changed();refreshIndex();drawRows()}
function fieldText(label,value,change,multi=false){
  const input=el(multi?'textarea':'input',{attrs:multi?{rows:'4'}:{type:'text'}});
  input.value=value??'';
  input.addEventListener('change',()=>change(input.value,input));
  return wrap(label,input);
}
function propertyEditor(e,p){
  const key=p.key,val=e.properties[key];
  let type=p.type==='Any'?inferType(val,e.propertyTypes?.[key]):p.type;
  if(type==='Any')type='Text';
  const set=v=>{if(v===undefined)delete e.properties[key];else Object.defineProperty(e.properties,key,{value:v,writable:true,enumerable:true,configurable:true});updateEntry(e);drawFilters()};
  let control;
  if(type==='Link'||type==='Links'){
    const ids=references(val), nodes=doc.entries.filter(x=>x.id!==e.id);
    if(type==='Link')control=select(key,[['','No relation'],...nodes.map(x=>[x.id,[typeOf(doc,x.kind)?.emoji,x.title].filter(Boolean).join(' ')]),...ids.filter(id=>id&&!nodes.some(x=>x.id===id)).map(id=>[id,'Missing: '+id])],ids[0],x=>set(x?link(x):undefined));
    else{
      const out=el('div',{className:'link-editor'});
      for(const id of ids)out.append(button((byId.get(id)?.title??id)+' ×',()=>{set(ids.filter(x=>x!==id).map(link));drawInspector()},{'aria-label':'Remove link to '+(byId.get(id)?.title??id)}));
      out.append(select('Add link to '+key,[['','Add link…'],...nodes.filter(x=>!ids.includes(x.id)).map(x=>[x.id,x.title])],'',x=>{if(x){set([...ids,x].map(link));drawInspector()}}));
      control=out;
    }
  }else if(type==='Checkbox'){
    control=el('input',{attrs:{type:'checkbox','aria-label':key}});control.checked=val===true;control.onchange=()=>set(control.checked);
  }else if(type==='Select'){
    control=select(key,[['','None'],...(p.options??[]).map(x=>[x,x])],val,x=>set(x||undefined));
  }else{
    const input=el(type==='Array'?'textarea':'input',{attrs:type==='Array'?{rows:2,'aria-label':key}:{type:type==='Number'?'number':type==='Date'?'date':'text','aria-label':key,step:'any'}});
    input.value=type==='Array'?JSON.stringify(val??[]):val??'';
    input.onchange=()=>{
      try{
        if(!input.value&&type==='Number'){set(undefined);return}
        const v=type==='Number'?Number(input.value):type==='Array'?JSON.parse(input.value):input.value;
        if(type==='Number'&&!Number.isFinite(v))throw Error('Enter a number.');
        if(type==='Array'){
          if(!Array.isArray(v))throw Error('Enter a JSON array.');
          parse(serialize({version:1,entries:[{id:'check',title:'check',kind:'note',properties:{value:v}}]}));
        }
        set(v);
      }catch(err){tell(err.message);input.value=type==='Array'?JSON.stringify(val??[]):val??''}
    };
    control=input;
  }
  return wrap(key,control);
}
function editTypes(initial=doc.types[0]?.id){
  const modal=$('settingsDialog');
  if(modal.open)return;
  let selected=initial, draft=null;
  function pick(id){selected=id;const t=typeOf(doc,id);draft=t?{...structuredClone(t),properties:t.properties.map(p=>({...structuredClone(p),from:p.key}))}:null;render()}
  function render(){
    const header=el('div',{className:'storage-head'},el('strong',{text:'Entry types'}),button('Close',()=>modal.close()));
    const menu=select('Entry type',doc.types.map(t=>[t.id,typeText(t.id)]),selected,x=>{
      if(draft&&JSON.stringify(draft)!==JSON.stringify({...structuredClone(typeOf(doc,selected)),properties:typeOf(doc,selected).properties.map(p=>({...structuredClone(p),from:p.key}))})&&!confirm('Switch type? Unapplied schema edits will be discarded.')){menu.value=selected;return}
      pick(x)
    });
    const addType=button('+ Type',()=>{
      const label=prompt('Type name');if(!label?.trim())return;
      const id=crypto.randomUUID();doc.types.push({id,label:label.trim(),emoji:'',properties:[]});changed();draw();pick(id);
    });
    const tabs=el('div',{className:'schema-toolbar'},menu,addType);
    if(!draft){modal.replaceChildren(header,tabs);return}
    const name=el('input',{attrs:{'aria-label':'Type name'}});name.value=draft.label;name.oninput=()=>draft.label=name.value;
    const emoji=el('input',{attrs:{'aria-label':'Type emoji',placeholder:'Emoji or symbol'}});emoji.value=draft.emoji;emoji.oninput=()=>draft.emoji=emoji.value;
    const list=el('div',{className:'schema-fields'});
    for(const p of draft.properties){
      const n=el('input',{attrs:{placeholder:'Property name','aria-label':'Property name'}});n.value=p.key;n.oninput=()=>p.key=n.value;
      const choice=select('Property type',PROPERTY_TYPES.map(t=>[t,t]),p.type,x=>{p.type=x;if(x==='Select')p.options??=[];render()});
      const controls=el('div',{className:'schema-property'},n,choice,button('×',()=>{draft.properties=draft.properties.filter(x=>x!==p);render()},{'aria-label':'Remove property'}));
      if(p.type==='Select'){
        const options=el('input',{attrs:{placeholder:'Options, comma separated','aria-label':'Select options'}});options.value=(p.options??[]).join(', ');options.oninput=()=>p.options=options.value.split(',').map(x=>x.trim()).filter(Boolean);
        controls.append(options);
      }
      list.append(controls);
    }
    const error=el('p',{className:'storage-status',attrs:{role:'status'}});
    const apply=button('Apply schema',()=>{
      try{
        try{applyTypeSchema(doc,selected,draft)}catch(e){
          if(!e.message.includes('requires confirmation')||!confirm('Remove populated properties from every entry of this type?'))throw e;
          applyTypeSchema(doc,selected,draft,{allowRemove:true});
        }
        drafts.clear();changed();draw();modal.close();tell('Type schema updated. Save the document to keep it.');
      }catch(e){error.textContent=e.message}
    },{class:'primary'});
    const del=button('Delete type',()=>{
      if(doc.types.length<=1){error.textContent='Keep at least one type.';return}
      if(doc.entries.some(e=>e.kind===selected)){error.textContent='Move or delete entries of this type first.';return}
      if(!confirm('Delete this unused type?'))return;
      doc.types=doc.types.filter(t=>t.id!==selected);changed();draw();pick(doc.types[0].id);
    });
    modal.replaceChildren(header,tabs,el('div',{className:'schema-identity'},wrap('Name',name),wrap('Emoji',emoji)),el('h3',{text:'Properties shared by every entry of this type'}),list,
      button('+ Property',()=>{draft.properties.push({key:'',type:'Text',from:null});render()}),error,el('div',{className:'schema-toolbar'},apply,del));
  }
  pick(selected);modal.showModal();
}
function drawInspector(){
  const panel=$('inspector'), e=byId.get(activeId);
  panel.hidden=!e;
  if(!e){panel.replaceChildren();return}
  const title=fieldText('Name',e.title,(v,input)=>{if(v.trim()){e.title=v.trim();updateEntry(e)}else input.value=e.title});
  const kind=wrap('Type',select('Type',doc.types.map(t=>[t.id,typeText(t.id)]),e.kind,x=>{
    try{try{changeEntryType(doc,e,x)}catch(err){if(!err.message.includes('remove populated')||!confirm('Changing type removes properties not supported by the new type. Continue?'))throw err;changeEntryType(doc,e,x,{allowRemove:true})}
      updateEntry(e);drawFilters();drawInspector();
    }catch(err){tell(err.message);drawInspector()}
  }));
  const links=Object.entries(e.properties).flatMap(([k,v])=>references(v).filter(id=>byId.has(id)).map(id=>[k,id]));
  const back=doc.entries.filter(x=>x.id!==e.id&&Object.values(x.properties).some(v=>references(v).includes(e.id)));
  const linkSection=el('div',{className:'relations'});
  for(const [k,id] of links)linkSection.append(button('↗ '+byId.get(id).title,()=>show(id),{title:'Open '+k}));
  for(const related of back)linkSection.append(button('← '+related.title,()=>show(related.id),{title:'Linked from '+related.title}));
  const t=typeOf(doc,e.kind);
  const dateText=value=>value?new Date(value).toLocaleString():'Unknown';
  panel.replaceChildren(el('div',{className:'bar'},el('h2',{text:typeText(e.kind)}),button('×',()=>show(null),{'aria-label':'Close editor'})),
    title,kind,fieldText('Notes',e.notes,v=>{e.notes=v;updateEntry(e)},true),
    el('div',{className:'bar'},el('h3',{text:'Properties'}),button('Edit type',()=>editTypes(e.kind))),
    ...((t?.properties??[]).map(p=>propertyEditor(e,p))),
    ...(links.length||back.length?[el('h3',{text:'Linked entries'}),linkSection]:[]),
    el('div',{className:'timestamp-list'},el('span',{text:'Created · '+dateText(e.createdAt)}),el('span',{text:'Edited · '+dateText(e.updatedAt),attrs:{id:'editedTimestamp'}})),
    el('div',{className:'editor-foot'},button('Delete entry',()=>{
      if(!confirm('Delete '+e.title+' and unlink it from other entries?'))return;
      removeEntry(doc,e.id);activeId=null;changed();draw();
    })));
}
function add(){
  const modal=$('settingsDialog');
  if(modal.open||working)return;
  const preferred=view().filter?.kind?.[0]??(view().filter?.status?.length?'task':'note');
  const kind=select('Type',doc.types.map(t=>[t.id,typeText(t.id)]),typeOf(doc,preferred)?preferred:doc.types[0]?.id,()=>{});
  const name=el('input',{attrs:{placeholder:'Name','aria-label':'Name'}});name.value='';
  const form=el('form',{className:'schema-form'},wrap('Type',kind),wrap('Name',name),el('button',{text:'Create',attrs:{type:'submit',class:'primary'}}));
  form.onsubmit=event=>{
    event.preventDefault();
    const row=newEntry(kind.value,crypto.randomUUID(),name.value.trim()||'Untitled');
    const status=typeOf(doc,row.kind)?.properties.find(p=>p.key==='status'&&p.type==='Select');
    if(status&&view().filter?.status?.length){const value=view().filter.status.find(x=>status.options.includes(x));if(value)row.properties.status=value}
    doc.entries.unshift(row);activeId=row.id;changed();modal.close();draw();
  };
  modal.replaceChildren(el('div',{className:'storage-head'},el('strong',{text:'New entry'}),button('Close',()=>modal.close())),form);
  modal.showModal();name.focus();
}
function draw(){refreshIndex();updateHeader();drawViews();drawFilters();drawRows();drawInspector()}
function load(data,name,handle=null,legacy=null,github=null){
  remote=github;rememberDocument();doc=data;fileName=name;fileHandle=handle;fallbackFile=legacy;dirty=false;isSample=false;activeId=null;drafts.clear();current=doc.views.some(v=>v.id==='all')?'all':doc.views[0].id;draw();
}
function discard(){return !dirty||confirm('Discard unsaved changes?')}
function fail(e){if(e.name!=='AbortError')tell(e.message||'Could not open or save the file.')}
async function openLocal(){
  if(working)return;
  working=true;updateHeader();
  try{
    if(!window.showOpenFilePicker){$('importer').click();return}
    const [h]=await window.showOpenFilePicker({types:[{description:'Backlog JSON',accept:{'application/json':['.json']}}]});
    const f=await h.getFile();load(parse(await f.text()),f.name,h);
  }catch(e){if(e.name==='SecurityError')$('importer').click();else fail(e)}finally{working=false;updateHeader()}
}
function chooseSource(mode) {
  return new Promise(resolve=>{
    const d=$('sourcePicker');
    $('sourceTitle').textContent=mode==='save'?'Save as':'Open document';
    let choice=null;
    const finish=value=>{choice=value;d.close()};
    $('sourceLocal').onclick=()=>finish('local');
    $('sourceGitHub').onclick=()=>finish('github');
    $('sourceCancel').onclick=()=>finish(null);
    d.addEventListener('close',()=>resolve(choice),{once:true});
    d.showModal();
  });
}
function emptyBacklog(){return emptyDocument()}
async function open(){
  if(working||$('sourcePicker').open||!discard())return;
  const source=await chooseSource('open');
  if(source==='local')return openLocal();
  if(source!=='github')return;
  working=true;updateHeader();
  try{
    const f=await chooseGitHubFile({newText:serialize(emptyBacklog()),validate:parse});
    if(f) {load(parse(f.text),f.path.split('/').pop(),null,null,f);tell('Opened '+f.path)}
  }catch(e){fail(e)}finally{working=false;updateHeader()}
}
$('importer').addEventListener('change',async()=>{
  const f=$('importer').files[0];if(!f)return;
  try{load(parse(await f.text()),f.name,null,f)}catch(e){fail(e)}
  $('importer').value='';
});
function download(){
  const name=fileSuggestion();
  const url=URL.createObjectURL(new Blob([serialize(doc)],{type:'application/json'}));
  const a=el('a',{attrs:{href:url,download:name}});a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  tell('Downloaded '+name+' — your open file was not changed.');
}
async function saveAs(){
  document.activeElement?.blur();
  if(working||$('sourcePicker').open)return;
  const source=await chooseSource('save');
  if(!source)return;
  if(source==='local')return saveLocal(true);
  working=true;updateHeader();
  try{
    const text=serialize(doc);parse(text);
    const f=await chooseGitHubFile({mode:'save',newText:text,suggestedName:fileSuggestion(),validate:parse});
    if(f){remote=f;rememberDocument();fileHandle=null;fallbackFile=null;fileName=f.path.split('/').pop();isSample=false;dirty=serialize(doc)!==text;tell('Saved '+f.path+' to GitHub')}
  }catch(e){fail(e)}finally{working=false;updateHeader()}
}
async function save(){
  document.activeElement?.blur();
  if(working||$('sourcePicker').open)return;
  if(!remote&&!fileHandle)return saveAs();
  if(!remote)return saveLocal();
  working=true;updateHeader();
  try{
    const text=serialize(doc);parse(text);
    const f=await remote.provider.write(remote.path,text,{sha:remote.sha});
    remote={provider:remote.provider,...f};
    dirty=serialize(doc)!==text;tell('Saved '+remote.path+' to GitHub');
  }catch(e){fail(e)}finally{working=false;updateHeader()}
}
async function saveLocal(as=false){
  document.activeElement?.blur();
  if(working)return;
  try{
    if((as||!fileHandle)&&!window.showSaveFilePicker){download();return}
    const h=(!as&&fileHandle)||await window.showSaveFilePicker({suggestedName:fileSuggestion(),types:[{description:'Backlog JSON',accept:{'application/json':['.json']}}]});
    working=true;updateHeader();
    const text=serialize(doc);
    parse(text);
    const w=await h.createWritable();
    try{await w.write(text);await w.close()}catch(e){try{await w.abort()}catch{}throw e}
    remote=null;rememberDocument();fileHandle=h;fallbackFile=null;fileName=h.name;isSample=false;dirty=serialize(doc)!==text;
    tell('Saved '+fileName);
  }catch(e){if(e.name==='SecurityError')download();else fail(e)}
  finally{working=false;updateHeader()}
}
async function reload(){
  if(working)return;
  if(remote){
    if(!discard())return;
    working=true;updateHeader();
    try{
      const f=await remote.provider.read(remote.path);
      load(parse(f.text),f.path.split('/').pop(),null,null,{provider:remote.provider,...f});tell('Reloaded '+f.path);
    }catch(e){fail(e)}finally{working=false;updateHeader()}
    return;
  }
  if(!fileHandle){tell(fallbackFile?'Reopen the JSON to reload it.':'Open a saved JSON file first.');return}
  if(!discard())return;
  try{
    const f=await fileHandle.getFile();load(parse(await f.text()),f.name,fileHandle);tell('Reloaded '+f.name);
  }catch(e){fail(e)}
}
function persistView(){
  const v=structuredClone(view());
  const i=doc.views.findIndex(x=>x.id===v.id);
  doc.views[i]=v;changed();
}
function saveView(){persistView();tell('View updated. Save the document to keep it.')}
function createView(){
  const label=prompt('View name');if(!label?.trim())return;
  const id=crypto.randomUUID();
  doc.views.push({...structuredClone(view()),id,label:label.trim()});current=id;changed();draw();
}
function resetView(){
  drafts.delete(current);drawFilters();drawRows();
}
const commands=[
  ['Open document',open],['Save',save],['Save as',saveAs],['Reload open file',reload],['Download a JSON copy',download],['Forget saved GitHub login',()=>{forgetGitHubLogin();tell('Saved GitHub login removed. Current document remains open until you leave the page.')}],
  ['New entry',add],['Manage entry types',()=>editTypes()],['Save current view settings',saveView],['Save as new view',createView],
  ['Reset unsaved view settings',resetView],['Load sample backlog',()=>{if(!working&&discard()){load(parse(serialize(sample())),'Sample backlog');isSample=true;updateHeader()}}],
  ['New empty document',()=>{if(!working&&discard()){load(emptyDocument(),'Untitled');changed()}}]
];
function drawCommands(){
  const term=$('commandQuery').value.toLowerCase();
  $('commandList').replaceChildren(...commands.filter(([label])=>label.toLowerCase().includes(term)).map(([label,act])=>button(label,()=>{$('palette').close();act()})));
}
function palette(){
  if($('palette').open||document.querySelector('dialog[open]')||working)return;
  $('commandQuery').value='';drawCommands();$('palette').showModal();$('commandQuery').focus();
}
$('commandQuery').oninput=drawCommands;
$('commandQuery').onkeydown=e=>{if(e.key==='Enter')$('commandList').querySelector('button')?.click()};
$('open').onclick=open;$('save').onclick=save;$('saveAs').onclick=saveAs;$('add').onclick=add;$('commands').onclick=palette;$('types').onclick=()=>editTypes();
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey){
    if(e.key.toLowerCase()==='k'){e.preventDefault();palette()}
    if(e.key.toLowerCase()==='s'){e.preventDefault();save()}
  }
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
draw();
restoreDocument();
