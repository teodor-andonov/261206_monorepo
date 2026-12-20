import {type V,type Quad,plus,minus,scale,dot} from './geometry.ts';
import {input,literal} from './study.ts';
import type {Operation} from './model.ts';
import type {Parts,Piece} from './study-assembly.ts';

export type Flatness={kind:'flatness';panels:Parts;measurements:Map<string,number|null>};
export type Assessment={kind:'assessment';flatness:Flatness;cutoff:number;flagged:Set<string>;unavailable:number};
type Assembly={kind:'studyAssembly';pieces:Piece[]};
export type ReviewView={kind:'studyView';title:string;camera:'front'|'axon';color:'material'|'type'|'flatness';members:boolean;assembly:Assembly;assessment:Assessment};
export type Placement={kind:'viewPlacement';view:ReviewView;viewName:string;x:number;y:number;w:number;h:number};
export type ReviewPage={kind:'studyPage';placements:{name:string;value:Placement}[];assessment:Assessment;assessmentName:string;title:string;note:string};
export type ReviewValue=Flatness|Assessment|Assembly|ReviewView|Placement|ReviewPage;

// Covariance of centred corners; Jacobi rotations find its least-variance axis.
// The covariance is in model metres²; report residual distances in millimetres.
export function cornerFlatness(q:Quad):number|null{
  const origin=scale(q.reduce((a,b)=>plus(a,b),[0,0,0] as V),.25);
  const vertices=q.map(p=>minus(p,origin));
  const cov=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>vertices.reduce((sum,v)=>sum+v[i]*v[j],0)));
  const trace=cov[0][0]+cov[1][1]+cov[2][2];
  if(!Number.isFinite(trace)||trace<1e-20)return null;
  const vectors:number[][]=[[1,0,0],[0,1,0],[0,0,1]];
  for(let i=0;i<18;i++){
    let p=0,r=1;
    for(const [a,b] of [[0,2],[1,2]])if(Math.abs(cov[a][b])>Math.abs(cov[p][r])){p=a;r=b;}
    const cross=cov[p][r];if(Math.abs(cross)<trace*1e-14)break;
    const a=cov[p][p],b=cov[r][r],theta=.5*Math.atan2(2*cross,b-a),c=Math.cos(theta),s=Math.sin(theta);
    cov[p][p]=c*c*a-2*c*s*cross+s*s*b;cov[r][r]=s*s*a+2*c*s*cross+c*c*b;cov[p][r]=cov[r][p]=0;
    for(let j=0;j<3;j++){
      if(j!==p&&j!==r){
        const v=cov[j][p],w=cov[j][r];cov[j][p]=cov[p][j]=c*v-s*w;cov[j][r]=cov[r][j]=s*v+c*w;
      }
      const x=vectors[j][p],y=vectors[j][r];vectors[j][p]=c*x-s*y;vectors[j][r]=s*x+c*y;
    }
  }
  const [lo,mid]=[0,1,2].sort((a,b)=>cov[a][a]-cov[b][b]);
  if(cov[mid][mid]<trace*1e-12)return null;
  const normal=vectors.map(row=>row[lo]) as V;
  return Math.max(...vertices.map(p=>Math.abs(dot(p,normal))))*1000;
}
export const reviewOps:Record<string,Operation>={
  assemble:{label:'Collect façade parts',result:'studyAssembly',group:'Façade',inputs:[input('First parts','studyParts'),input('Second parts','studyParts')],
    extra:input('Parts','studyParts'),evaluate:a=>{
      const seen=new Set<string>();
      return {kind:'studyAssembly',pieces:[...new Set(a as Parts[])].flatMap(p=>p.pieces.filter(piece=>{
        if(piece.role!=='fin')return true;
        const key=p.gridName+'|'+piece.id;
        if(seen.has(key))return false;seen.add(key);return true;
      }))};
    }},
  measureFlatness:{label:'Measure glazing flatness',result:'flatness',group:'Façade',inputs:[input('Panel parts','studyParts')],
    evaluate:([value])=>{
      const panels=value as Parts;
      return {kind:'flatness',panels,measurements:new Map(panels.pieces.filter(p=>p.role==='glazed').map(p=>[p.source,cornerFlatness(p.quads[0])]))};
    }},
  assessFlatness:{label:'Assess glazing flatness',result:'assessment',group:'Façade',inputs:[input('Measurements','flatness'),literal('Cutoff (mm)',5)],
    evaluate:([v,c])=>{
      const flatness=v as Flatness,cutoff=c as number;
      if(cutoff<0)throw Error('The cutoff cannot be negative.');
      const values=[...flatness.measurements],flagged=new Set(values.filter(([,n])=>n!==null&&n>cutoff).map(([id])=>id));
      return {kind:'assessment',flatness,cutoff,flagged,unavailable:values.filter(([,n])=>n===null).length};
    }},
  studyView:{label:'Façade review view',result:'studyView',group:'Façade',
    inputs:[input('Assembly','studyAssembly'),input('Assessment','assessment'),literal('Title','View'),literal('Camera','front'),literal('Colors','material'),literal('Show members (0 or 1)',1)],
    evaluate:([a,b,title,camera,color,members])=>{
      if(camera!=='axon'&&camera!=='front')throw Error('Camera must be axon or front.');
      if(color!=='material'&&color!=='type'&&color!=='flatness')throw Error('Use material, type or flatness colors.');
      if(members!==0&&members!==1)throw Error('Show members must be 0 or 1.');
      return {kind:'studyView',title:title as string,camera,color,members:Boolean(members),assembly:a as Assembly,assessment:b as Assessment};
    }},
  viewPlacement:{label:'Place a view on the page',result:'viewPlacement',group:'Façade',
    inputs:[input('View','studyView'),literal('Left',.04),literal('Top',.06),literal('Width',.45),literal('Height',.42)],
    evaluate:([v,a,b,c,d],refs)=>{
      const [x,y,w,h]=[a,b,c,d] as number[];
      if(x<0||y<0||w<=0||h<=0||x+w>1.00001||y+h>1.00001)throw Error('Keep the placement inside the page (0 to 1).');
      return {kind:'viewPlacement',view:v as ReviewView,viewName:refs[0]!,x,y,w,h};
    }},
  reviewPage:{label:'Façade review page',result:'studyPage',group:'Façade',
    inputs:[input('Assembly placement','viewPlacement'),input('Panel placement','viewPlacement'),input('Flatness placement','viewPlacement'),input('Assessment','assessment'),literal('Title','Guide-driven façade'),literal('Note','Synthetic study')],
    evaluate:([a,b,c,assessment,title,note],r)=>({kind:'studyPage',placements:[a,b,c].map((v,i)=>({name:r[i]!,value:v as Placement})),assessment:assessment as Assessment,assessmentName:r[3]!,title:title as string,note:note as string})}
};
export function reviewColor(v:ReviewView,p:Piece):number|undefined{
  if(p.role!=='glazed'&&p.role!=='opaque')return undefined;
  if(v.color==='type')return p.role==='opaque'?0xc59c64:0x78abc9;
  if(v.color==='flatness'){
    if(p.role==='opaque')return 0x9198a3;
    const a=v.assessment;
    if(a.flatness.measurements.get(p.source)==null)return 0xaf85c7;
    return a.flagged.has(p.source)?0xe47745:0x4e9e95;
  }
  return undefined;
}
