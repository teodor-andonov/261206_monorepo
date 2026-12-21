import { formats,read,write,equal,metrics,measure } from './formats.js';
import { demo,names } from './demos.js';
import { sourceEditor } from './source-editor.js';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const keys=Object.keys(formats),editors={},toggles={};
const defaultSettings={
  json:{style:'pretty'},jsonids:{style:'adaptive',allNames:false},jsontable:{style:'adaptive',minimum:'3'},
  hjson:{rootBraces:true,condense:true,quoteAll:false},yaml:{mode:'tabular',refs:false},toon:{delimiter:','}
};
const settings=structuredClone(defaultSettings);
const visible=new Set(['json','jsonids','jsontable']);
let data,active='note',fileName='note',custom=false,metricsTimer,baseline;
function status(s){$('status').textContent=s}
function btn(label,fn){const b=node('button',label);b.type='button';b.onclick=fn;return b}
function args(k){const s=settings[k];return [s.compact??false,s.mode??'block',s.refs??false,s]}
function serialize(k,value=data){return write(k,value,...args(k))}
function save(key){const url=URL.createObjectURL(new Blob([editors[key].area.value],{type:'text/plain;charset=utf-8'}));const a=node('a');a.href=url;a.download=fileName+'.'+formats[key].ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function confirmDiscard(except){return !keys.some(k=>k!==except&&editors[k]?.dirty)||confirm('Discard unapplied edits in other sources, including hidden panels?')}
function changeSetting(k,name,value,control){
  const e=editors[k],old=settings[k][name];
  if(e.dirty&&!confirm('Discard unapplied '+formats[k].label+' edits to change this setting?')){
    if(control.type==='checkbox')control.checked=old;else control.value=old;
    return;
  }
  settings[k][name]=value;
  if(k==='json')baseline=undefined;
  refreshOne(k);updateSummary();
}
function selectSetting(k,name,label,choices){
  const wrap=node('label',label),s=node('select');
  s.setAttribute('aria-label',formats[k].label+' '+label);
  for(const [v,t] of choices){const o=node('option',t);o.value=v;s.append(o)}
  s.value=settings[k][name];s.onchange=()=>changeSetting(k,name,s.value,s);
  wrap.append(s);return wrap;
}
function checkSetting(k,name,label){
  const wrap=node('label'),c=node('input');c.type='checkbox';c.checked=settings[k][name];c.onchange=()=>changeSetting(k,name,c.checked,c);wrap.append(c,document.createTextNode(label));return wrap;
}
function buildSettings(k,bar){
  const layout=[['pretty','Pretty'],['adaptive','Adaptive'],['compact','Compact']];
  if(['json','jsonids','jsontable'].includes(k))bar.append(selectSetting(k,'style','Layout',layout));
  if(k==='jsonids')bar.append(checkSetting(k,'allNames','All property names'));
  if(k==='jsontable')bar.append(selectSetting(k,'minimum','Min rows',[['2','2'],['3','3'],['5','5'],['10','10']]));
  if(k==='hjson')bar.append(checkSetting(k,'rootBraces','Root braces'),checkSetting(k,'condense','Inline short values'),checkSetting(k,'quoteAll','Quote all'));
  if(k==='yaml')bar.append(selectSetting(k,'mode','Style',[['block','Block'],['compact','Compact'],['tabular','Tabular !table']]),checkSetting(k,'refs','Reuse objects'));
  if(k==='toon')bar.append(selectSetting(k,'delimiter','Delimiter',[[',','Comma'],['\t','Tab'],['|','Pipe']]));
}
const formatInfo={
  json:{summary:'Standard JSON (RFC 8259). Native browser parser and serializer; widest interoperability.',example:'{\n  "panels": [\n    {"material": "glass", "area": 24},\n    {"material": "glass", "area": 28}\n  ]\n}',pros:'Simple, explicit, widely supported, no format dependency. Adaptive layout changes whitespace only.',cons:'Repeated keys, escaped multiline strings, no comments or built-in reference semantics.',link:'https://www.json.org/'},
  jsonids:{summary:'Format Lab experiment: ordinary JSON with a property dictionary and short # IDs. Not a standard JSON schema.',example:'{\n  "format": "format-lab/property-ids/v1",\n  "properties": {"#1": "material", "#2": "area"},\n  "data": [\n    {"#1": "glass", "#2": 24},\n    {"#1": "glass", "#2": 28}\n  ]\n}',pros:'Avoids repeating long property names, handles heterogeneous objects, keeps normal nested structure.',cons:'Requires dictionary lookup and a codec. IDs are regenerated on conversion and are not persistent entity identities. Short property names may not save tokens.',link:null},
  jsontable:{summary:'Format Lab experiment: uniform object arrays are represented by named columns and ordered rows, then expanded back to ordinary objects.',example:'{\n  "format": "format-lab/json-tables/v1",\n  "data": {"$table": {\n    "columns": ["material", "area"],\n    "rows": [["glass", 24], ["glass", 28]]\n  }}\n}',pros:'Eliminates repeated keys, supports nested JSON values, and leaves irregular collections intact.',cons:'Requires a codec; values depend on column order. Not CSV, and not a standardized JSON schema.',link:null},
  hjson:{summary:'Human JSON: relaxed quoting and commas, comments and multiline strings.',example:'{\n  name: Facade study\n  area: 24\n}',pros:'Readable for configuration and prose; maps to JSON-compatible objects.',cons:'Smaller ecosystem; formatting may be more ambiguous. The encoder may fall back to explicit quoting to avoid data loss.',link:'https://hjson.github.io/'},
  yaml:{summary:'YAML 1.2: indentation, flow collections, literal strings and anchors/aliases.',example:'panels:\n  - {material: glass, area: 24}\n  - {material: glass, area: 28}',pros:'Excellent multiline text and compact flexible syntax. Native references.',cons:'More complex grammar, indentation sensitivity and alias rules. Tabular !table is a custom extension, not standard YAML object-array semantics.',link:'https://yaml.org/'},
  toon:{summary:'Token-Oriented Object Notation: JSON-compatible data encoded with indentation and compact tabular arrays.',example:'panels[2]{material,area}:\n  glass,24\n  glass,28',pros:'Avoids repeated keys in regular arrays; designed for token efficiency.',cons:'Less suitable for multiline authoring, smaller ecosystem, explicit array counts, additional codec.',link:'https://github.com/toon-format/toon'}
};
function showInfo(k){
  const f=formatInfo[k],dialog=$('format-info'),body=$('format-info-body');
  $('format-info-title').textContent=formats[k].label;
  body.replaceChildren(node('p',f.summary),node('pre',f.example),node('h3','Advantages'),node('p',f.pros),node('h3','Disadvantages'),node('p',f.cons));
  if(f.link){const a=node('a','Specification / project');a.href=f.link;a.target='_blank';a.rel='noopener noreferrer';body.append(a)}
  dialog.showModal();
}
$('close-format-info').onclick=()=>$('format-info').close();
$('format-info').addEventListener('click',e=>{if(e.target===$('format-info'))$('format-info').close()});
function createPanel(k){
  const wrap=node('article',undefined,'editor'),head=node('div',undefined,'editor-head'),title=node('div',undefined,'panel-title'),actions=node('div',undefined,'actions'),controls=node('div',undefined,'format-settings'),host=node('div',undefined,'source-host'),info=node('div',undefined,'editor-info'),stat=node('div',undefined,'stat');
  const name=node('b',formats[k].label);name.title=formats[k].description;const heading=node('div',undefined,'format-heading'),infoButton=btn('i',()=>showInfo(k));infoButton.className='format-info-button';infoButton.title='About '+formats[k].label;infoButton.setAttribute('aria-label','About '+formats[k].label);heading.append(name,infoButton);title.append(heading,stat);
  const area=sourceEditor(k,host,()=>{const e=editors[k];e.dirty=true;wrap.classList.add('dirty');wrap.classList.remove('error');info.textContent='Unapplied source · Apply to synchronize';clearTimeout(metricsTimer);metricsTimer=setTimeout(updateSummary,180)},()=>apply(k));
  actions.append(btn('Apply',()=>apply(k)),btn('Copy',async()=>{try{await navigator.clipboard.writeText(area.value);status(formats[k].label+' copied')}catch{status('Clipboard unavailable')}}),btn('Save',()=>save(k)));
  buildSettings(k,controls);head.append(title,controls,actions);wrap.append(head,host,info);
  editors[k]={wrap,area,info,stat,dirty:false,stale:true};
  // Insert in format order, independent of toggle order.
  const after=keys.slice(keys.indexOf(k)+1).find(x=>editors[x]);
  $('editors').insertBefore(wrap,after?editors[after].wrap:null);
}
for(const k of keys){
  const b=btn(formats[k].label,()=>toggle(k));b.setAttribute('aria-pressed',String(visible.has(k)));b.title=formats[k].description;toggles[k]=b;$('format-toggles').append(b);
}
function toggle(k){
  if(visible.has(k)){
    visible.delete(k);editors[k].wrap.hidden=true;
  }else{
    visible.add(k);if(!editors[k])createPanel(k);
    editors[k].wrap.hidden=false;
    if(editors[k].stale)refreshOne(k);
    editors[k].area.requestMeasure();
  }
  toggles[k].setAttribute('aria-pressed',String(visible.has(k)));updateSummary();
}
function setError(k,message){const e=editors[k];e.wrap.classList.add('error');e.info.textContent=message}
function refreshOne(k,preserve=false){
  const e=editors[k];if(!e)return;
  e.stale=false;e.dirty=false;e.wrap.classList.remove('dirty','error');
  try{
    if(!preserve)e.area.value=serialize(k);
    e.info.textContent=equal(read(k,e.area.value),data)?'Round trip ✓ · semantic match':'Round trip differs';
    if(e.info.textContent==='Round trip differs')e.wrap.classList.add('error');
  }catch(err){if(!preserve)e.area.value='';setError(k,err.message)}
}
function refresh(preserve){
  baseline=undefined;
  for(const k of keys){
    const e=editors[k];if(!e)continue;
    if(visible.has(k)||k===preserve)refreshOne(k,k===preserve);
    else{e.stale=true;e.dirty=false;e.wrap.classList.remove('dirty','error')}
  }
  updateSummary();renderPreview();
}
function apply(k){
  if(!confirmDiscard(k))return;
  try{const next=read(k,editors[k].area.value);data=next;refresh(k);status(formats[k].label+' applied')}
  catch(e){setError(k,e.message);status('Source not applied')}
}
function updateSummary(){
  if(!data&&data!==null&&data!==false&&data!==0&&data!=='')return;
  const shown=keys.filter(k=>visible.has(k)&&editors[k]);
  const jsonEditor=editors.json;
  const jsonText=visible.has('json')&&jsonEditor&&!jsonEditor.stale?jsonEditor.area.value:serialize('json');
  if(baseline?.text!==jsonText)baseline={text:jsonText,metrics:metrics(jsonText)};
  const jsonTokens=baseline.metrics.tokens;
  const values=shown.map(k=>{const e=editors[k],text=e.area.value;if(e.cached?.text!==text)e.cached={text,metrics:metrics(text)};return e.cached.metrics});
  const max=Math.max(1,jsonTokens,...values.map(v=>v.tokens));
  for(const [i,k] of shown.entries()){
    const m=values[i],e=editors[k],track=node('div',undefined,'track'),fill=node('div');fill.style.width=(m.tokens/max*100)+'%';track.append(fill);
    const pct=jsonTokens?Math.round((1-m.tokens/jsonTokens)*100):0;
    e.stat.replaceChildren(node('strong',m.tokens.toLocaleString()+' tokens'),track,node('small',m.bytes.toLocaleString()+' bytes · '+m.lines.toLocaleString()+' lines'+(k!=='json'?' · '+(pct>=0?'-'+pct:'+'+(-pct))+'% vs JSON':'')));
  }
  $('empty-formats').hidden=shown.length!==0;
}
function loadDemo(){active=$('demo').value;custom=false;fileName=active;data=demo(active,Number($('count').value));$('quantity').hidden=!['panels','assignments'].includes(active);$('count-label').value=$('count').value;refresh();status('Demo loaded')}
$('demo').onchange=()=>{if(confirmDiscard())loadDemo();else $('demo').value=active};
$('reset').onclick=()=>{if(confirmDiscard())loadDemo()};
$('count').oninput=()=>{$('count-label').value=$('count').value};$('count').onchange=()=>{if(confirmDiscard())loadDemo()};
$('open').onclick=()=>$('file').click();$('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;try{if(!confirmDiscard())return;if(f.size>2e6)throw Error('Maximum source size is 2 MB');const name=f.name.toLowerCase(),ext=name.split('.').pop(),key=name.endsWith('.ids.json')?'jsonids':name.endsWith('.table.json')?'jsontable':ext==='yml'?'yaml':ext;if(!Object.hasOwn(formats,key))throw Error('Unknown format');data=read(key,await f.text());custom=true;fileName=f.name.replace(/(?:\.ids|\.table)?\.[^.]+$/,'');$('quantity').hidden=true;refresh();status('Opened '+f.name)}catch(e){status(e.message)}finally{$('file').value=''}};
$('benchmark').onclick=()=>{if(keys.some(k=>visible.has(k)&&editors[k]?.dirty)){status('Apply edits before benchmarking');return}for(const k of keys.filter(x=>visible.has(x))){try{const m=measure(k,data,...args(k));editors[k].info.textContent=(m.equal?'Round trip ✓':'Round trip differs')+' · encode '+m.encode.toFixed(2)+' ms · parse '+m.decode.toFixed(2)+' ms'}catch(e){setError(k,e.message)}}status('Median of 7 runs; regenerated source; local device')};
for(const k of keys.filter(k=>visible.has(k)))createPanel(k);
const svgNS='http://www.w3.org/2000/svg';
function facade(count=72){const s=document.createElementNS(svgNS,'svg');s.setAttribute('viewBox','0 0 360 200');s.setAttribute('role','img');s.setAttribute('aria-label','Illustrative facade grid');for(let i=0;i<Math.min(count,240);i++){const r=document.createElementNS(svgNS,'rect'),cols=12,rows=Math.ceil(Math.min(count,240)/cols);r.setAttribute('x',4+(i%cols)*29);r.setAttribute('y',4+Math.floor(i/cols)*190/rows);r.setAttribute('width',26);r.setAttribute('height',Math.max(2,190/rows-3));r.setAttribute('fill','currentColor');r.setAttribute('opacity',[.17,.38,.62][i%3]);s.append(r)}return s}
function table(rows){const wrap=node('div',undefined,'table-wrap');if(!rows.length){wrap.textContent='No records';return wrap}const cols=[...new Set(rows.slice(0,100).flatMap(r=>r&&typeof r==='object'?Object.keys(r):['value']))];const t=node('table',undefined,'data-table'),thead=node('thead'),tr=node('tr');for(const c of cols)tr.append(node('th',c));thead.append(tr);t.append(thead);const body=node('tbody');for(const r of rows){const row=node('tr');for(const c of cols){const v=r&&typeof r==='object'?r[c]:r;row.append(node('td',v===undefined?'':typeof v==='object'?JSON.stringify(v):String(v)))}body.append(row)}t.append(body);wrap.append(t);return wrap}
function block(b){const el=node('div',undefined,'preview-block');if(!b||typeof b!=='object')return node('pre',JSON.stringify(b));if(Array.isArray(b.children)){const g=node('div',undefined,'preview-grid');for(const child of b.children)g.append(block(child));if(b.layout==='vertical-flow')g.style.gridTemplateColumns='1fr';el.append(g)}else if(b.type==='image'){el.append(facade(),node('p',String(b.data?.caption??'Image reference'),'subtle'))}else if(b.type==='markdown'){el.append(node('pre',String(b.data?.markdown??'')))}else el.append(node('pre',JSON.stringify(b.data??b,null,2)));return el}
function renderPreview(){const root=$('preview');root.replaceChildren();$('preview-kind').textContent=custom?'Imported source':names[active];if(data&&typeof data==='object'){root.append(node('h2',String(data.title??data.name??data.modelId??fileName),'preview-title'));if(data.site&&Array.isArray(data.pages)&&Array.isArray(data.templates)){const sections=['pages','templates','components','collections','assets'];const grid=node('div',undefined,'preview-grid');for(const k of sections){const b=node('div',undefined,'preview-block');b.append(node('h3',k),node('div',String(data[k]?.length??0),'metric-value'));grid.append(b)}root.append(node('p',String(data.site.name??'Website')+' · full site document snapshot','subtle'),grid);return}if(data.format==='penbook'&&data.root){root.append(block(data.root));return}if(Array.isArray(data.records)||Array.isArray(data.assignments)){const rows=data.records??data.assignments;root.append(node('p',rows.length+' objects','subtle'),table(rows));return}if(data.type==='view'){const g=node('div',undefined,'preview-grid'),a=node('div',undefined,'preview-block'),b=node('div',undefined,'preview-block');a.append(facade(),node('p','Illustrative geometry · not a CAD render','subtle'));b.append(node('h3','Camera and appearance'),node('pre',JSON.stringify({camera:data.camera,style:data.style},null,2)));g.append(a,b);root.append(g);return}if(Array.isArray(data)&&data.every(x=>x&&typeof x==='object')){root.append(table(data));return}}root.append(node('pre',JSON.stringify(data,null,2)))}
loadDemo();
