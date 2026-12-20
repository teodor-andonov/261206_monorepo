export const defaultStyles={font:'Calibri',size:12.5,line:1.5,after:9,headings:[24,19,16,14,13,12.5],width:11906,height:16838,margins:{top:1440,right:1440,bottom:1440,left:1440}};
export const paperSizes={A4:[11906,16838],A3:[16838,23811],Letter:[12240,15840],Legal:[12240,20160]};
const num=(v,d,min,max,step=1)=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?d:Math.round(Math.min(max,Math.max(min,Number(v)))*step)/step;
export function normalizeStyles(s={}){
  const d=defaultStyles;
  const font=String(s.font||d.font).trim().replace(/[\x00-\x1f]/g,'').slice(0,100)||d.font;
  const width=num(s.width,d.width,2880,31680),height=num(s.height,d.height,2880,31680);
  const margins=Object.fromEntries(Object.keys(d.margins).map(k=>[k,num(s.margins?.[k],d.margins[k],0,Math.floor((['left','right'].includes(k)?width:height)/2)-360)]));
  return {font,size:num(s.size,d.size,6,72,2),line:num(s.line,d.line,.75,3,240),after:num(s.after,d.after,0,72,20),headings:d.headings.map((v,i)=>num(s.headings?.[i],v,6,96,2)),width,height,margins};
}
export function readDocumentStyles(files){
  const s={margins:{},headings:[]};
  const parse=key=>files.has(key)?new DOMParser().parseFromString(files.get(key),'application/xml'):null;
  const child=(el,k)=>el&&[...el.children].find(c=>c.localName===k);
  const find=(el,k)=>el?.getElementsByTagNameNS('*',k)[0];
  const attr=(el,k='val')=>el?.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main',k)??el?.getAttribute('w:'+k);
  const number=(el,k='val',factor=1)=>{const n=attr(el,k);return n===null||n===undefined?undefined:Number(n)/factor};
  const xml=parse('word/styles.xml'),defaults=find(xml,'docDefaults'),normal=[...(xml?.getElementsByTagNameNS('*','style')||[])].find(x=>attr(x,'styleId')==='Normal');
  const run=child(normal,'rPr')||find(child(defaults,'rPrDefault'),'rPr'),p=child(normal,'pPr')||find(child(defaults,'pPrDefault'),'pPr');
  const fonts=child(run,'rFonts');s.font=attr(fonts,'ascii')||attr(fonts,'hAnsi');
  s.size=number(child(run,'sz'),'val',2);
  const spacing=child(p,'spacing');s.after=number(spacing,'after',20);if(!attr(spacing,'lineRule')||attr(spacing,'lineRule')==='auto')s.line=number(spacing,'line',240);
  for(const st of xml?.getElementsByTagNameNS('*','style')||[]){
    const m=(attr(st,'styleId')||'').match(/^Heading([1-6])$/i)||(attr(child(st,'name'))||'').match(/^heading\s*([1-6])$/i);
    if(m)s.headings[Number(m[1])-1]=number(child(child(st,'rPr'),'sz'),'val',2);
  }
  const doc=parse('word/document.xml'),body=find(doc,'body'),section=child(body,'sectPr'),size=child(section,'pgSz'),mar=child(section,'pgMar');
  s.width=number(size,'w');s.height=number(size,'h');
  for(const k of Object.keys(defaultStyles.margins))s.margins[k]=number(mar,k);
  return normalizeStyles(s);
}
export const defaultAppearance={font:'Calibri',size:12.5,line:1.5,after:9,headings:[24,19,16,14,13,12.5],titleSize:31.5};
export function normalizeAppearance(value){
  const s=value&&typeof value==='object'?value:{},d=defaultAppearance;
  const {font,size,line,after,headings}=normalizeStyles({...d,...s});
  return {font,size,line,after,headings,titleSize:num(s.titleSize,d.titleSize,12,72,2)};
}
export function applyAppearance(element,value){
  const s=normalizeAppearance(value);
  const style=element.style;
  style.setProperty('--doc-font',JSON.stringify(s.font)+', system-ui, sans-serif');
  style.setProperty('--doc-size',s.size+'pt');
  style.setProperty('--doc-line',String(s.line));
  style.setProperty('--doc-after',s.after+'pt');
  style.setProperty('--title-size',s.titleSize+'pt');
  s.headings.forEach((v,i)=>style.setProperty('--doc-h'+(i+1),v+'pt'));
}
export function loadPreferences(storage,key,defaults){
  try{const value=JSON.parse(storage.getItem(key)||'null');return value&&typeof value==='object'&&!Array.isArray(value)?{...defaults,...value}:{...defaults}}catch{return {...defaults}}
}
export function savePreferences(storage,key,value){try{storage.setItem(key,JSON.stringify(value))}catch{}}
