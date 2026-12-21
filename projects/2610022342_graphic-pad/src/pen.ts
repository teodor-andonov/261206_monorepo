import type { Point } from './document';
import { editablePath, encodePath, type PathCommand } from './paths';

// Construction state is disposable. Only pathData() is written to the SVG.
export type PenAnchor = { point: Point; incoming?: Point; outgoing?: Point };
const copy = <T>(value:T):T => structuredClone(value);
export function constrainAngle(origin:Point, point:Point):Point {
  const dx=point.x-origin.x,dy=point.y-origin.y,length=Math.hypot(dx,dy);
  const angle=Math.round(Math.atan2(dy,dx)/(Math.PI/12))*(Math.PI/12);
  return {x:origin.x+Math.cos(angle)*length,y:origin.y+Math.sin(angle)*length};
}
export function pathAnchors(d:string, reverse=false):PenAnchor[] {
  const commands=editablePath(d);
  if(commands.filter(c=>c.type===2).length!==1||commands.some(c=>![2,16,32].includes(c.type)))
    throw new Error('Resume a single open line/Bézier path. Other paths remain editable in SVG source.');
  const anchors:PenAnchor[]=[];
  for(const c of commands){
    const anchor:PenAnchor={point:{x:c.x!,y:c.y!}};
    if(c.type===32){anchors.at(-1)!.outgoing={x:c.x1!,y:c.y1!};anchor.incoming={x:c.x2!,y:c.y2!};}
    anchors.push(anchor);
  }
  if(anchors.length<2)throw new Error('Resume a path with at least two anchors.');
  return reverse?anchors.reverse().map(a=>({point:a.point,incoming:a.outgoing,outgoing:a.incoming})):anchors;
}
export class PenDraft {
  anchors:PenAnchor[];
  past:PenAnchor[][]=[]; future:PenAnchor[][]=[];
  pending:PenAnchor[]|null=null;
  constructor(anchors:PenAnchor[]=[],public reversed=false){this.anchors=copy(anchors);}
  begin(point:Point){this.pending=copy(this.anchors);this.anchors.push({point:{x:point.x,y:point.y}});}
  drag(point:Point, shift=false, broken=false){
    const a=this.anchors.at(-1);if(!a||!this.pending)return;
    const p=shift?constrainAngle(a.point,point):point;
    a.outgoing={x:p.x,y:p.y};
    a.incoming=broken?undefined:{x:2*a.point.x-p.x,y:2*a.point.y-p.y};
  }
  commit(){if(this.pending){this.past.push(this.pending);this.pending=null;this.future=[];}}
  cancelDrag(){if(this.pending){this.anchors=this.pending;this.pending=null;}}
  undo(){if(this.pending){this.cancelDrag();return;}const state=this.past.pop();if(!state)return;this.future.push(copy(this.anchors));this.anchors=state;}
  redo(){const state=this.future.pop();if(!state)return;this.past.push(copy(this.anchors));this.anchors=state;}
  pathData(closed=false, preview?:Point):string {
    let anchors:PenAnchor[]=preview?[...this.anchors,{point:preview}]:this.anchors;
    // Draft backwards when extending a start, but preserve the SVG's original direction.
    if(this.reversed)anchors=[...anchors].reverse().map(a=>({point:a.point,incoming:a.outgoing,outgoing:a.incoming}));
    if(!anchors.length)return '';
    const first=anchors[0],commands:PathCommand[]=[{type:2,relative:false,...first.point}];
    const segment=(a:PenAnchor,b:PenAnchor)=>commands.push(a.outgoing||b.incoming?
      {type:32,relative:false,x1:(a.outgoing||a.point).x,y1:(a.outgoing||a.point).y,x2:(b.incoming||b.point).x,y2:(b.incoming||b.point).y,...b.point}:
      {type:16,relative:false,...b.point});
    for(let i=1;i<anchors.length;i++)segment(anchors[i-1],anchors[i]);
    if(closed&&anchors.length>1){if(anchors.at(-1)!.outgoing||first.incoming)segment(anchors.at(-1)!,first);commands.push({type:1});}
    return encodePath(commands);
  }
}
