import type { Model } from "./model"
type Point = readonly [number,number]
const point=(x:number,y:number):Point=>[x,y]
const points=(ps:readonly Point[])=>ps.map(p=>p.map(n=>n.toFixed(1)).join(",")).join(" ")
let studyId=0
export function study(kind:number):string{
  const id="study-grid-"+(++studyId)
  let lines=""
  const n=kind===1?34:18
  for(let i=0;i<n;i++){
    const t=i/(n-1)
    if(kind===1){lines+='<ellipse cx="340" cy="202" rx="'+(55+t*222)+'" ry="'+(30+t*100)+'" transform="rotate('+(-45+t*85)+' 340 202)" fill="none" stroke="currentColor" stroke-opacity="'+(.18+t*.5)+'"/>';continue}
    const x=90+t*440,y=276+Math.sin(t*Math.PI)*56+(kind===2?t*40:0),h=140+Math.sin(t*Math.PI)*70,w=90
    lines+='<polygon points="'+points([point(x,y),point(x+32,y-18),point(x+32,y-h-18),point(x,y-h)])+'" fill="currentColor" fill-opacity="'+(.025+t*.055)+'" stroke="currentColor" stroke-opacity=".65"/><path d="M'+x+' '+(y-h)+'l'+w+' -35 32 -18 -'+w+' 35Z" fill="currentColor" fill-opacity=".06" stroke="currentColor" stroke-opacity=".5"/>'
  }
  return '<svg viewBox="0 0 680 420" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Architectural line study"><defs><pattern id="'+id+'" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M26 0H0V26" fill="none" stroke="currentColor" opacity=".10"/></pattern></defs><rect width="680" height="420" fill="url(#'+id+')"/><path d="M36 330 340 400 644 315 340 245Z" fill="currentColor" fill-opacity=".035" stroke="currentColor" stroke-opacity=".2"/>'+lines+'<g font-size="10" font-family="monospace" fill="currentColor" opacity=".7"><text x="18" y="24">INDEX / STUDY 0'+(kind+1)+'</text><text x="18" y="39">GENERATIVE GEOMETRY</text></g></svg>'
}
export function facade(m:Model):string{
  const angle=m.angle*Math.PI/180, co=Math.cos(angle),si=Math.sin(angle)
  const project=(x:number,y:number,z:number):Point=>[400+(x*co-y*si)*1.12,288+(x*si+y*co)*.34-z*.95]
  const p=(i:number,z:number)=>{const t=i/m.count;return project((t-.5)*440,Math.sin(t*Math.PI)*m.curvature*1.3,z*(.8+.2*Math.sin(t*Math.PI)))}
  let grid="",panels=""
  if(m.grid)for(let i=-280;i<=280;i+=35){grid+='<polyline points="'+points([project(i,-280,0),project(i,280,0)])+'"/><polyline points="'+points([project(-280,i,0),project(280,i,0)])+'"/>'}
  const items=Array.from({length:m.count},(_,i)=>i).sort((a,b)=>angle<0?b-a:a-b)
  for(const i of items){const a=p(i,0),b=p(i+1,0),c=p(i+1,m.height),d=p(i,m.height),active=i===m.selected
    panels+='<g data-panel="'+i+'" class="geo-panel '+(active?'selected':'')+'"><polygon points="'+points([a,b,c,d])+'" fill="currentColor" fill-opacity="'+(active?.32:.075)+'" stroke="currentColor" stroke-width="'+(active?2:1)+'"/>'+[.25,.5,.75].map(t=>'<polyline points="'+points([point(a[0]+(d[0]-a[0])*t,a[1]+(d[1]-a[1])*t),point(b[0]+(c[0]-b[0])*t,b[1]+(c[1]-b[1])*t)])+'" stroke="currentColor" opacity=".42" fill="none"/>').join("")+'</g>'
  }
  return '<svg viewBox="0 0 800 440" role="img" aria-label="Interactive facade model"><g fill="none" stroke="currentColor" stroke-width=".65" opacity=".13">'+grid+'</g>'+panels+'<path d="M30 410h25m-25 0v-24m0 24-14 9" fill="none" stroke="currentColor"/><g font-family="monospace" font-size="10" fill="currentColor"><text x="58" y="413">X</text><text x="26" y="381">Z</text><text x="6" y="431">Y</text></g></svg>'
}
export const revenue=[18,24,21,30,29,39] as const
export function chart(period:3|6):string{
  const data=revenue.slice(-period),months=["Jul","Aug","Sep","Oct","Nov","Dec"].slice(-period)
  const w=540,h=192,x=34,y=160,dx=(w-x-18)/(data.length-1),ps=data.map((v,i)=>point(x+i*dx,y-v*3.4))
  return '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Revenue chart">'+[0,10,20,30,40].map(v=>'<line class="chart-grid" x1="'+x+'" x2="'+(w-14)+'" y1="'+(y-v*3.4)+'" y2="'+(y-v*3.4)+'"/><text x="0" y="'+(y-v*3.4+4)+'">£'+v+'k</text>').join("")+'<polygon points="'+points([point(x,y),...ps,point(ps.at(-1)![0],y)])+'" fill="currentColor" opacity=".07"/><polyline points="'+points(ps)+'" fill="none" stroke="currentColor" stroke-width="2"/>'+ps.map((p,i)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4" fill="var(--paper)" stroke="currentColor" stroke-width="2"><title>'+months[i]+': £'+data[i]+'k</title></circle><text x="'+p[0]+'" y="183" text-anchor="middle">'+months[i]+'</text>').join("")+'</svg>'
}
