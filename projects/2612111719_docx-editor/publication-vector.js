// Native SVG from measured publication DOM. No foreignObject or page raster.
import {measurePublication,publicationWidth} from './publication.js';
const ns='http://www.w3.org/2000/svg',round=n=>Math.round(n*100)/100;
const maxPixels=16000000,maxSide=16384;
function element(tag,attrs={},text){
 const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))if(v!==undefined&&v!==null)e.setAttribute(k,String(v));
 if(text!==undefined)e.textContent=text;return e;
}
function rectOf(rect,base){return {x:round(rect.left-base.left),y:round(rect.top-base.top),width:round(rect.width),height:round(rect.height)}}
function visibleColor(c){return c&&c!=='transparent'&&!/^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(c)}
export function pngDimensions(width,height,requested=2){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Invalid publication dimensions.');
 const scale=Math.min(requested,maxSide/width,maxSide/height,Math.sqrt(maxPixels/(width*height)));
 if(scale<.1)throw Error('Document is too tall for a single PNG at readable resolution. Export SVG or PDF instead.');
 return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale)),scale,reduced:scale<requested-.0001};
}
export async function exportSVG(doc){
 return measurePublication(doc,(root,win)=>{
  const base=root.getBoundingClientRect(),width=Math.ceil(base.width),height=Math.max(1,Math.ceil(Math.max(base.height,root.scrollHeight)));
  if(width>publicationWidth+2||root.scrollWidth>width+2)throw Error('Publication content exceeds the page width; reduce oversized content.');
  const svg=element('svg',{xmlns:ns,width,height,viewBox:'0 0 '+width+' '+height,'xml:space':'preserve'});
  svg.append(element('rect',{width,height,fill:'#fff'}));
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),styles=new Map(),style=el=>{if(!styles.has(el))styles.set(el,win.getComputedStyle(el));return styles.get(el)};
  const addRect=(r,fill)=>{if(r.width>0&&r.height>0)svg.append(element('rect',{...r,fill}))};
  function line(x1,y1,x2,y2,stroke,w){svg.append(element('line',{x1:round(x1),y1:round(y1),x2:round(x2),y2:round(y2),stroke,'stroke-width':w}))}
  let imageClipIndex=0;
  function boxes(el){
   const s=style(el),r=rectOf(el.getBoundingClientRect(),base);
   if(!['inline','contents'].includes(s.display)&&visibleColor(s.backgroundColor))addRect(r,s.backgroundColor);
   for(const [side,x1,y1,x2,y2] of [['Top',r.x,r.y,r.x+r.width,r.y],['Right',r.x+r.width,r.y,r.x+r.width,r.y+r.height],['Bottom',r.x,r.y+r.height,r.x+r.width,r.y+r.height],['Left',r.x,r.y,r.x,r.y+r.height]]){
    const w=parseFloat(s['border'+side+'Width']);if(w&&s['border'+side+'Style']!=='none')line(x1,y1,x2,y2,s['border'+side+'Color'],w);
   }
   if(el.tagName==='IMG'){
    const radius=Math.min(parseFloat(s.borderTopLeftRadius)||0,r.width/2,r.height/2);
    const image=element('image',{...r,href:el.getAttribute('src'),preserveAspectRatio:'xMidYMid meet'});
    if(radius>0){const id='image-clip-'+(++imageClipIndex),clip=element('clipPath',{id,clipPathUnits:'userSpaceOnUse'});clip.append(element('rect',{...r,rx:radius,ry:radius}));svg.append(clip);image.setAttribute('clip-path','url(#'+id+')')}
    svg.append(image);
   }
  }
  function textNode(node){
   const s=style(node.parentElement),raw=node.nodeValue;
   if(!raw)return;
   // Browser Range rectangles provide actual wrapping and inline offsets.
   // Segment graphemes to avoid splitting surrogate pairs/combining characters.
   const segments=globalThis.Intl?.Segmenter?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(raw)]:Array.from(raw).reduce((a,c)=>{a.push({segment:c,index:(a.at(-1)?.index||0)+(a.at(-1)?.segment.length||0)});return a},[]);
   const range=win.document.createRange(),groups=[];
   for(const seg of segments){
    if(seg.segment==='\n'||seg.segment==='\r')continue;
    range.setStart(node,seg.index);range.setEnd(node,seg.index+seg.segment.length);
    const r=range.getBoundingClientRect();if(r.width<=.01||r.height<=.01)continue;
    const q=rectOf(r,base),last=groups.at(-1);
    if(last&&Math.abs(last.y-q.y)<.5&&Math.abs(last.x+last.width-q.x)<1.5){last.text+=seg.segment;last.width=round(q.x+q.width-last.x)}
    else groups.push({...q,text:seg.segment});
   }
   ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');
   const m=ctx.measureText('Hg'),size=parseFloat(s.fontSize),ascent=m.fontBoundingBoxAscent||size*.8,descent=m.fontBoundingBoxDescent||size*.2;
   let decorations=new Set(),background=null;
   for(let el=node.parentElement;el&&el!==root;el=el.parentElement){
    const st=style(el);st.textDecorationLine.split(' ').forEach(x=>{if(x!=='none')decorations.add(x)});
    if(!background&&st.display==='inline'&&visibleColor(st.backgroundColor))background=st.backgroundColor;
   }
   for(const g of groups){
    const y=round(g.y+(g.height-ascent-descent)/2+ascent);
    if(background)addRect(g,background);
    const attrs={x:g.x,y,fill:s.color,'font-family':s.fontFamily,'font-size':s.fontSize,'font-weight':s.fontWeight,'font-style':s.fontStyle,'xml:space':'preserve'};
    if(g.text.length>1){attrs.textLength=g.width;attrs.lengthAdjust='spacingAndGlyphs'}
    svg.append(element('text',attrs,g.text));
    if(decorations.has('underline'))line(g.x,y+size*.09,g.x+g.width,y+size*.09,s.color,Math.max(.8,size*.055));
    if(decorations.has('line-through'))line(g.x,y-size*.3,g.x+g.width,y-size*.3,s.color,Math.max(.8,size*.055));
   }
  }
  // Paint in document order: block backgrounds, borders, then child content.
  function visit(el){boxes(el);for(const n of el.childNodes)if(n.nodeType===1)visit(n);else if(n.nodeType===3)textNode(n)}
  visit(root);
  const text=new XMLSerializer().serializeToString(svg);
  return {text,blob:new Blob([text],{type:'image/svg+xml;charset=utf-8'}),width,height};
 });
}
export async function exportPNG(doc,allowReduced=()=>false){
 const svg=await exportSVG(doc),size=pngDimensions(svg.width,svg.height);
 if(size.reduced&&!allowReduced(size))return null;
 const url=URL.createObjectURL(svg.blob);
 try{
  const img=new Image();img.src=url;await img.decode();
  const c=document.createElement('canvas');c.width=size.width;c.height=size.height;const ctx=c.getContext('2d');
  if(!ctx)throw Error('Browser cannot allocate the PNG canvas. Export SVG or PDF instead.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
  const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG encoding failed. Export SVG or PDF instead.')),'image/png'));
  c.width=c.height=1;return {...size,blob};
 }finally{URL.revokeObjectURL(url)}
}
