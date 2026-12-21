import {type Quad,type V,plus,minus,scale,dot,length,unit} from './geometry.ts';
import {type Edge,type Vertex,type StudyGrid,input,literal,onLoft} from './study.ts';
import type {Operation} from './model.ts';

export type MemberSet={kind:'faceSet'|'edgeSet';grid:StudyGrid;gridName:string;ids:string[];missing:string[];rule?:string};
export type Role='glazed'|'opaque'|'mullion'|'transom'|'fin'|'cap';
export type Piece={id:string;role:Role;source:string;quads:Quad[]};
export type Parts={kind:'studyParts';grid:StudyGrid;gridName:string;pieces:Piece[]};
export type AssemblyValue=MemberSet|Parts;
export const finish:Record<Role,number>={glazed:0x89b6c6,opaque:0xd5c6a8,mullion:0x425165,transom:0x546276,fin:0xb4602d,cap:0x353c48};
const requireName=(name:string|undefined)=>{if(!name)throw Error('Use a named grid input.');return name;};
function selected(kind:MemberSet['kind'],grid:StudyGrid,gridName:string,ids:string[]):MemberSet{
  const keys=new Set(kind==='faceSet'?grid.faces.map(x=>x.id):grid.edges.filter(x=>x.axis==='vertical').map(x=>x.id));
  return {kind,grid,gridName,ids:[...new Set(ids)].filter(id=>keys.has(id)),missing:[...new Set(ids)].filter(id=>!keys.has(id))};
}
function pieces(grid:StudyGrid,gridName:string,pieces:Piece[]):Parts{return {kind:'studyParts',grid,gridName,pieces};}
function panel(q:Quad):Quad{
  const center=scale(q.reduce((a,b)=>plus(a,b),[0,0,0] as V),.25);
  return q.map(p=>plus(center,scale(minus(p,center),.992))) as Quad;
}
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Station frames belong to the loft, not world X/Z. Adjacent runs share their endpoint sections.
function station(g:StudyGrid,p:Vertex){
  const u=g.bays.find(b=>b.name===p.guides[0])!.at,v=g.divisions.find(d=>d.name===p.guides[1])!.at;
  const up=unit(minus(onLoft(g.loft,u,1),onLoft(g.loft,u,0)));
  const tangent=unit(minus(onLoft(g.loft,Math.min(1,u+.0001),v),onLoft(g.loft,Math.max(0,u-.0001),v)));
  const out=unit(cross(tangent,up));
  return {up,out,side:unit(cross(up,out)),railUp:unit(cross(out,tangent))};
}
function section(p:V,across:V,normal:V,half:number,lo:number,hi:number):Quad{
  return [[-half,lo],[half,lo],[half,hi],[-half,hi]].map(([u,v])=>plus(p,plus(scale(across,u),scale(normal,v)))) as Quad;
}
function sweep(sections:Quad[]):Quad[]{
  const q:Quad[]=[sections[0]];
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],b=sections[i];
    for(let j=0;j<4;j++){const k=(j+1)%4;q.push([a[j],b[j],b[k],a[k]]);}
  }
  q.push(sections.at(-1)!);
  return q;
}
function frame(g:StudyGrid,e:Edge,w:number):Piece{
  const mullion=e.axis==='vertical',a=station(g,e.a),b=station(g,e.b);
  const dir=unit(minus(e.b.point,e.a.point)),span=length(minus(e.b.point,e.a.point));
  // Vertical mullions run through; rails fit between their side faces.
  const trim=(side:V)=>mullion?0:Math.min(span*.42,w/(2*Math.max(.1,Math.abs(dot(dir,side)))));
  const role=mullion?'mullion':'transom';
  const quads=sweep([
    section(plus(e.a.point,scale(dir,trim(a.side))),mullion?a.side:a.railUp,a.out,w/2,-w*1.1,w*.45),
    section(plus(e.b.point,scale(dir,-trim(b.side))),mullion?b.side:b.railUp,b.out,w/2,-w*1.1,w*.45)
  ]);
  return {id:role+'/'+e.id,role,source:e.id,quads};
}
function fin(g:StudyGrid,e:Edge,d:number):Piece{
  const quads=sweep([e.a,e.b].map(p=>{
    const {side,out}=station(g,p);
    return section(p.point,side,out,.016,.012,.012+d);
  }));
  return {id:'fin/'+e.id,role:'fin',source:e.id,quads};
}
// Small directional tint makes profile faces legible in the unlit preview and the sheet.
export function memberColor(role:Role,q:Quad):number{
  if(role==='glazed'||role==='opaque')return finish[role];
  const normal=unit(cross(minus(q[1],q[0]),minus(q[3],q[0])));
  const light=.77+.38*Math.abs(dot(normal,unit([.35,.83,.44])));
  return [16,8,0].reduce((color,shift)=>color|(Math.min(255,Math.round(((finish[role]>>shift)&255)*light))<<shift),0);
}
function width(n:number){if(n<=0||n>2)throw Error('Detail size must be greater than 0 and at most 2 metres.');return n;}
export const assemblyOps:Record<string,Operation>={
  opaqueFaces:{label:'Opaque face assignments',result:'faceSet',group:'Façade',inputs:[input('Grid','studyGrid')],extra:literal('Face reference',''),
    evaluate:([g,...ids],[name])=>selected('faceSet',g as StudyGrid,requireName(name),ids as string[])},
  pickEdges:{label:'Picked fin edges',result:'edgeSet',group:'Façade',inputs:[input('Grid','studyGrid')],extra:literal('Edge reference',''),
    evaluate:([g,...ids],[name])=>selected('edgeSet',g as StudyGrid,requireName(name),ids as string[])},
  edgeRule:{label:'Rule-based fin edges',result:'edgeSet',group:'Façade',inputs:[input('Grid','studyGrid'),literal('Rule','none')],
    evaluate:([value,rule],[name])=>{
      const g=value as StudyGrid;
      if(rule!=='none'&&rule!=='primary'&&rule!=='all')throw Error('Use none, primary or all for the vertical edge rule.');
      const ids=g.edges.filter(e=>e.axis==='vertical'&&(rule==='all'||rule==='primary'&&e.primary)).map(e=>e.id);
      return {...selected('edgeSet',g,requireName(name),ids),rule};
    }},
  glazing:{label:'Glazed and opaque panels',result:'studyParts',group:'Façade',inputs:[input('Opaque assignments','faceSet')],
    evaluate:([v])=>{
      const s=v as MemberSet,on=new Set(s.ids);
      return pieces(s.grid,s.gridName,s.grid.faces.map(f=>{
        const role=on.has(f.id)?'opaque':'glazed';
        return {id:'panel/'+f.id,role,source:f.id,quads:[panel(f.corners)]};
      }));
    }},
  framing:{label:'Mullions and transoms',result:'studyParts',group:'Façade',inputs:[input('Grid','studyGrid'),literal('Member width',.045)],
    evaluate:([value,w],[name])=>{
      const g=value as StudyGrid,d=width(w as number);
      return pieces(g,requireName(name),g.edges.map(e=>frame(g,e,d)));
    }},
  fins:{label:'Fins along edges',result:'studyParts',group:'Façade',inputs:[input('Edges','edgeSet'),literal('Fin depth',.24)],
    evaluate:([value,depth])=>{
      const s=value as MemberSet,d=width(depth as number),ids=new Set(s.ids);
      return pieces(s.grid,s.gridName,s.grid.edges.filter(e=>ids.has(e.id)).map(e=>fin(s.grid,e,d)));
    }},
  capping:{label:'Continuous top capping',result:'studyParts',group:'Façade',inputs:[input('Grid','studyGrid'),literal('Cap width',.12)],
    evaluate:([value,w],[name])=>{
      const g=value as StudyGrid,d=width(w as number),start=g.bays[0],end=g.bays.at(-1)!;
      const top=g.divisions.at(-1)!;
      const quads=sweep(g.bays.map(b=>{
        const point=onLoft(g.loft,b.at,top.at),{railUp,out}=station(g,{id:'',point,guides:[b.name,top.name]});
        // Seat the cap over the head frame. Its centerline follows the actual panel head.
        return section(plus(point,scale(railUp,d*.17)),out,railUp,d/2,-d*.15,d*.15);
      }));
      return pieces(g,requireName(name),[{id:'cap/top',role:'cap',source:'top/'+start.name+'/'+end.name,quads}]);
    }}
};
