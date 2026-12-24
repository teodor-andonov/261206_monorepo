// Semantic viewport colors; UI tokens use the same hues at readable contrast.
export const selectionBlue=0x2185eb,editableOrange=0xe87915,derivedGreen=0x25975c,downstreamPink=0xdd609d,contextGray=0x8c9299;

// Mix a restrained translucent tint over the authored color, without mutating project geometry.
const mix=(base:number,tint:number,alpha:number)=>{
 const channel=(shift:number)=>Math.round(((base>>>shift)&255)*(1-alpha)+((tint>>>shift)&255)*alpha);
 return (channel(16)<<16)|(channel(8)<<8)|channel(0)
};
export function interactionAppearance(base:number,opacity:number,role:'target'|'context'|'handles'|'derived'|'downstream'|undefined,selected:boolean,contextOpacity=.18,surface=false){
 if(selected)return {color:mix(base,selectionBlue,.35),opacity:Math.min(opacity,surface?.4:.78)};
 if(role==='target'||!role)return {color:base,opacity};
 const tint=role==='handles'?editableOrange:role==='derived'?derivedGreen:role==='downstream'?downstreamPink:contextGray;
 return {color:mix(base,tint,role==='context'?.65:role==='handles'?.6:.48),opacity:Math.min(opacity,role==='context'?contextOpacity:role==='handles'?.7:role==='derived'?.35:.4)}
}
