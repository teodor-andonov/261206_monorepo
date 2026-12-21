import {zip,unzip} from './zip.js';
import {safeHref} from './links.js';
import {bytesToData,dataToBytes,imageAttrs,imageTypes,languageName} from './images.js';
import {tableToWord,wordToTable} from './word-tables.js';
import {normalizeStyles,readDocumentStyles} from './document-styles.js';
const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const rels='http://schemas.openxmlformats.org/package/2006/relationships';
const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const rns=office.slice(0,-1);
const xmlHead='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
const wrap=(tag,inner)=>'<w:'+tag+' xmlns:w="'+ns+'" xmlns:r="'+rns+'">'+inner+'</w:'+tag+'>';
const val=(tag,value)=>'<w:'+tag+' w:val="'+esc(value)+'"/>';
const child=(el,k)=>el&&[...el.children].find(c=>c.localName===k);
const all=(el,k)=>el?[...el.getElementsByTagNameNS('*',k)]:[];
const attr=(el,k='val')=>el?.getAttributeNS(ns,k)??el?.getAttribute('w:'+k)??el?.getAttribute(k);
const on=el=>el&&!['false','0','off','none'].includes(attr(el));
const listTag=n=>['UL','OL'].includes(n?.tagName);
const taskTag=n=>n?.tagName==='UL'&&n.hasAttribute('data-task-list');
function runProps(f){
  const s=(f.code?val('rStyle','InlineCode'):'')+(f.b?'<w:b/>':'')+(f.i?'<w:i/>':'')+(f.strike?'<w:strike/>':'')+(f.highlight?val('highlight','yellow'):'')+(f.u?val('u','single'):'')+(f.vert?val('vertAlign',f.vert):'');
  return s?'<w:rPr>'+s+'</w:rPr>':'';
}
function textRuns(text,flags={}){
  return String(text).split(/(\n|\t)/).filter(Boolean).map(t=>'<w:r>'+runProps(flags)+(t==='\n'?'<w:br/>':t==='\t'?'<w:tab/>':'<w:t xml:space="preserve">'+esc(t)+'</w:t>')+'</w:r>').join('');
}
function inline(node,ctx,flags={}){
  if(node.nodeType===3)return textRuns(node.nodeValue,flags);
  if(node.nodeType!==1)return '';
  const t=node.tagName,f={...flags};
  if(t==='BR')return '<w:r>'+runProps(f)+'<w:br/></w:r>';
  if(['B','STRONG'].includes(t))f.b=true;
  if(['I','EM'].includes(t))f.i=true;
  if(['S','STRIKE','DEL'].includes(t))f.strike=true;
  if(t==='U')f.u=true;
  if(t==='MARK')f.highlight=true;
  if(t==='CODE')f.code=true;
  if(t==='SUP')f.vert='superscript';
  if(t==='SUB')f.vert='subscript';
  const content=[...node.childNodes].map(c=>inline(c,ctx,f)).join('');
  if(t==='A'){
    const href=safeHref(node.getAttribute('href'));
    if(!href)return content;
    let id=ctx.links.get(href);
    if(!id){id='rId'+(ctx.links.size+3);ctx.links.set(href,id)}
    return '<w:hyperlink r:id="'+id+'">'+content+'</w:hyperlink>';
  }
  return content;
}
function para(body,{style='',num=0,level=0,indent=null,align=null}={}){
  const pr=(style?val('pStyle',style):'')+(num?'<w:numPr>'+val('ilvl',Math.min(level,8))+val('numId',num)+'</w:numPr>':'')+(indent!==null?'<w:ind w:left="'+indent+'"/>':'')+(align?val('jc',align):'');
  return '<w:p>'+(pr?'<w:pPr>'+pr+'</w:pPr>':'')+body+'</w:p>';
}
function contents(node,ctx){return [...node.childNodes].map(c=>inline(c,ctx)).join('')}
function listXml(list,ctx,level){
  const type=taskTag(list)?'task':list.tagName==='OL'?'number':'bullet';
  const id=ctx.lists.length+1,start=type==='number'?Math.max(1,Number(list.getAttribute('start')||1)):1;
  ctx.lists.push({id,type,start});
  let result='';
  for(const li of list.children){
    if(li.tagName!=='LI')continue;
    const kids=[...li.children],p=kids[0];
    const checked=li.getAttribute('data-checked')==='true';
    const prefix=type==='task'?textRuns((checked?'[x]':'[ ]')+' '):'';
    result+=para(prefix+(p?.tagName==='P'?contents(p,ctx):contents(li,ctx)),{style:type==='task'?(checked?'TaskChecked':'TaskUnchecked'):'',num:id,level});
    for(const next of kids.slice(p?.tagName==='P'?1:0)){
      if(listTag(next))result+=listXml(next,ctx,level+1);
      else if(next.tagName==='P')result+=para(contents(next,ctx),{style:'ListContinuation',indent:720+Math.min(level,8)*360});
      else result+=blocksXml({childNodes:[next]},ctx,level+1);
    }
  }
  return result;
}
function figureXml(node,ctx){
  const img=node.querySelector('img'),data=dataToBytes(img?.getAttribute('src'));
  if(!data)throw Error('Unsupported embedded image');
  const a=imageAttrs(img.getAttribute('src'),img.getAttribute('width'),img.getAttribute('height'),img.getAttribute('alt')||'',node.querySelector('figcaption')?.textContent||'',node.getAttribute('data-align'));
  let media=ctx.media.get(a.src);
  if(!media){const n=ctx.media.size+1;media={name:'image'+n+'.'+imageTypes[data.mime],id:'rImage'+n,mime:data.mime,bytes:data.bytes};ctx.media.set(a.src,media)}
  const id=++ctx.drawingId,cx=a.width*9525,cy=a.height*9525;
  const drawing='<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+id+'" name="Image '+id+'" descr="'+esc(a.alt)+'"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="'+id+'" name="'+media.name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+media.id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  return para(drawing,{style:'ImageBlock',align:a.align})+(a.caption?para(textRuns(a.caption),{style:'ImageCaption',align:a.align}):'');
}

function blocksXml(parent,ctx,level=0){
  let out='';
  for(const n of parent.childNodes){
    if(n.nodeType===3){if(n.nodeValue.trim())out+=para(textRuns(n.nodeValue));continue}
    if(n.nodeType!==1)continue;
    const t=n.tagName;
    if(listTag(n)){out+=listXml(n,ctx,level);continue}
    if(t==='TABLE'){out+=tableToWord(n,{blocks:cell=>blocksXml(cell,ctx),attr,esc});continue}
    if(t==='FIGURE'&&n.hasAttribute('data-image')){out+=figureXml(n,ctx);continue}
    if(t==='BLOCKQUOTE'){
      let first=true;for(const p of n.children){out+=p.tagName==='P'?para(contents(p,ctx),{style:first?'QuoteStart':'Quote'}):blocksXml({childNodes:[p]},ctx,level);first=false;}
      continue;
    }
    if(t==='HR'){out+=para('',{style:'Divider'});continue}
    if(t==='PRE'){const language=languageName(n.getAttribute('data-language'));if(language)ctx.languages.add(language);out+=para(textRuns(n.textContent),{style:language?'CodeBlock_'+language:'CodeBlock'});continue}
    if(t==='DIV'&&[...n.children].some(c=>/^(P|DIV|H[1-6]|UL|OL|TABLE|BLOCKQUOTE|HR|PRE)$/.test(c.tagName))){out+=blocksXml(n,ctx,level);continue}
    out+=para(contents(n,ctx),{style:/^H[1-6]$/.test(t)?'Heading'+t[1]:''});
  }
  return out;
}
function style(id,name,pPr='',rPr='',type='paragraph'){
  return '<w:style w:type="'+type+'" w:styleId="'+id+'">'+val('name',name)+(pPr?'<w:pPr>'+pPr+'</w:pPr>':'')+(rPr?'<w:rPr>'+rPr+'</w:rPr>':'')+'</w:style>';
}
function stylesXml(languages=[],settings){
  const s=normalizeStyles(settings);
  return wrap('styles','<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="'+esc(s.font)+'" w:hAnsi="'+esc(s.font)+'"/><w:sz w:val="'+Math.round(s.size*2)+'"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="'+Math.round(s.after*20)+'" w:line="'+Math.round(s.line*240)+'" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'+
    [1,2,3,4,5,6].map(i=>'<w:style w:type="paragraph" w:styleId="Heading'+i+'">'+val('name','heading '+i)+val('basedOn','Normal')+val('next','Normal')+'<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/>'+val('outlineLvl',i-1)+'</w:pPr><w:rPr><w:b/>'+val('sz',Math.round(s.headings[i-1]*2))+'</w:rPr></w:style>').join('')+
    style('Quote','Quote','<w:ind w:left="480"/>','<w:i/>')+style('QuoteStart','Quote start','<w:ind w:left="480"/>','<w:i/>')+
    style('Divider','Divider','<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr>')+
    style('TaskChecked','Task checked')+style('TaskUnchecked','Task unchecked')+style('ListContinuation','List continuation')+
    style('CodeBlock','Code block','<w:spacing w:before="120" w:after="120"/>','<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>')+
    style('InlineCode','Inline code','','<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>','character')+style('ImageBlock','Image block')+style('ImageCaption','Image caption','','<w:i/>')+[...languages].map(l=>style('CodeBlock_'+l,'Code block '+l,'','<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>')).join(''));
}
function numberingXml(lists){
  return wrap('numbering',lists.map(({id,type,start})=>'<w:abstractNum w:abstractNumId="'+id+'">'+val('multiLevelType','multilevel')+Array.from({length:9},(_,i)=>'<w:lvl w:ilvl="'+i+'">'+val('start',start)+val('numFmt',type==='number'?'decimal':'bullet')+val('lvlText',type==='number'?'%'+(i+1)+'.':'•')+val('lvlJc','left')+'<w:pPr><w:ind w:left="'+(720+i*360)+'" w:hanging="'+360+'"/></w:pPr></w:lvl>').join('')+'</w:abstractNum>').join('')+lists.map(({id})=>'<w:num w:numId="'+id+'">'+val('abstractNumId',id)+'</w:num>').join(''));
}
export function makeParts(ed,settings){
  const s=normalizeStyles(settings);
  const ctx={lists:[],links:new Map(),media:new Map(),languages:new Set(),drawingId:0},body=blocksXml(ed,ctx)||'<w:p/>';
  const types='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+Object.entries(imageTypes).filter(([mime])=>[...ctx.media.values()].some(m=>m.mime===mime)).map(([mime,ext])=>'<Default Extension="'+ext+'" ContentType="'+mime+'"/>').join('')+['document','styles','numbering'].map(k=>'<Override PartName="/word/'+k+'.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.'+(k==='document'?'document.main':k)+'+xml"/>').join('')+'</Types>';
  const relationships=entries=>'<Relationships xmlns="'+rels+'">'+entries.map(([id,type,target,external])=>'<Relationship Id="'+id+'" Type="'+office+type+'" Target="'+esc(target)+'"'+(external?' TargetMode="External"':'')+'/>').join('')+'</Relationships>';
  return {'[Content_Types].xml':xmlHead+types,'_rels/.rels':xmlHead+relationships([['rId1','officeDocument','word/document.xml']]),'word/document.xml':xmlHead+wrap('document','<w:body>'+body+'<w:sectPr><w:pgSz w:w="'+s.width+'" w:h="'+s.height+'"'+(s.width>s.height?' w:orient="landscape"':'')+'/><w:pgMar w:top="'+s.margins.top+'" w:right="'+s.margins.right+'" w:bottom="'+s.margins.bottom+'" w:left="'+s.margins.left+'" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body>'),'word/_rels/document.xml.rels':xmlHead+relationships([['rId1','styles','styles.xml'],['rId2','numbering','numbering.xml'],...[...ctx.links].map(([href,id])=>[id,'hyperlink',href,true]),...[...ctx.media.values()].map(m=>[m.id,'image','media/'+m.name])]),'word/styles.xml':xmlHead+stylesXml(ctx.languages,s),'word/numbering.xml':xmlHead+numberingXml(ctx.lists),...Object.fromEntries([...ctx.media.values()].map(m=>['word/media/'+m.name,m.bytes]))};
}
function parse(s){const d=new DOMParser().parseFromString(s,'application/xml');if(d.querySelector('parsererror'))throw Error('Invalid Word XML');return d}
export function parseDoc(files){
  if(!files.has('word/document.xml'))throw Error('Missing document.xml');
  const d=parse(files.get('word/document.xml')),body=all(d,'body')[0];
  if(!body)throw Error('Missing Word body');
  const result=document.createDocumentFragment(),numberTypes=new Map(),styleTypes=new Map(),links=new Map(),media=new Map();
  if(files.has('word/numbering.xml')){
    const n=parse(files.get('word/numbering.xml')),abstract=new Map();
    for(const a of all(n,'abstractNum'))abstract.set(attr(a,'abstractNumId'),new Map([...a.children].filter(l=>l.localName==='lvl').map(l=>[attr(l,'ilvl'),{type:attr(child(l,'numFmt')),start:Number(attr(child(l,'start'))||1)}])));
    for(const num of all(n,'num'))numberTypes.set(attr(num,'numId'),abstract.get(attr(child(num,'abstractNumId'))));
  }
  if(files.has('word/styles.xml'))for(const st of all(parse(files.get('word/styles.xml')),'style')){
    const nm=attr(child(st,'name'))||'',id=attr(st,'styleId'),lev=attr(child(child(st,'pPr'),'outlineLvl')),m=nm.match(/^heading\s*([1-6])$/i);
    if(m||['0','1','2','3','4','5'].includes(lev))styleTypes.set(id,'h'+(m?m[1]:Number(lev)+1));
    else if(/quote/i.test(nm))styleTypes.set(id,'blockquote');
  }
  if(files.has('word/_rels/document.xml.rels'))for(const r of all(parse(files.get('word/_rels/document.xml.rels')),'Relationship')){
    const target=r.getAttribute('Target')||'',href=safeHref(target);
    if(r.getAttribute('Type')===office+'image'&&r.getAttribute('TargetMode')!=='External'&&/^(?:media\/|\/word\/media\/)[^/]+\.(?:png|jpe?g|gif)$/i.test(target)){const key=target.startsWith('/')?target.slice(1):'word/'+target;const bytes=files.get(key);if(bytes instanceof Uint8Array)try{media.set(r.getAttribute('Id'),bytesToData(bytes))}catch{}}
    if(r.getAttribute('Type')===office+'hyperlink'&&r.getAttribute('TargetMode')==='External'&&href)links.set(r.getAttribute('Id'),href);
  }
  function addRun(r,target){
    const pr=child(r,'rPr');let span=document.createDocumentFragment();
    for(const n of r.children){
      if(n.localName==='t')span.append(document.createTextNode(n.textContent));
      else if(n.localName==='br'||n.localName==='cr')span.append(document.createElement('br'));
      else if(n.localName==='tab')span.append(document.createTextNode('\t'));
    }
    const marks=[['b','strong'],['i','em'],['u','u'],['strike','s'],['highlight','mark']];
    const vert=attr(child(pr,'vertAlign'));
    const tags=marks.filter(([k])=>on(child(pr,k))).map(([,tag])=>tag);
    if(attr(child(pr,'rStyle'))==='InlineCode')tags.push('code');
    if(vert==='superscript')tags.push('sup');if(vert==='subscript')tags.push('sub');
    for(const tag of tags){const w=document.createElement(tag);w.append(span);span=w}
    target.append(span);
  }
  function addRuns(p,target,skipTaskPrefix=false){
    let skipped=false;
    for(const node of p.children){
      if(node.localName==='r'){
        if(skipTaskPrefix&&!skipped&&/^(?:[☐☑]|\[[ xX]\]) $/.test(all(node,'t').map(t=>t.textContent).join(''))){skipped=true;continue}
        addRun(node,target);
      }else if(node.localName==='hyperlink'){
        const href=links.get(node.getAttributeNS(rns,'id')||node.getAttribute('r:id'));
        const a=href?document.createElement('a'):target;if(href)a.setAttribute('href',href);
        for(const r of all(node,'r'))addRun(r,a);if(href)target.append(a);
      }else if(node.localName!=='pPr')for(const r of all(node,'r'))addRun(r,target);
    }
  }
  function fill(source,dest){
    let stack=[],quote=null,lastImage=null;
    for(const node of source.children){
      if(node.localName==='p'){
        const pp=child(node,'pPr'),s=attr(child(pp,'pStyle'))||'',np=child(pp,'numPr'),id=attr(child(np,'numId')),rawLevel=Number(attr(child(np,'ilvl'))||0),lev=Math.max(0,Math.min(8,rawLevel));
        if(s==='ImageCaption'&&lastImage){const caption=document.createElement('figcaption');addRuns(node,caption);caption.textContent=[...caption.childNodes].map(n=>n.nodeName==='BR'?'\n':n.textContent).join('');lastImage.append(caption);lastImage=null;continue}
        lastImage=null;
        const drawings=all(node,'drawing');
        if(drawings.length&&!all(node,'t').some(t=>t.textContent.trim())&&!id){
          stack=[];quote=null;
          for(const drawing of drawings){
            const blip=all(drawing,'blip')[0],src=media.get(blip?.getAttributeNS(rns,'embed')||blip?.getAttribute('r:embed'));
            const ext=all(drawing,'extent')[0],props=all(drawing,'docPr')[0];
            const a=imageAttrs(src,Math.round(Number(ext?.getAttribute('cx'))/9525),Math.round(Number(ext?.getAttribute('cy'))/9525),props?.getAttribute('descr')||'','',attr(child(pp,'jc'))||'left');
            if(!a){const p=document.createElement('p');p.textContent='[Unsupported embedded image]';dest.append(p);continue}
            const fig=document.createElement('figure'),img=document.createElement('img');fig.setAttribute('data-image','');fig.setAttribute('data-align',a.align);
            for(const k of ['src','width','height','alt'])img.setAttribute(k,a[k]);fig.append(img);dest.append(fig);lastImage=fig;
          }
          continue;
        }
        if(s==='ListContinuation'&&stack.length){
          const depth=Math.max(0,Math.round((Number(attr(child(pp,'ind'),'left'))-720)/360));
          const entry=stack[Math.min(depth,stack.length-1)];
          if(entry?.last){const p=document.createElement('p');addRuns(node,p);entry.last.append(p);stack=stack.slice(0,depth+1);continue}
        }
        if(id&&id!=='0'){
          quote=null;
          const fmt=numberTypes.get(id)?.get(String(lev));
          const task=s==='TaskChecked'||s==='TaskUnchecked';
          const type=task?'task':fmt?.type==='bullet'?'bullet':'number';
          const depth=Math.min(lev,stack.length);
          let entry=stack[depth];
          stack=stack.slice(0,depth+1);
          if(!entry||entry.id!==id||entry.type!==type){
            const list=document.createElement(type==='number'?'ol':'ul');
            if(type==='number'&&fmt?.start>1)list.setAttribute('start',String(fmt.start));
            if(task)list.setAttribute('data-task-list','');
            const parent=depth?stack[depth-1]?.last:dest;
            (parent||dest).append(list);
            entry={id,type,list,last:null};stack[depth]=entry;
          }
          const li=document.createElement('li'),p=document.createElement('p');
          if(task)li.setAttribute('data-checked',String(s==='TaskChecked'));
          addRuns(node,p,task);li.append(p);entry.list.append(li);entry.last=li;
          continue;
        }
        stack=[];
        if(s==='Divider'){quote=null;dest.append(document.createElement('hr'));continue}
        if(s==='CodeBlock'||s.startsWith('CodeBlock_')){
          quote=null;const pre=document.createElement('pre'),code=document.createElement('code');let text='';
          for(const r of all(node,'r'))for(const n of r.children){if(n.localName==='t')text+=n.textContent;else if(n.localName==='br'||n.localName==='cr')text+='\n';else if(n.localName==='tab')text+='\t'}
          if(s.startsWith('CodeBlock_'))pre.setAttribute('data-language',languageName(s.slice(10)));code.textContent=text;pre.append(code);dest.append(pre);continue;
        }
        const m=s.match(/^Heading([1-6])$/i),tag=styleTypes.get(s)||(m?'h'+m[1]:s==='Quote'?'blockquote':'p');
        const p=document.createElement(tag==='blockquote'?'p':tag);addRuns(node,p);
        if(tag==='blockquote'){if(!quote||s==='QuoteStart'){quote=document.createElement('blockquote');dest.append(quote)}quote.append(p)}else{quote=null;dest.append(p)}
      }else if(node.localName==='tbl'){
        stack=[];quote=null;lastImage=null;dest.append(wordToTable(node,{child,attr,fill}));
      }
    }
  }
  fill(body,result);return result;
}
export async function readPackage(buffer){
  if(buffer.byteLength>100*1024*1024)throw Error('Document exceeds 100 MB limit');
  const {files,names}=await unzip(buffer);return {files,names,fragment:parseDoc(files),styles:readDocumentStyles(files)};
}
export function overwriteAssessment(pkg,canonical){
  const expected=Object.keys(canonical),extra=[...pkg.names].filter(n=>!expected.includes(n)),changed=expected.filter(n=>{const a=pkg.files.get(n),b=canonical[n];return b instanceof Uint8Array?!(a instanceof Uint8Array&&a.length===b.length&&a.every((x,i)=>x===b[i])):a!==b});
  return {safe:!extra.length&&!changed.length,extra,changed};
}
export function exportPackage(parts){return zip(parts)}
