import { expect,it } from 'vitest';
import { parseSvg } from './document';
import { createGradient,editGradient,localGradient,gradientAngle } from './paints';
it('edits one native gradient independently while preserving other references and original definitions',()=>{
  const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="shared"><stop stop-color="#000000"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs><rect id="a" fill="url(#shared)"/><rect id="b" fill="url(#shared)"/></svg>').documentElement;
  const a=root.querySelector('#a')!,b=root.querySelector('#b')!,original=root.querySelector('#shared')!.outerHTML;
  const copy=editGradient(root,a,'fill','url(#shared)','stop-0-color','#123456');
  expect(copy.querySelector('stop')!.getAttribute('stop-color')).toBe('#123456');expect(root.querySelector('#shared')!.outerHTML).toBe(original);expect(b.getAttribute('fill')).toBe('url(#shared)');expect(a.getAttribute('fill')).not.toBe('url(#shared)');
});
it('creates native radial paint and refuses transformed/inherited gradient conversion',()=>{
  const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>').documentElement,node=root.querySelector('rect')!,g=createGradient(root,node,'fill',true);
  expect(localGradient(root,node.getAttribute('fill')!)).toBe(g);g.setAttribute('gradientTransform','rotate(15)');const before=node.outerHTML;
  expect(()=>editGradient(root,node,'fill',node.getAttribute('fill')!,'angle','30')).toThrow('Preserve');expect(node.outerHTML).toBe(before);
});
it('reads percentage gradient coordinates and keeps invalid edits atomic',()=>{
  const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0%" y1="0%" x2="0%" y2="100%"><stop/><stop offset="1"/></linearGradient></defs><rect fill="url(#g)"/></svg>').documentElement;
  expect(gradientAngle(root.querySelector('linearGradient')!)).toBe(90);const before=root.outerHTML;
  expect(()=>editGradient(root,root.querySelector('rect')!,'fill','url(#g)','stop-0-opacity','invalid')).toThrow();expect(root.outerHTML).toBe(before);
});
