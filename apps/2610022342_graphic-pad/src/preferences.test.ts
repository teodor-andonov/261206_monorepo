import { describe, it, expect } from 'vitest';
import { defaults, readPreferences, writePreferences, validatePreferences, palette, integerPoint, smoothPath } from './preferences';
import { parseSvg, serialize } from './document';

describe('disposable file preferences',()=>{
  it('round trips settings without changing artwork or unrelated metadata',()=>{
    const doc=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><metadata id="other">keep me</metadata><path id="art" d="M1 2L3 4"/></svg>');
    const art=doc.querySelector('#art')!.outerHTML;
    const p={...defaults,theme:'dark',gridSize:32,font:'Georgia',snapGrid:true};writePreferences(doc.documentElement,p);
    const reopened=parseSvg(serialize(doc,doc.documentElement as unknown as SVGSVGElement));
    expect(readPreferences(reopened.documentElement,defaults)).toEqual(p);
    expect(reopened.querySelector('#art')!.outerHTML).toEqual(art);
    expect(reopened.querySelector('#other')!.textContent).toBe('keep me');
    reopened.querySelectorAll('metadata').forEach(n=>n.remove());
    expect(readPreferences(reopened.documentElement,defaults)).toEqual(defaults);
    expect(reopened.querySelector('#art')!.outerHTML).toEqual(art);
  });
  it('updates its own settings without accumulating metadata',()=>{
    const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"/>').documentElement;
    writePreferences(root,defaults);writePreferences(root,{...defaults,gridSize:40});
    expect(root.querySelectorAll('metadata')).toHaveLength(1);expect(readPreferences(root,defaults).gridSize).toBe(40);
  });
  it('uses application defaults when metadata is absent or malformed',()=>{
    const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><metadata><gp:settings xmlns:gp="urn:graphic-pad:settings:1">bad</gp:settings></metadata></svg>').documentElement;
    expect(readPreferences(root,{...defaults,gridSize:48}).gridSize).toBe(48);
  });
  it('inherits the app theme only when the file has no theme, and validates unknown themes',()=>{
    const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"/>').documentElement;
    expect(readPreferences(root,{...defaults,theme:'dark'}).theme).toBe('dark');
    writePreferences(root,{...defaults,theme:'light'});
    expect(readPreferences(root,{...defaults,theme:'dark'}).theme).toBe('light');
    expect(validatePreferences({...defaults,theme:'unknown'}).theme).toBe('light');
  });
  it('offers general hue steps with neutral paints',()=>{
    expect(palette(defaults)).toHaveLength(16);expect(palette(defaults)).toContain('hsl(330 50% 50%)');expect(palette(defaults)).toContain('none');
  });
  it('quantizes gesture coordinates while emitting native cubic freehand paths',()=>{
    expect(integerPoint({x:12.4,y:-9.6})).toEqual({x:12,y:-10});
    const points=[{x:0,y:0},{x:10,y:20},{x:30,y:10}];
    expect(smoothPath(points,50)).toMatch(/^M0 0C/);expect(smoothPath(points,50)).toMatch(/30 10$/);expect(smoothPath(points,0)).toBe('M0 0L10 20 L30 10');
  });
});
