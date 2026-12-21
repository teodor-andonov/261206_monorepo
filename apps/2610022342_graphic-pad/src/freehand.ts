import type { Point } from './document';
export function simplifyStroke(points:Point[],tolerance:number):Point[] {
  if(points.length<3||tolerance<=0)return points;
  const keep=new Set([0,points.length-1]),stack:[[number,number]]|[number,number][]=[[0,points.length-1]];
  while(stack.length){const [first,last]=stack.pop()!,a=points[first],b=points[last],dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;let best=tolerance*tolerance,index=-1;
    for(let i=first+1;i<last;i++){const p=points[i],t=length?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/length)):0;const distance=(p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2;if(distance>best){best=distance;index=i;}}
    if(index>=0){keep.add(index);stack.push([first,index],[index,last]);}
  }return [...keep].sort((a,b)=>a-b).map(i=>points[i]);
}
