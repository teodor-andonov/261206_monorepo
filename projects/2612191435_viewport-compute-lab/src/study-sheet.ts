import {type V} from './geometry.ts';
import {memberColor} from './study-assembly.ts';
import {type ReviewPage,type ReviewView,reviewColor} from './study-review.ts';

function node<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls=''){
  const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;
}
function button(text:string,run:()=>void){
  const b=node('button',text);b.type='button';b.onclick=run;return b;
}
const svgNS='http://www.w3.org/2000/svg';
function picture(view:ReviewView){
  const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('role','img');svg.setAttribute('aria-label',view.title);
  const map=([x,y,z]:V):[number,number,number]=>view.camera==='front'?[x,-y,z]:[x-.54*z,-y-.32*z+.19*x,z+.47*x];
  const items=view.assembly.pieces.filter(p=>view.members||p.role==='glazed'||p.role==='opaque')
    .flatMap(piece=>piece.quads.map(q=>{
      const points=q.map(map);return {points,depth:points.reduce((n,p)=>n+p[2],0)/4,color:reviewColor(view,piece)??memberColor(piece.role,q)};
    })).sort((a,b)=>a.depth-b.depth);
  const pts=items.flatMap(e=>e.points);
  if(!pts.length)return svg;
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),xmin=Math.min(...xs),ymin=Math.min(...ys);
  svg.setAttribute('viewBox',[xmin-.35,ymin-.35,Math.max(...xs)-xmin+.7,Math.max(...ys)-ymin+.7].join(' '));
  for(const p of items){
    const poly=document.createElementNS(svgNS,'polygon');
    poly.setAttribute('points',p.points.map(x=>x.slice(0,2).join(',')).join(' '));
    poly.setAttribute('fill','#'+p.color.toString(16).padStart(6,'0'));
    poly.setAttribute('stroke','#566578');poly.setAttribute('stroke-width','.012');svg.append(poly);
  }
  return svg;
}
export function drawReview(host:HTMLElement,page:ReviewPage,select:(name:string)=>void,trace:()=>void){
  const {assessment:a}=page;
  const head=node('div','','sheet-head');const title=node('div');
  title.append(node('div','FAÇADE STUDY','caps'),node('h2',page.title),node('p',page.note,'quiet'));
  const counts=node('div','','sheet-counts'),panels=a.flatness.panels.pieces;
  counts.append(node('span',panels.filter(p=>p.role==='glazed').length+' glazed · '+panels.filter(p=>p.role==='opaque').length+' opaque'),
    button(a.flagged.size+' over cutoff',trace),button(a.cutoff+' mm cutoff',()=>select(page.assessmentName)));
  head.append(title,counts);
  const board=node('div','','sheet-board');
  for(const {name,value:p} of page.placements){
    const card=node('article','','sheet-view');
    Object.assign(card.style,{left:p.x*100+'%',top:p.y*100+'%',width:p.w*100+'%',height:p.h*100+'%'});
    const caption=node('div','','sheet-caption');
    caption.append(node('strong',p.view.title),button('Placement',()=>select(name)),button('View',()=>select(p.viewName)));
    card.append(caption,picture(p.view));
    if(p.view.color==='flatness'){
      const legend=node('div','','sheet-legend');
      for(const [text,cls] of [['Within cutoff','in'],['Over cutoff','over'],['Opaque · excluded','opaque'],['Unavailable ('+a.unavailable+')','unavailable']])
        legend.append(node('span',text,cls));
      card.append(legend);
    }
    board.append(card);
  }
  host.replaceChildren(head,board);
}
