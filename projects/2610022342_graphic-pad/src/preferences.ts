import type { Point } from './document';
import { cleanSlots, type SlotSets } from './slots';
import { cleanToolStyles, type ToolStyle } from './styles';

export const defaults = { gridSize: 20, showGrid: false, snapGrid: false, snapObjects: true, returnToSelect: false, smoothing: 50, saturation: 50, lightness: 50, hueStep: 30, accent: '#333333', font: 'Arial, sans-serif', theme:'light', colorMode:'hsl', shapeTool:'rect', lineTool:'line', drawTool:'pen', slots:{} as SlotSets, toolStyles:{} as Record<string,Partial<ToolStyle>> };
export type Preferences = typeof defaults;
const SETTINGS_NS = 'urn:graphic-pad:settings:1';
export function readPreferences(root: Element, fallback: Preferences): Preferences {
  const settings=root.getElementsByTagNameNS(SETTINGS_NS,'settings')[0];
  try { const values=JSON.parse(settings?.textContent||'{}');const result={...fallback,slots:{}};for(const key of Object.keys(defaults) as (keyof Preferences)[]){if(typeof values[key]===typeof defaults[key])(result as any)[key]=values[key];}return validatePreferences(result); } catch { return {...fallback,slots:{}}; }
}
export function validatePreferences(p: Preferences): Preferences {
  return {...p,slots:cleanSlots(p.slots),theme:['light','dark'].includes(p.theme)?p.theme:'light',colorMode:['hsl','hex','rgb'].includes(p.colorMode)?p.colorMode:'hsl',shapeTool:['rect','ellipse'].includes(p.shapeTool)?p.shapeTool:'rect',lineTool:['line','arrow'].includes(p.lineTool)?p.lineTool:'line',drawTool:['pen','pencil'].includes(p.drawTool)?p.drawTool:'pen',toolStyles:cleanToolStyles(p.toolStyles),gridSize:Math.max(1,Math.round(p.gridSize)||20),hueStep:Math.max(1,Math.min(360,Math.round(p.hueStep)||30)),saturation:Math.max(0,Math.min(100,Math.round(p.saturation)||0)),lightness:Math.max(0,Math.min(100,Math.round(p.lightness)||0)),smoothing:Math.max(0,Math.min(100,Math.round(p.smoothing)||0))};
}
export function writePreferences(root: Element, p: Preferences) {
  let settings=root.getElementsByTagNameNS(SETTINGS_NS,'settings')[0];
  if(!settings){const metadata=root.ownerDocument.createElementNS('http://www.w3.org/2000/svg','metadata');settings=root.ownerDocument.createElementNS(SETTINGS_NS,'gp:settings');settings.setAttributeNS('http://www.w3.org/2000/xmlns/','xmlns:gp',SETTINGS_NS);metadata.append(settings);root.append(metadata);}
  settings.textContent=JSON.stringify(p);
}
export function integerPoint(p: Point): Point { return { x: Math.round(p.x), y: Math.round(p.y) }; }
export function palette(p: Preferences) { return ['none', '#000000', '#ffffff', '#808080', ...Array.from({ length: Math.ceil(360 / p.hueStep) }, (_, i) => `hsl(${i * p.hueStep} ${p.saturation}% ${p.lightness}%)`)]; }
export function colorHsl(color: string) {
  const hsl=color.match(/^hsl\(([-\d.]+)[ ,]+([-\d.]+)%[ ,]+([-\d.]+)%/);
  if(hsl)return {hue:Number(hsl[1]),saturation:Number(hsl[2]),lightness:Number(hsl[3])};
  let values: number[]=[];
  if(/^#[\da-f]{6}$/i.test(color))values=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  else if(/^#[\da-f]{3}$/i.test(color))values=color.slice(1).split('').map(c=>parseInt(c+c,16));
  else if(color.startsWith('rgb'))values=(color.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
  if(values.length!==3)return {hue:0,saturation:50,lightness:50};
  const [r,g,b]=values.map(n=>n/255),hi=Math.max(r,g,b),lo=Math.min(r,g,b),delta=hi-lo,l=(hi+lo)/2;
  let h=0;if(delta)h=hi===r?((g-b)/delta+6)%6:hi===g?(b-r)/delta+2:(r-g)/delta+4;
  return {hue:Math.round(h*60)%360,saturation:Math.round((delta?delta/(1-Math.abs(2*l-1)):0)*100),lightness:Math.round(l*100)};
}
// Cardinal interpolation emits ordinary cubic SVG path commands, without editor metadata.
export function smoothPath(points: Point[], smoothing: number) {
  if (!points.length) return '';
  const start = `M${points[0].x} ${points[0].y}`;
  if (!smoothing || points.length < 3) return start + points.slice(1).map(p => `L${p.x} ${p.y}`).join(' ');
  const strength = smoothing / 100 / 6;
  const clean = (n: number) => Number(n.toFixed(3));
  return start + points.slice(1).map((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[i], c = points[Math.min(points.length - 1, i + 2)];
    return `C${clean(b.x + (p.x - a.x) * strength)} ${clean(b.y + (p.y - a.y) * strength)} ${clean(p.x - (c.x - b.x) * strength)} ${clean(p.y - (c.y - b.y) * strength)} ${p.x} ${p.y}`;
  }).join(' ');
}
