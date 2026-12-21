import { element, uid, cloneWithNewIds } from './document';
export function localGradient(root:Element,paint:string):Element|null {
  const id=paint.match(/url\(["']?(?:[^#]*#)([^)'"\s]+)["']?\)/)?.[1];
  if(!id)return null;return [...root.querySelectorAll('linearGradient,radialGradient')].find(n=>n.id===id)||null;
}
export function simpleGradient(gradient:Element):boolean {
  return !gradient.hasAttribute('href')&&!gradient.hasAttribute('xlink:href')&&!gradient.hasAttribute('gradientTransform')&&(!gradient.hasAttribute('gradientUnits')||gradient.getAttribute('gradientUnits')==='objectBoundingBox')&&[...gradient.children].length>=2&&[...gradient.children].every(n=>n.localName==='stop'&&n.children.length===0);
}
function defs(root:Element){let node=[...root.children].find(n=>n.localName==='defs');if(!node){node=element(root.ownerDocument,'defs');root.prepend(node);}return node;}
export function createGradient(root:Element,node:Element,paint:'fill'|'stroke',radial=false):Element {
  const gradient=element(root.ownerDocument,radial?'radialGradient':'linearGradient',{id:uid('gradient'),...(radial?{cx:'.5',cy:'.5',r:'.5'}:{x1:'0',y1:'0',x2:'1',y2:'0'})});
  gradient.append(element(root.ownerDocument,'stop',{offset:'0','stop-color':'#344e3b'}),element(root.ownerDocument,'stop',{offset:'1','stop-color':'#e9dbc4'}));defs(root).append(gradient);
  node.setAttribute(paint,`url(#${gradient.id})`);(node as SVGElement).style.setProperty(paint,`url(#${gradient.id})`);return gradient;
}
export function editGradient(root:Element,node:Element,paint:'fill'|'stroke',value:string,key:string,change:string):Element {
  let gradient=localGradient(root,value);if(!gradient||!simpleGradient(gradient))throw new Error('This gradient has inherited or transformed geometry. Preserve it in source or explicitly create a new gradient.');
  const stopMatch=key.match(/^stop-(\d+)-(color|opacity)$/);
  if(stopMatch){if(Number(stopMatch[1])>=gradient.children.length)throw new Error('Choose a valid gradient stop.');if(stopMatch[2]==='color'&&!/^#[\da-f]{6}$/i.test(change))throw new Error('Choose a gradient color.');if(stopMatch[2]==='opacity'&&!Number.isFinite(Number(change)))throw new Error('Opacity must be a number.');}
  else if(key!=='angle'||gradient.localName!=='linearGradient'||!Number.isFinite(Number(change)))throw new Error('Choose a supported gradient property.');
  // Copy on write: preserve every other instance, CSS rule, and external reference.
  const copy=cloneWithNewIds(gradient,root);defs(root).append(copy);gradient=copy;
  const stops=[...gradient.children];
  if(key.startsWith('stop-')){const [,index,attribute]=key.split('-'),stop=stops[Number(index)];if(!stop)throw new Error('Choose a valid gradient stop.');
    if(attribute==='color'){if(!/^#[\da-f]{6}$/i.test(change))throw new Error('Choose a gradient color.');stop.setAttribute('stop-color',change);(stop as SVGElement).style.setProperty('stop-color',change);}
    else if(attribute==='opacity'){const n=Number(change);if(!Number.isFinite(n))throw new Error('Opacity must be a number.');stop.setAttribute('stop-opacity',String(Math.max(0,Math.min(1,n/100))));(stop as SVGElement).style.setProperty('stop-opacity',stop.getAttribute('stop-opacity')!);}
  }else if(key==='angle'&&gradient.localName==='linearGradient'){const angle=Number(change);if(!Number.isFinite(angle))throw new Error('Angle must be finite.');const x=Math.cos(angle*Math.PI/180)/2,y=Math.sin(angle*Math.PI/180)/2;for(const [k,v] of Object.entries({x1:.5-x,y1:.5-y,x2:.5+x,y2:.5+y}))gradient.setAttribute(k,String(v));}
  node.setAttribute(paint,`url(#${gradient.id})`);(node as SVGElement).style.setProperty(paint,`url(#${gradient.id})`);return gradient;
}
export function gradientAngle(gradient:Element):number {
  const coordinate=(key:string,fallback:number)=>{const raw=gradient.getAttribute(key);if(!raw)return fallback;const n=parseFloat(raw);return Number.isFinite(n)?n/(raw.endsWith('%')?100:1):fallback;};
  return Math.round(Math.atan2(coordinate('y2',0)-coordinate('y1',0),coordinate('x2',1)-coordinate('x1',0))*180/Math.PI);
}
