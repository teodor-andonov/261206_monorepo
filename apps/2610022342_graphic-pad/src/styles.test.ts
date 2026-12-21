import { describe,it,expect } from 'vitest';
import { parseSvg } from './document';
import { defaultStyle,matchedProperties,hslRgb } from './styles';
import { defaults,writePreferences,readPreferences } from './preferences';
import { simulatedPressure,pressureOutline } from './pressure';
import { SVGPathData } from 'svg-pathdata';

describe('tool properties and native rendering',()=>{
  it('remembers separate tool styles and toolbar variants in disposable metadata',()=>{
    const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect width="40" height="30"/></svg>').documentElement;
    const prefs={...defaults,shapeTool:'ellipse',drawTool:'pencil',toolStyles:{rect:{...defaultStyle('rect',defaults.font),fill:'hsl(30 50% 50%)'},ellipse:{...defaultStyle('ellipse',defaults.font),fill:'hsl(120 50% 50%)'}}};
    writePreferences(root,prefs);const restored=readPreferences(root,defaults);
    expect(restored.shapeTool).toBe('ellipse');expect(restored.toolStyles.rect.fill).not.toBe(restored.toolStyles.ellipse.fill);expect(root.querySelector('rect')!.getAttribute('width')).toBe('40');
  });
  it('matches applicable appearance without copying geometry, IDs, image sources or text into shapes',()=>{
    const source={fill:'red',stroke:'blue',opacity:'.5','font-size':'40px',x:'10',width:'300',id:'source',href:'secret.png',preserveAspectRatio:'none'};
    expect(matchedProperties('rect','text',source)).toEqual({fill:'red',stroke:'blue',opacity:'.5'});
    expect(matchedProperties('text','text',source)['font-size']).toBe('40px');
    expect(matchedProperties('image','image',source)).toEqual({opacity:'.5',preserveAspectRatio:'none'});
  });
  it('emits a valid closed native SVG pressure outline with varying width',()=>{
    const d=pressureOutline([{x:0,y:0},{x:20,y:5},{x:50,y:0}],[.2,.8,.4],12,50);
    expect(d.endsWith('Z')).toBe(true);expect(d).not.toContain('NaN');expect(()=>new SVGPathData(d)).not.toThrow();
    expect(pressureOutline([{x:0,y:0},{x:20,y:0}],[.9,.9],12,0)).not.toBe(pressureOutline([{x:0,y:0},{x:20,y:0}],[.1,.1],12,0));
  });
  it('simulates lighter mouse pressure at faster speeds',()=>{expect(simulatedPressure(40,10)).toBeLessThan(simulatedPressure(1,10));});
  it('converts HSL paints for alternate color formats',()=>{expect(hslRgb(120,100,50)).toEqual({r:0,g:255,b:0});expect(hslRgb(0,0,50)).toEqual({r:128,g:128,b:128});});
});
