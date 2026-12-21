// Shared drawing geometry, not an application UI component.
export function planSvg(state){
 const esc=value=>String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
 const rects=state.objects.filter(o=>!state.hidden.includes(o.id)).map(o=>{const [x,y]=o.position,[w,h]=o.size;return '<rect data-object-id="'+esc(o.id)+'" role="button" tabindex="0" aria-label="'+esc(o.name)+'" x="'+(x-w/2)+'" y="'+(-y-h/2)+'" width="'+w+'" height="'+h+'" fill="'+(state.selection.includes(o.id)?"#b8d5f5":"#e1e4e6")+'" stroke="#62676b" stroke-width=".035"/>'}).join("");
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-7 -6 14 12" aria-label="Plan drawing">'+rects+'</svg>';
}
