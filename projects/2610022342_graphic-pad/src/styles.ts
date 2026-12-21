export type ToolStyle = { fill:string; stroke:string; strokeWidth:number; opacity:number; fillOpacity:number; strokeOpacity:number; fontSize:number; fontFamily:string; fontWeight:string; fontStyle:string; letterSpacing:number; textAnchor:string; fit:string; width:number; height:number; pressure:boolean; lineCap:string; lineJoin:string; dash:string; radius:number; lineHeight:number };
export const styleKeys: Record<string,keyof ToolStyle> = {fill:'fill',stroke:'stroke','stroke-width':'strokeWidth',opacity:'opacity','fill-opacity':'fillOpacity','stroke-opacity':'strokeOpacity','font-size':'fontSize','font-family':'fontFamily','font-weight':'fontWeight','font-style':'fontStyle','letter-spacing':'letterSpacing','text-anchor':'textAnchor',preserveAspectRatio:'fit','frame-width':'width','frame-height':'height','stroke-linecap':'lineCap','stroke-linejoin':'lineJoin','stroke-dasharray':'dash',rx:'radius','text-line-height':'lineHeight'};
export function defaultStyle(tool:string,font:string):ToolStyle {
  return {fill:['line','arrow','pen','pencil'].includes(tool)?'none':tool==='text'?'#222222':'#d9d9d9',stroke:tool==='text'?'none':'#222222',strokeWidth:1,opacity:1,fillOpacity:1,strokeOpacity:1,fontSize:32,fontFamily:font,fontWeight:'400',fontStyle:'normal',letterSpacing:0,textAnchor:'start',fit:'xMidYMid meet',width:tool==='frame'?640:240,height:tool==='frame'?480:160,pressure:false,lineCap:['pen','pencil'].includes(tool)?'round':'butt',lineJoin:['pen','pencil'].includes(tool)?'round':'miter',dash:'none',radius:0,lineHeight:1.3};
}
export function cleanToolStyles(values:unknown): Record<string,Partial<ToolStyle>> {
  const result:Record<string,Partial<ToolStyle>>={};if(!values||typeof values!=='object')return result;
  for(const tool of ['rect','ellipse','line','arrow','pen','pencil','text','frame','image-frame']){
    const value=(values as any)[tool];if(!value||typeof value!=='object')continue;
    const fallback=defaultStyle(tool,'Arial, sans-serif');const clean:Partial<ToolStyle>={};
    for(const key of Object.keys(fallback) as (keyof ToolStyle)[]){if(typeof value[key]===typeof fallback[key]&&(typeof value[key]!=='number'||Number.isFinite(value[key])))(clean as any)[key]=value[key];}
    result[tool]=clean;
  }return result;
}
export function matchedProperties(target:string,source:string,values:Record<string,string>) {
  const keys=target==='image'?['opacity',...(source==='image'?['preserveAspectRatio']:[])]:['fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','fill-opacity','stroke-opacity','opacity',...(target==='text'&&source==='text'?['font-family','font-size','font-weight','font-style','letter-spacing','text-anchor']:[])];
  return Object.fromEntries(keys.filter(key=>values[key]!==undefined).map(key=>[key,values[key]]));
}
export function hslRgb(h:number,s:number,l:number) {
  s/=100;l/=100;const a=s*Math.min(l,1-l);const f=(n:number)=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))));};return {r:f(0),g:f(8),b:f(4)};
}
