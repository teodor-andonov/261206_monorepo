import { expect,it } from 'vitest';
import { cleanSlots,resolveSlots,validSlotValue,slotDefinitions } from './slots';
import { defaults,readPreferences,writePreferences } from './preferences';
import { parseSvg } from './document';
it('resolves five slots in built-in → app → document order without sharing mutable arrays',()=>{
  const app={opacity:[20,40,60,80,100]},file={opacity:[5,15,35,65,95]};
  expect(resolveSlots('opacity')).toEqual(slotDefinitions.opacity.values);expect(resolveSlots('opacity',{},app)).toEqual(app.opacity);expect(resolveSlots('opacity',file,app)).toEqual(file.opacity);
  const result=resolveSlots('opacity',file,app);result[0]=99;expect(file.opacity[0]).toBe(5);
});
it('keeps inherited app slots out of file overrides and preserves unrelated SVG metadata',()=>{
  const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><metadata id="external">keep</metadata><rect id="art" fill="red"/></svg>').documentElement;
  const app={...defaults,slots:{strokeWidth:[2,4,6,8,10]}};const file=readPreferences(root,app);expect(file.slots).toEqual({});
  writePreferences(root,{...file,slots:{opacity:[20,40,60,80,100]}});
  const reopened=readPreferences(root,app);expect(reopened.slots).toEqual({opacity:[20,40,60,80,100]});expect(resolveSlots('strokeWidth',reopened.slots,app.slots)).toEqual([2,4,6,8,10]);expect(root.querySelector('#art')!.outerHTML).toContain('fill="red"');expect(root.querySelector('#external')!.textContent).toBe('keep');
});
it('rejects invalid counts, nonfinite values and reference/contextual paints',()=>{
  expect(cleanSlots({opacity:[1,2,3],strokeWidth:[1,2,3,4,NaN],color:['url(#g)','red','blue','white','black']})).toEqual({});
  expect(validSlotValue('opacity',101)).toBeNull();expect(validSlotValue('radius',null)).toBeNull();expect(validSlotValue('color','#12345')).toBeNull();expect(validSlotValue('color','hsl(210 60% 50%)')).toBe('hsl(210 60% 50%)');
});
