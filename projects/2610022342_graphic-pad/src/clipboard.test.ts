import { expect,it } from 'vitest';
import { parseSvg } from './document';
import { selectionSnapshot,pasteSnapshot } from './clipboard';
it('takes referenced paints into another document and remaps cross-object IDs together',()=>{
  const original=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"><stop stop-color="red"/></linearGradient></defs><rect id="a" fill="url(#g)"/><use id="b" href="#a"/></svg>').documentElement;
  const saved=original.outerHTML,snapshot=selectionSnapshot(original,[original.querySelector('rect')!,original.querySelector('use')!]);
  const target=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect id="a"/></svg>').documentElement;
  const nodes=pasteSnapshot(target,target,snapshot),gradient=target.querySelector('linearGradient')!;
  expect(nodes[0].getAttribute('fill')).toBe(`url(#${gradient.id})`);expect(nodes[1].getAttribute('href')).toBe(`#${nodes[0].id}`);
  expect(new Set([...target.querySelectorAll('[id]')].map(n=>n.id)).size).toBe(target.querySelectorAll('[id]').length);expect(original.outerHTML).toBe(saved);
});
