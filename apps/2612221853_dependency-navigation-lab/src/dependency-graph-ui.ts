import {graphEdges,depthColor,colorHex,type Graph} from './dependency-graph.ts';
export function addGraphEdges(host:HTMLElement,graph:Graph,rows:string[],active:Set<string>,colorFor=(n:string)=>depthColor(graph.nodes.get(n)!.depth)){
 const {edges,lanes}=graphEdges(graph,rows);
 const width=Math.min(90,Math.max(20,lanes*4+12)),pitch=Math.min(4,(width-12)/Math.max(1,lanes));
 host.style.paddingLeft=width+'px';
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('dep-edges');svg.setAttribute('width',String(width));svg.setAttribute('height',String(rows.length*28));svg.setAttribute('aria-hidden','true');
 const indices=new Map(rows.map((n,i)=>[n,i]));
 for(const edge of edges){
  const y1=indices.get(edge.from)!*28+14,y2=indices.get(edge.to)!*28+14,x=width-8-edge.lane*pitch;
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',`M ${width-2} ${y1} H ${x} V ${y2} H ${width-2}`);path.setAttribute('fill','none');path.setAttribute('stroke',colorHex(colorFor(edge.from)));path.setAttribute('stroke-width',active.has(edge.from)&&active.has(edge.to)?'1.6':'1');path.setAttribute('opacity',active.has(edge.from)&&active.has(edge.to)?'.85':'.18');svg.append(path);
 }
 for(const [i,n] of rows.entries()){
  const node=graph.nodes.get(n)!;const circle=document.createElementNS(svg.namespaceURI,'circle');circle.setAttribute('cx',String(width-2));circle.setAttribute('cy',String(i*28+14));circle.setAttribute('r','2.6');circle.setAttribute('fill',colorHex(colorFor(n)));circle.setAttribute('opacity',active.has(n)?'1':'.35');svg.append(circle);
 }
 host.prepend(svg);
}
