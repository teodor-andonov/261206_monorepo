import { element, uid, num, type Box } from './document';

export function droppedFileAction(name:string,mime:string,onImage:boolean):'document'|'image'|'ignore' {
  const svg=name.toLowerCase().endsWith('.svg')||mime==='image/svg+xml';
  return svg&&!onImage?'document':svg||mime.startsWith('image/')?'image':'ignore';
}

export function imageViewport(node:Element|null|undefined):SVGSVGElement|null {
  if(node?.localName!=='svg'||node.hasAttribute('viewBox'))return null;
  const children=Array.from(node.children).filter(n=>!['title','desc','metadata'].includes(n.localName));
  return children.length===1&&children[0].localName==='image'&&node.getAttribute('overflow')==='hidden'?node as SVGSVGElement:null;
}
export function imageNode(node:Element):SVGImageElement|null {
  return node.localName==='image'?node as SVGImageElement:imageViewport(node)?.querySelector('image')||null;
}
export function imageBox(node:Element):Box {
  return Object.fromEntries(['x','y','width','height'].map(k=>[k,Number(node.getAttribute(k)||0)])) as Box;
}
export function setImageBox(node:Element,box:Box) {for(const [k,v]of Object.entries(box))node.setAttribute(k,num(v));}
export function fittedImage(width:number,height:number,naturalWidth:number,naturalHeight:number,fit:string):Box {
  if(fit==='none')return {x:0,y:0,width,height};
  const scale=(fit.includes('slice')?Math.max:Math.min)(width/naturalWidth,height/naturalHeight);
  const w=naturalWidth*scale,h=naturalHeight*scale;
  return {x:(width-w)/2,y:(height-h)/2,width:w,height:h};
}
export function wrapImage(image:SVGImageElement,naturalWidth:number,naturalHeight:number):SVGSVGElement {
  if(Array.from(image.children).some(n=>!['title','desc','metadata'].includes(n.localName)))throw new Error('This image contains animation or specialized content. Edit its crop in SVG source.');
  if(['class','style','clip-path','mask','filter'].some(k=>image.hasAttribute(k)))throw new Error('This image has shared styling or effects. Edit its crop in SVG source to preserve those effects.');
  if(['x','y','width','height'].some(k=>!/^[-+]?\d*\.?\d+$/.test(image.getAttribute(k)||'0')))throw new Error('Image crop editing requires resolved numeric image dimensions.');
  const box=imageBox(image),fit=image.getAttribute('preserveAspectRatio')||'xMidYMid meet';
  if(!['none','xMidYMid meet','xMidYMid slice'].includes(fit))throw new Error('This image uses a custom SVG alignment. Edit its crop in SVG source.');
  const viewport=element(image.ownerDocument,'svg',{id:image.id||uid('image-viewport'),...box,overflow:'hidden'});image.id=uid('image-content');
  for(const child of Array.from(image.children))if(['title','desc','metadata'].includes(child.localName))viewport.append(child);
  if(image.hasAttribute('opacity')){viewport.setAttribute('opacity',image.getAttribute('opacity')!);image.removeAttribute('opacity');}
  const transform=image.getAttribute('transform');if(transform){viewport.setAttribute('transform',transform);image.removeAttribute('transform');}
  image.before(viewport);viewport.append(image);
  setImageBox(image,fittedImage(box.width,box.height,naturalWidth,naturalHeight,fit));image.setAttribute('preserveAspectRatio','none');image.setAttribute('overflow','visible');
  return viewport;
}
