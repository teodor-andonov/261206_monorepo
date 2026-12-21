import { expect,it } from 'vitest';
import { parseSvg } from './document';
import { wrapLines,writeText,readText,wrappedText } from './text';
it('wraps words and long Unicode content without losing authored characters',()=>{
  const input='Hello  world 漢字 longword';const lines=wrapLines(input,7,s=>Array.from(s).length);
  expect(lines.join('')).toBe(input);expect(lines.every(s=>Array.from(s).length<=7)).toBe(true);
});
it('persists wrapping as native nested tspans, preserving paragraphs and titles',()=>{
  const node=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><text><title>Keep</title>Text</text></svg>').querySelector('text')!;
  writeText(node,'A long paragraph\n\nAnother line',{width:8,size:10,spacing:1.4,align:'middle',measure:s=>s.length});
  expect(wrappedText(node)).toBe(true);expect(readText(node)).toBe('A long paragraph\n\nAnother line');expect(node.querySelector('title')!.textContent).toBe('Keep');
  expect(node.outerHTML).not.toContain('data-');expect(node.querySelector('tspan tspan')!.getAttribute('x')).toBe('4');
});
it('refuses destructive replacement of styled text',()=>{
  const node=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><text><tspan fill="red">Styled</tspan></text></svg>').querySelector('text')!;const before=node.outerHTML;
  expect(()=>writeText(node,'changed')).toThrow('Styled');expect(node.outerHTML).toBe(before);
});
it('preserves mixed-content text and linked spans by refusing unsupported destructive editing',()=>{
  const doc=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><text id="a">Leading <tspan>trailing</tspan></text><text id="b"><tspan><a href="https://example.test">Link</a></tspan></text></svg>');
  for(const node of doc.querySelectorAll('text')){const original=node.outerHTML;expect(()=>writeText(node,'changed')).toThrow();expect(node.outerHTML).toBe(original);}
});
