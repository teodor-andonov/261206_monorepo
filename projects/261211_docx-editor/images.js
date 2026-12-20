// Only local, raster, signature-checked media. No SVG or external URLs.
export const imageTypes={'image/png':'png','image/jpeg':'jpg','image/gif':'gif'};
export const maxImageBytes=20*1024*1024;
export function mediaMime(bytes){
  if(bytes.length>8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return 'image/png';
  if(bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if(bytes.length>6&&/^GIF8[79]a$/.test(String.fromCharCode(...bytes.slice(0,6))))return 'image/gif';
  return null;
}
export function bytesToData(bytes){
  const mime=mediaMime(bytes);if(!mime||bytes.length>maxImageBytes)throw Error('Unsupported image. Choose PNG, JPEG or GIF (up to 20 MB).');
  let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return 'data:'+mime+';base64,'+btoa(binary);
}
export function dataToBytes(src){
  const m=String(src).match(/^data:(image\/(?:png|jpeg|gif));base64,([A-Za-z0-9+/=]+)$/);
  if(!m||m[2].length>Math.ceil(maxImageBytes/3)*4)return null;
  try{const b=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));return mediaMime(b)===m[1]&&b.length<=maxImageBytes?{bytes:b,mime:m[1]}:null}catch{return null}
}
export const languageName=v=>String(v||'').trim().toLowerCase().replace(/[^a-z0-9_+#.-]/g,'').slice(0,40);
export function imageAttrs(src,width,height,alt='',caption='',align='center'){
  if(!dataToBytes(src))return null;
  const w=Math.max(1,Math.min(12000,Math.round(Number(width)||320)));
  const h=Math.max(1,Math.min(12000,Math.round(Number(height)||w)));
  return {src,width:w,height:h,alt:String(alt).slice(0,1000),caption:String(caption).slice(0,2000),align:['left','center','right'].includes(align)?align:'center'};
}
export async function fileImage(file){
  if(file.size>maxImageBytes)throw Error('Image exceeds 20 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer()),src=bytesToData(bytes);
  const img=new Image();img.src=src;
  await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Invalid image dimensions.');
  const w=Math.min(600,img.naturalWidth),h=Math.max(1,Math.round(w*img.naturalHeight/img.naturalWidth));
  return imageAttrs(src,w,h,file.name?.replace(/\.[^.]+$/,'')||'');
}
export const imageSpec={
  group:'block',atom:true,draggable:true,selectable:true,
  attrs:{src:{},width:{default:320},height:{default:320},alt:{default:''},caption:{default:''},align:{default:'center'}},
  parseDOM:[{tag:'figure[data-image]',getAttrs:el=>{
    const img=el.querySelector('img');
    return imageAttrs(img?.getAttribute('src'),img?.getAttribute('width'),img?.getAttribute('height'),img?.getAttribute('alt')||'',el.querySelector('figcaption')?.textContent||'',el.getAttribute('data-align'))||false;
  }}],
  toDOM:node=>['figure',{'data-image':'','data-align':node.attrs.align},['img',{src:node.attrs.src,width:node.attrs.width,height:node.attrs.height,alt:node.attrs.alt,draggable:'false'}],...(node.attrs.caption?[['figcaption',node.attrs.caption]]:[])]
};
