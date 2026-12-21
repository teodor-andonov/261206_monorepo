"use strict";
// Ribbon Surfaces v0.1.0. All geometry inputs are loops of sampled ribbons.
// Benchmarks supply synthetic ground-truth boundary samples only; the
// reconstruction API has no reference-surface argument.
const RS=(()=>{
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),len=a=>Math.hypot(...a),dist=(a,b)=>len(sub(a,b)),unit=a=>mul(a,1/(len(a)||1)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mix=(a,b,t)=>add(mul(a,1-t),mul(b,t)),avg=a=>mul(a.reduce(add,a[0].map(()=>0)),1/a.length),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),key=(a,b)=>a<b?a+":"+b:b+":"+a,area=p=>p.reduce((s,a,i)=>s+a[0]*p[(i+1)%p.length][1]-a[1]*p[(i+1)%p.length][0],0)/2;
function solve(A,b){A=A.map((r,i)=>[...r,b[i]]);const n=b.length;for(let i=0;i<n;i++){let j=i;for(let k=i+1;k<n;k++)if(Math.abs(A[k][i])>Math.abs(A[j][i]))j=k;[A[i],A[j]]=[A[j],A[i]];if(Math.abs(A[i][i])<1e-10)return null;let v=A[i][i];for(let k=i;k<=n;k++)A[i][k]/=v;for(let j=0;j<n;j++)if(j!==i){v=A[j][i];for(let k=i;k<=n;k++)A[j][k]-=v*A[i][k];}}return A.map(r=>r[n]);}
function triDist(p,a,b,c){const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);if(d1<=0&&d2<=0)return dist(p,a);const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);if(d3>=0&&d4<=d3)return dist(p,b);const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0)return dist(p,add(a,mul(ab,d1/(d1-d3))));const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);if(d6>=0&&d5<=d6)return dist(p,c);const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0)return dist(p,add(a,mul(ac,d2/(d2-d6))));const va=d3*d6-d5*d4;if(va<=0&&d4-d3>=0&&d5-d6>=0)return dist(p,mix(b,c,(d4-d3)/(d4-d3+d5-d6)));const norm=cross(ab,ac);return len(norm)<1e-12?Math.min(dist(p,a),dist(p,b),dist(p,c)):Math.abs(dot(ap,unit(norm)));}
function distanceTree(models){
 const triangles=[];for(const m of models)for(const f of m.faces){
  const p=f.map(i=>m.v[i]);if(p.some(q=>!q||q.some(x=>!Number.isFinite(x))))continue;
  const lo=[0,1,2].map(k=>Math.min(...p.map(q=>q[k]))),hi=[0,1,2].map(k=>Math.max(...p.map(q=>q[k])));
  triangles.push({p,lo,hi,center:mul(add(lo,hi),.5)});
 }
 function build(t){
  const lo=[0,1,2].map(k=>Math.min(...t.map(x=>x.lo[k]))),hi=[0,1,2].map(k=>Math.max(...t.map(x=>x.hi[k]))),span=sub(hi,lo);
  if(t.length<=12)return {lo,hi,t};
  const axis=span.indexOf(Math.max(...span));t.sort((a,b)=>a.center[axis]-b.center[axis]);const mid=Math.floor(t.length/2);return {lo,hi,children:[build(t.slice(0,mid)),build(t.slice(mid))]};
 }
 if(!triangles.length)throw Error("Empty surface mesh");
 const root=build(triangles),lower=(p,b)=>p.reduce((s,x,i)=>s+Math.max(0,b.lo[i]-x,x-b.hi[i])**2,0);
 const segmentDistance=(p,a,b)=>{const d=sub(b,a),l=dot(d,d),t=l?Math.max(0,Math.min(1,dot(sub(p,a),d)/l)):0;return dist(p,add(a,mul(d,t)));};
 return p=>{let best=Infinity;function visit(node){if(lower(p,node)>=best*best)return;
   if(node.t){for(const {p:[a,b,c]} of node.t){let d=triDist(p,a,b,c);if(!Number.isFinite(d)||len(cross(sub(b,a),sub(c,a)))<1e-14)d=Math.min(segmentDistance(p,a,b),segmentDistance(p,b,c),segmentDistance(p,c,a));best=Math.min(best,d);}return;}
   const [a,b]=node.children;if(lower(p,a)<=lower(p,b)){visit(a);visit(b);}else{visit(b);visit(a);}
  }visit(root);return best;};
}

function rms(a){return Math.sqrt(a.reduce((s,v)=>s+v*v,0)/Math.max(1,a.length));}
function angle(a,b){return Math.acos(clamp(Math.abs(dot(unit(a),unit(b))),-1,1))*180/Math.PI;}
function scaleOf(p){return Math.hypot(...p[0].map((_,i)=>Math.max(...p.map(q=>q[i]))-Math.min(...p.map(q=>q[i]))))||1;}
function inside(p,loop){let yes=false;for(let i=0,j=loop.length-1;i<loop.length;j=i++){const a=loop[i],b=loop[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
function segmentFoot(p,a,b){const v=sub(b,a),t=clamp(dot(sub(p,a),v)/(dot(v,v)||1)),q=mix(a,b,t);return {t,q,d:dist(p,q)};}
function crossing(a,b,c,d){return orient(a,b,c)*orient(a,b,d)<-1e-18&&orient(c,d,a)*orient(c,d,b)<-1e-18;}
function frameFor(loops){
 const outer=loops[0].flatMap(e=>e.p.slice(0,-1)),origin=avg(outer),scale=scaleOf(outer),p=outer.map(q=>mul(sub(q,origin),1/scale));let n=[0,0,0];
 for(let i=0;i<p.length;i++)n=add(n,cross(p[i],p[(i+1)%p.length]));n=unit(n);
 if(len(n)<.5)throw Error("Boundary has no stable projected normal");
 const normal=avg(loops[0].flatMap(e=>e.n));if(dot(n,normal)<0)n=mul(n,-1);
 const ref=Math.abs(n[0])<.8?[1,0,0]:[0,1,0],u=unit(cross(ref,n)),v=cross(n,u);
 return {origin,scale,u,v,n,local:p=>{const q=mul(sub(p,origin),1/scale);return [dot(q,u),dot(q,v),dot(q,n)];},world:(x,y,z)=>add(origin,mul(add(add(mul(u,x),mul(v,y)),mul(n,z)),scale)),normal:(x,y)=>unit(add(add(mul(u,-x),mul(v,-y)),n))};
}
function chart(loops,frame=frameFor(loops)){
 const P=[],Z=[],N=[],rings=[],E=[],membership=[];
 for(const loop of loops){const ring=[];for(const e of loop){const ids=[],edge=E.length;for(let i=0;i<e.p.length-1;i++){const q=frame.local(e.p[i]);if(!q.every(Number.isFinite))throw Error("Nonfinite ribbon");ids.push(P.length);ring.push(P.length);P.push(q.slice(0,2));Z.push(q[2]);N.push(unit(e.n[i]));membership.push([{edge,s:i/(e.p.length-1)}]);}E.push({ids,loop:rings.length});}
  let k=0;for(const e of loop){const id=E.length-loop.length+k,ed=E[id],next=E[E.length-loop.length+(k+1)%loop.length].ids[0];ed.ids.push(next);membership[next].push({edge:id,s:1});k++;}rings.push(ring);}
 const paths=rings.map(r=>r.map(i=>P[i]));
 // Graph-chart validation: distinct projected segments, nonoverlapping loops.
 const segs=rings.flatMap((r,li)=>r.map((a,i)=>({a,b:r[(i+1)%r.length],li})));
 for(let i=0;i<segs.length;i++){const a=segs[i];if(dist(P[a.a],P[a.b])<1e-8)throw Error("Projection collapses a boundary segment");for(let j=i+1;j<segs.length;j++){const b=segs[j];if([a.a,a.b].some(x=>x===b.a||x===b.b))continue;if(crossing(P[a.a],P[a.b],P[b.a],P[b.b]))throw Error("Projected loops intersect; a single graph chart is insufficient");}}
 if(paths.slice(1).some(p=>!inside(p[0],paths[0])))throw Error("Hole lies outside projected outer loop");
 if(N.some(n=>dot(n,frame.n)<.025))throw Error("Ribbon tangent plane becomes vertical in derived graph chart");
 const slopes=N.map(n=>[-dot(n,frame.u)/dot(n,frame.n),-dot(n,frame.v)/dot(n,frame.n)]);
 return {frame,P,Z,N,rings,E,membership,paths,slopes,segments:segs};
}
// Constrained Delaunay-like triangulation via incremental Delaunay and
// recovering every boundary segment with legal edge flips. Exact polygon
// coverage is checked, including holes; invalid domains are reported.
function triangulate(paths,res=18){
 const P=paths.flat().map(p=>p.slice()),nb=P.length,rings=[];let off=0;for(const p of paths){rings.push(p.map((_,i)=>off+i));off+=p.length;}
 const segments=rings.flatMap(r=>r.map((a,i)=>[a,r[(i+1)%r.length]]));
 const lo=[0,1].map(k=>Math.min(...P.map(p=>p[k]))),hi=[0,1].map(k=>Math.max(...P.map(p=>p[k]))),span=Math.max(...sub(hi,lo)),step=span/res;
 const inDomain=p=>inside(p,paths[0])&&!paths.slice(1).some(r=>inside(p,r));
 for(let j=0,y=lo[1]+step*.5;y<hi[1];y+=step*.866,j++)for(let x=lo[0]+step*(j%2?.75:.25);x<hi[0];x+=step){const p=[x,y];if(inDomain(p)&&segments.every(([a,b])=>segmentFoot(p,P[a],P[b]).d>step*.28))P.push(p);}
 const count=P.length,c=mix(lo,hi,.5),R=span*16||16;
 P.push(add(c,[-R,-R]),add(c,[R,-R]),add(c,[0,R]));
 let T=[[count,count+1,count+2]];
 function ccw(t){return orient(...t.map(i=>P[i]))>0?t:[t[0],t[2],t[1]];}
 function inc(t,q){const [a,b,c]=t.map(i=>sub(P[i],q)),aa=dot(a,a),bb=dot(b,b),cc=dot(c,c);return aa*(b[0]*c[1]-b[1]*c[0])-bb*(a[0]*c[1]-a[1]*c[0])+cc*(a[0]*b[1]-a[1]*b[0])>1e-13*Math.max(1,span**4);}
 for(let i=0;i<count;i++){const bad=new Set(),edges=new Map();for(let j=0;j<T.length;j++)if(inc(T[j],P[i])){bad.add(j);for(let k=0;k<3;k++){const a=T[j][k],b=T[j][(k+1)%3],s=key(a,b);if(edges.has(s))edges.delete(s);else edges.set(s,[a,b]);}}
  if(!bad.size)throw Error("Delaunay point insertion failed");
  T=T.filter((_,j)=>!bad.has(j));for(const [a,b] of edges.values())if(Math.abs(orient(P[a],P[b],P[i]))>1e-15)T.push(ccw([a,b,i]));
 }
 T=T.filter(t=>t.every(i=>i<count));P.length=count;
 function edgeMap(){const m=new Map();T.forEach((t,j)=>{for(let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3],c=t[(k+2)%3],s=key(a,b);if(!m.has(s))m.set(s,[]);m.get(s).push({j,a,b,c});}});return m;}
 const locked=new Set();
 for(const [a,b] of segments){const target=key(a,b);let ok=false;
  for(let k=0;k<Math.max(80,T.length);k++){const map=edgeMap();if(map.has(target)){ok=true;break;}
   let flip=false;for(const [s,pair] of map){if(pair.length!==2||locked.has(s))continue;const [x,y]=pair;if(!crossing(P[a],P[b],P[x.a],P[x.b]))continue;const u=x.c,v=y.c;
    if(map.has(key(u,v))||!crossing(P[x.a],P[x.b],P[u],P[v]))continue;
    // Prefer flips that eliminate a crossing, not another crossed diagonal.
    if(crossing(P[a],P[b],P[u],P[v]))continue;
    T[x.j]=ccw([u,v,x.a]);T[y.j]=ccw([v,u,x.b]);flip=true;break;
   }
   if(!flip){for(const [s,pair] of map){if(pair.length!==2||locked.has(s))continue;const [x,y]=pair;if(!crossing(P[a],P[b],P[x.a],P[x.b]))continue;if(map.has(key(x.c,y.c))||!crossing(P[x.a],P[x.b],P[x.c],P[y.c]))continue;T[x.j]=ccw([x.c,y.c,x.a]);T[y.j]=ccw([y.c,x.c,x.b]);flip=true;break;}}
   if(!flip)break;
  }
  if(!ok)throw Error("Boundary constraint recovery failed");locked.add(target);
 }
 T=T.filter(t=>inDomain(avg(t.map(i=>P[i]))));
 const measured=T.reduce((s,t)=>s+Math.abs(orient(...t.map(i=>P[i])))/2,0),expected=Math.abs(area(paths[0]))-paths.slice(1).reduce((s,p)=>s+Math.abs(area(p)),0),map=edgeMap();
 if(Math.abs(measured-expected)>Math.max(1e-8,expected*1e-6)||segments.some(([a,b])=>map.get(key(a,b))?.length!==1))throw Error("Triangulation coverage/boundary check failed");
 const adj=P.map(()=>new Set());for(const t of T)for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3];adj[a].add(b);adj[b].add(a);}
 return {p:P,faces:T,nb,adj:adj.map(s=>[...s]),rings,coverage:measured/expected};
}
function edgeFoot(C,p,e){
 const ids=C.E[e].ids;let best=null;
 for(let i=0;i<ids.length-1;i++){const a=ids[i],b=ids[i+1],f=segmentFoot(p,C.P[a],C.P[b]);if(best&&f.d>=best.d)continue;
  const t=f.t,d=sub(C.P[b],C.P[a]),za=C.Z[a],zb=C.Z[b],ma=dot(C.slopes[a],d),mb=dot(C.slopes[b],d),g=mix(C.slopes[a],C.slopes[b],t);
  const z=(2*t**3-3*t*t+1)*za+(t**3-2*t*t+t)*ma+(-2*t**3+3*t*t)*zb+(t**3-t*t)*mb;
  best={...f,edge:e,s:(i+t)/(ids.length-1),z,g,h:z+dot(g,sub(p,f.q))};
 }
 return best;
}
function edgeFields(C,p){return C.E.map((_,i)=>edgeFoot(C,p,i)).sort((a,b)=>a.d-b.d);}
function ribbonBlend(C,p,local=false){
 const f=edgeFields(C,p),d=f[0].d;if(d<1e-10)return f[0].z;
 let z=0,w=0;for(const q of f){const ratio=d/Math.max(d,q.d),weight=local?(ratio<=.45?0:((ratio-.45)/.55)**3):ratio**4;z+=weight*q.h;w+=weight;}
 return z/(w||1);
}
function eigen(A){const n=A.length,V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));
 for(let sweep=0;sweep<70;sweep++){let max=0;for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){const b=A[p][q];max=Math.max(max,Math.abs(b));if(Math.abs(b)<1e-15)continue;const t=.5*Math.atan2(2*b,A[q][q]-A[p][p]),c=Math.cos(t),s=Math.sin(t),a=A[p][p],d=A[q][q];for(let i=0;i<n;i++)if(i!==p&&i!==q){const x=A[i][p],y=A[i][q];A[i][p]=A[p][i]=c*x-s*y;A[i][q]=A[q][i]=s*x+c*y;}A[p][p]=c*c*a-2*s*c*b+s*s*d;A[q][q]=s*s*a+2*s*c*b+c*c*d;A[p][q]=A[q][p]=0;for(let i=0;i<n;i++){const x=V[i][p],y=V[i][q];V[i][p]=c*x-s*y;V[i][q]=s*x+c*y;}}if(max<1e-13)break;}
 const ids=Array.from({length:n},(_,i)=>i).sort((a,b)=>A[a][a]-A[b][b]);return {c:V.map(r=>r[ids[0]]),values:ids.map(i=>A[i][i])};
}
function implicitFit(C,maxDegree=4,positionsOnly=false){
 const pts=C.P.map((p,i)=>[...p,C.Z[i]]),normals=C.N.map(n=>[dot(n,C.frame.u),dot(n,C.frame.v),dot(n,C.frame.n)]);
 for(let degree=1;degree<=maxDegree;degree++){const exps=[];for(let d=0;d<=degree;d++)for(let i=0;i<=d;i++)for(let j=0;j<=d-i;j++)exps.push([i,j,d-i-j]);
  const n=exps.length,feature=(p,a=-1)=>exps.map(e=>{if(a>=0&&!e[a])return 0;let v=a<0?1:e[a];for(let k=0;k<3;k++)v*=p[k]**(e[k]-(k===a?1:0));return v;}),A=Array.from({length:n},()=>Array(n).fill(0));
  const row=(r,w)=>{for(let i=0;i<n;i++)for(let j=i;j<n;j++){A[i][j]+=w*r[i]*r[j];if(i!==j)A[j][i]=A[i][j];}};
  for(let i=0;i<pts.length;i++){const p=pts[i],N=normals[i],D=[0,1,2].map(a=>feature(p,a));row(feature(p),1/pts.length);const a=unit(cross(Math.abs(N[0])<.8?[1,0,0]:[0,1,0],N)),b=cross(N,a);
   if(!positionsOnly)for(const t of [a,b])row(D[0].map((_,k)=>t[0]*D[0][k]+t[1]*D[1][k]+t[2]*D[2][k]),.06/pts.length);}
  const {c,values}=eigen(A),F=p=>dot(feature(p),c),grad=p=>[0,1,2].map(i=>dot(feature(p,i),c));
  const error=Math.max(...pts.map(p=>Math.abs(F(p))/Math.max(1e-12,len(grad(p))))),normalError=Math.max(...pts.map((p,i)=>angle(grad(p),normals[i])));
  const unique=values[1]>Math.max(1e-11,Math.max(1e-12,values.at(-1))*1e-8,Math.max(0,values[0])*8);
  if(!unique||error>2e-5||(!positionsOnly&&normalError>0.5))continue;
  function height(x,y){
   let z=ribbonBlend(C,[x,y]);for(let k=0;k<45;k++){const p=[x,y,z],f=F(p),g=grad(p);if(Math.abs(f)/Math.max(len(g),1e-12)<1e-10&&Math.abs(g[2])>1e-8)return z;if(Math.abs(g[2])<1e-10)return NaN;let step=clamp(f/g[2],-.2,.2),ok=false;
    for(let j=0;j<15;j++){if(Math.abs(F([x,y,z-step]))<Math.abs(f)){z-=step;ok=true;break;}step*=.5;}if(!ok)return NaN;}
   return NaN;
  }
  return {height,degree,error,normalError,grad};
 }
 return null;
}
function bary(p,a,b,c){const d=orient(a,b,c);return [orient(p,b,c)/d,orient(a,p,c)/d,orient(a,b,p)/d];}
function locate(M,p){let best=null,score=-Infinity;for(const f of M.faces){const w=bary(p,...f.map(i=>M.p[i])),s=Math.min(...w);if(s>=-1e-9)return {f,w};if(s>score){score=s;best={f,w};}}if(score>=-2e-6)return best;return null;}
function interpolate(M,p,values){const q=locate(M,p);return q?q.f.reduce((s,i,k)=>s+q.w[k]*values[i],0):NaN;}
const METHODS=[
{id:"boundary",name:"A · Boundary only",description:"Recover a unique compatible polynomial from control-point boundary curves; otherwise use a position-only thin-plate height field. Constrained projected triangulation covers convex, concave and multiply connected domains. Cut consistency is not required."},
{id:"derived",name:"A2 · Derived tangency",description:"Infer endpoint transverse directions from adjacent curve tangents, orient them consistently as tangent planes, then interpolate across each edge. Fit the same implicit and Hermite fields using these automatic constraints. No manual ribbon handles or supplied reference normals."},
{id:"subdivision",name:"C · Analytic subdivision",description:"Approximating cell-centre point-normal refinement on curve and polygon cages. Both use the same curvature-aware average, with connectivity appropriate to dimension. Only open curve endpoints are fixed. Experimental; smoothness and exact reproduction are not guaranteed."}];
function hermiteField(C){
 // Subsample only if necessary to bound solve cost. Input is still the
 // derived boundary/ribbon samples, never the reference interior.
 const ids=Array.from({length:C.P.length},(_,i)=>i),step=Math.max(1,Math.ceil(ids.length/150)),I=ids.filter((i)=>i%step===0),P=I.map(i=>C.P[i]),M=P.length,D=3*M+3;
 if(M<3)return null;
 // Multiscale Gaussian with affine tail; derivative interpolation follows
 // the symmetric Hermite kernel Gram matrix.
 const kernel=(dx,dy)=>{let v=0,x=0,y=0,xx=0,xy=0,yy=0;for(const [a,w] of [[12,1],[70,.12]]){const f=w*Math.exp(-a*(dx*dx+dy*dy));v+=f;x-=2*a*dx*f;y-=2*a*dy*f;xx+=(4*a*a*dx*dx-2*a)*f;xy+=4*a*a*dx*dy*f;yy+=(4*a*a*dy*dy-2*a)*f;}return [v,x,y,xx,xy,yy];};
 const A=Array.from({length:D},()=>Array(D).fill(0)),b=Array(D).fill(0);
 for(let i=0;i<M;i++){const p=P[i],idx=I[i];b[3*i]=C.Z[idx];b[3*i+1]=C.slopes[idx][0];b[3*i+2]=C.slopes[idx][1];
  for(let j=0;j<M;j++){const [v,x,y,xx,xy,yy]=kernel(p[0]-P[j][0],p[1]-P[j][1]),block=[[v,-x,-y],[x,-xx,-xy],[y,-xy,-yy]];for(let k=0;k<3;k++)for(let l=0;l<3;l++)A[3*i+k][3*j+l]=block[k][l];}
  const tail=[[1,p[0],p[1]],[0,1,0],[0,0,1]];
  for(let k=0;k<3;k++){A[3*i+k][3*i+k]+=k?.1:1e-4;for(let l=0;l<3;l++)A[3*i+k][3*M+l]=A[3*M+l][3*i+k]=tail[k][l];}
 }
 const c=solve(A,b);if(!c||c.some(x=>!Number.isFinite(x)))return null;
 const height=(x,y)=>{let z=c[3*M]+c[3*M+1]*x+c[3*M+2]*y;for(let i=0;i<M;i++){const [v,dx,dy]=kernel(x-P[i][0],y-P[i][1]);z+=c[3*i]*v-c[3*i+1]*dx-c[3*i+2]*dy;}return z;};
 const slope=(x,y)=>{let u=c[3*M+1],v=c[3*M+2];for(let i=0;i<M;i++){const [,dx,dy,xx,xy,yy]=kernel(x-P[i][0],y-P[i][1]);u+=c[3*i]*dx-c[3*i+1]*xx-c[3*i+2]*xy;v+=c[3*i]*dy-c[3*i+1]*xy-c[3*i+2]*yy;}return [u,v];};
 const error=Math.max(...C.P.map((p,i)=>Math.abs(height(...p)-C.Z[i]))),normalError=Math.max(...C.P.map((p,i)=>angle(C.frame.normal(...slope(...p)),C.N[i])));
 // Reject fits that don't honor the actual sampled ribbon or explode.
 if(error>.003||normalError>12)return null;
 return {height,slope,error,normalError};
}
// The plane orientation for A is derived only from boundary positions.
// Dummy normal values are a chart implementation detail, not constraints.
function positionLoops(loops){
 const outer=loops[0].flatMap(e=>e.p.slice(0,-1)),origin=avg(outer);let n=[0,0,0];
 for(let i=0;i<outer.length;i++)n=add(n,cross(sub(outer[i],origin),sub(outer[(i+1)%outer.length],origin)));n=unit(n);
 if(len(n)<.5)throw Error("No stable boundary plane");
 return loops.map(l=>l.map(e=>({p:e.p.map(p=>p.slice()),n:e.p.map(()=>n.slice())})));
}
// Two incident edge tangents uniquely determine the tangent plane at a
// regular corner. At a straight join use the nearest available direction.
function deriveCorners(controls){
 const out=controlLoops(controls),frame=frameFor(positionLoops(out));
 for(const l of out)for(let i=0;i<l.length;i++){
  const a=l[(i+l.length-1)%l.length],b=l[i],T=edgeTangent(a,1),U=edgeTangent(b,0),v=cross(T,U);
  let n=len(v)>1e-5?unit(v):unit(sub(frame.n,mul(U,dot(frame.n,U))));
  if(len(n)<.5)n=frame.n.slice();if(dot(n,frame.n)<0)n=mul(n,-1);
  for(const [e,j,t] of [[a,a.p.length-1,T],[b,0,U]]){const L=len(sub(e.q[j],e.p[j]))||frame.scale*.12;e.n[j]=n.slice();e.q[j]=add(e.p[j],mul(unit(cross(n,t)),L));}
 }return out;
}
// Derive corner normals of extracted dense ribbons independently.
// One-sided quadratic finite differences reduce sampling-dependent error.
function deriveSampleCorners(loops){
 const base=positionLoops(loops),frame=frameFor(base),out=loops.map(l=>l.map(e=>({p:e.p.map(p=>p.slice()),n:e.n.map(n=>n.slice())})));
 const tangent=(e,end)=>{const p=end?[...e.p].reverse():e.p,a=p[0],b=p[1],c=p[2];let v=sub(b,a);
  if(c){const h=dist(a,b),k=dist(b,c);if(h>1e-10&&k>1e-10)v=add(mul(sub(b,a),(2*h+k)/(h*(h+k))),mul(sub(c,b),-h/(k*(h+k))));}return unit(end?mul(v,-1):v);};
 for(const l of out)for(let i=0;i<l.length;i++){
  const a=l[(i+l.length-1)%l.length],b=l[i],T=tangent(a,true),U=tangent(b,false),v=cross(T,U);let n=len(v)>1e-5?unit(v):unit(sub(frame.n,mul(U,dot(frame.n,U))));
  if(len(n)<.5)n=frame.n.slice();if(dot(n,frame.n)<0)n=mul(n,-1);a.n[a.n.length-1]=n.slice();b.n[0]=n.slice();
 }return out;
}
// Standard thin-plate radial basis interpolation: position constraints only.
function boundaryControls(controls){return controls.map(l=>l.map(e=>({p:e.p.map(p=>p.slice())})));}
function sampleBoundary(controls,samples=16){return positionLoops(controls.map(l=>l.map(e=>({p:Array.from({length:samples+1},(_,i)=>edgePosition(e,i/samples))}))));}
function editBoundary(controls,edge,index,P){const out=boundaryControls(controls),e=out.flat()[edge],old=e.p[index].slice(),corner=index===0||index===e.p.length-1,scale=scaleOf(out[0].flatMap(e=>e.p));for(const l of out)for(const r of l)for(let i=0;i<r.p.length;i++)if((r===e&&i===index)||(corner&&(i===0||i===r.p.length-1)&&dist(r.p[i],old)<1e-8*scale))r.p[i]=P.slice();return out;}
function resizeBoundary(controls,edge,count){const out=boundaryControls(controls),e=out.flat()[edge];count=Math.max(2,Math.min(17,count));const p=e.p;if(count===p.length+1){const n=p.length,q=[p[0]];for(let i=1;i<n;i++)q.push(mix(p[i],p[i-1],i/n));q.push(p.at(-1));e.p=q;}else if(count===2)e.p=[p[0],p.at(-1)];else if(count===3)e.p=[p[0],mix(p[0],p.at(-1),.5),p.at(-1)];else e.p=fitBezier(t=>edgePosition(e,t),count);return out;}
function positionField(C){
 const ids=Array.from({length:C.P.length},(_,i)=>i),step=Math.max(1,Math.ceil(ids.length/160)),I=ids.filter(i=>i%step===0),P=I.map(i=>C.P[i]),n=P.length;
 const kernel=(x,y)=>{const r=x*x+y*y;return r>1e-24?.5*r*Math.log(r):0;};
 const A=Array.from({length:n+3},()=>Array(n+3).fill(0)),b=Array(n+3).fill(0);
 for(let i=0;i<n;i++){b[i]=C.Z[I[i]];for(let j=0;j<n;j++)A[i][j]=kernel(P[i][0]-P[j][0],P[i][1]-P[j][1]);A[i][i]+=1e-10;
  for(const [j,x] of [1,...P[i]].entries())A[i][n+j]=A[n+j][i]=x;}
 const c=solve(A,b);if(!c||c.some(x=>!Number.isFinite(x)))return null;
 const height=(x,y)=>P.reduce((z,p,i)=>z+c[i]*kernel(x-p[0],y-p[1]),c[n]+c[n+1]*x+c[n+2]*y);
 const slope=(x,y)=>{let u=c[n+1],v=c[n+2];for(let i=0;i<n;i++){const dx=x-P[i][0],dy=y-P[i][1],r=dx*dx+dy*dy;if(r>1e-24){const a=c[i]*(Math.log(r)+1);u+=a*dx;v+=a*dy;}}return [u,v];};
 return {height,slope,error:Math.max(...C.P.map((p,i)=>Math.abs(height(...p)-C.Z[i])))};
}
function build(loops,method,res=18){
 const boundary=method==="boundary";if(boundary)loops=positionLoops(loops);
 const C=chart(loops),M=triangulate(C.paths,res);let fit=null,field=null,height,kind=method,z;
 if(!boundary&&method!=="derived")throw Error("Unsupported boundary construction");
 {fit=implicitFit(C,4,boundary);if(fit){height=fit.height;const test=M.p.map(p=>height(...p));if(test.some(x=>!Number.isFinite(x))||test.slice(0,M.nb).some((x,i)=>Math.abs(x-C.Z[i])>2e-4)){fit=null;kind="Hermite fallback";}}else kind="Hermite fallback";}
 if(!fit&&boundary){field=positionField(C);if(!field)throw Error("Position-only interpolation failed");height=field.height;kind="Boundary thin-plate field";}
 if(!fit&&!boundary){field=hermiteField(C);if(field){const values=M.p.map(p=>field.height(...p)),span=Math.max(...C.Z)-Math.min(...C.Z);if(values.every(z=>Number.isFinite(z)&&Math.abs(z)<Math.max(1,4*span))){height=field.height;kind="Hermite RBF field";}else field=null;}if(!field){const blend=(x,y)=>ribbonBlend(C,[x,y]),span=Math.max(...C.Z)-Math.min(...C.Z),mid=(Math.max(...C.Z)+Math.min(...C.Z))/2;const test=M.p.map(p=>blend(...p));if(test.every(z=>Number.isFinite(z)&&Math.abs(z-mid)<Math.max(.2,3*span))){height=blend;kind="Hermite fallback";}else{field=positionField(C);if(!field)throw Error("Derived tangency incompatible with stable graph");height=field.height;kind="A2 position-only fallback";}}}z=M.p.map(p=>height(...p));
 if(z.some(x=>!Number.isFinite(x)))throw Error("Nonfinite surface evaluation");
 const v=M.p.map((p,i)=>C.frame.world(...p,z[i]));
 function normal(x,y){if(field)return C.frame.normal(...field.slope(x,y));if(fit){const h=height(x,y),g=fit.grad([x,y,h]);if(g.every(Number.isFinite)&&Math.abs(g[2])>1e-10)return C.frame.normal(-g[0]/g[2],-g[1]/g[2]);}
  const d=1e-5,hx=(height(x+d,y)-height(x-d,y))/(2*d),hy=(height(x,y+d)-height(x,y-d))/(2*d);return Number.isFinite(hx+hy)?C.frame.normal(hx,hy):null;}
 function evaluate(x,y){const h=height(x,y);return Number.isFinite(h)?C.frame.world(x,y,h):null;}
 function atWorld(p){const q=C.frame.local(p);return {p:evaluate(q[0],q[1]),n:normal(q[0],q[1])};}
 const normals=M.p.map(([x,y])=>normal(x,y)||C.frame.n);
 return {...M,v,normals,C,loops,method,kind,degree:fit?.degree??null,fitError:fit?.error??field?.error??null,height,evaluate,normal,atWorld};
}
// Synthetic benchmark domains. Interior source equations never enter build().
const polygon=(p)=>p.map((a,i)=>t=>mix(a,p[(i+1)%p.length],t));
const quad=(x0=-1,y0=-1,x1=1,y1=1)=>polygon([[x0,y0],[x1,y0],[x1,y1],[x0,y1]]);
const radial=(n,r=1,reverse=false)=>Array.from({length:n},(_,i)=>t=>{const a=(reverse?-1:1)*2*Math.PI*(i+t)/n;return [r*Math.cos(a),r*Math.sin(a)];});
const flat=(x,y)=>0,saddle=(x,y)=>.44*x*y,free=(x,y)=>.26*x*x*y*y+.19*x*x*x*y*y*y-.22*x*y+.12*x*x*x-.16*y*y+.08*y;
const curved=[t=>[-1+2*t,-1-.28*Math.sin(Math.PI*t)],t=>[1+.18*Math.sin(Math.PI*t),-1+2*t],t=>[1-2*t,1+.22*Math.sin(Math.PI*t)],t=>[-1-.18*Math.sin(Math.PI*t),1-2*t]];
const cases=[
 {id:"triangle",name:"Triangle",type:"Flat · triangle",curves:[polygon([[-1,-.7],[1,-.7],[.2,1]])],h:flat,convex:true},
 {id:"rectangle",name:"Rectangle",type:"Flat · quadrilateral",curves:[quad(-1,-.7,1,.7)],h:flat,convex:true},
 {id:"convex",name:"Convex pentagon",type:"Flat · 5 edges",curves:[polygon(Array.from({length:5},(_,i)=>[Math.cos(2*Math.PI*i/5),Math.sin(2*Math.PI*i/5)]))],h:flat,convex:true},
 {id:"concave",name:"Concave",type:"Flat · reentrant corner",curves:[polygon([[-1,-1],[1,-1],[1,-.25],[-.2,-.25],[-.2,1],[-1,1]])],h:flat},
 {id:"curved",name:"Curved boundary",type:"Flat · curved edges",curves:[curved],h:flat},
 {id:"hole",name:"Annulus",type:"Flat · hole",curves:[radial(5,1),radial(4,.38,true)],h:flat,cut:.13},
 {id:"sphere",name:"Sphere octant",type:"Curved · 3 circular edges",curves:[polygon([[0,0],[1,0],[0,1]])],map:(x,y)=>unit([1-x-y,x,y]),sphere:true,convex:true},
 {id:"cylinder",name:"Cylinder",type:"Curved · developable",curves:[quad(0,-.65,Math.PI/2,.65)],map:(x,y)=>[Math.cos(x),Math.sin(x),y],cylinder:true,convex:true},
 {id:"convex-cylinder",name:"Convex curved domain",type:"Cylinder · convex patch",curves:[quad(.1,-.55,1.2,.65)],map:(x,y)=>[Math.cos(x),Math.sin(x),y],cylinder:true,convex:true},
 {id:"concave-cylinder",name:"Concave curved domain",type:"Cylinder · reentrant boundary",curves:[polygon([[0,-.65],[1.5,-.65],[1.5,-.05],[.65,-.05],[.65,.65],[0,.65]])],map:(x,y)=>[Math.cos(x),Math.sin(x),y],cylinder:true},
 {id:"saddle",name:"Saddle",type:"Curved · bilinear NURBS",curves:[quad()],h:saddle,convex:true},
 {id:"four",name:"Four-edge curved",type:"Curved · curved boundaries",curves:[curved],h:(x,y)=>.30*x*y+.18*x*x-.23*y*y+.1*x},
 {id:"free",name:"Freeform",type:"Curved · trimmed bicubic NURBS",curves:[polygon([[-1,-.55],[-.25,-1],[.85,-.65],[1,.4],[-.35,1]])],h:free},
 {id:"curvedhole",name:"Curved with hole",type:"Curved · multiply connected",curves:[radial(5,1),radial(4,.35,true)],h:(x,y)=>.22*Math.sin(2.2*x+.5)*Math.cos(2.1*y)+.15*x*x-.18*y+.09*x*y*y,cut:.13}
];
function source(c,x,y){return c.map?c.map(x,y):[x,y,c.h(x,y)];}
function sourceNormal(c,x,y){if(c.sphere)return source(c,x,y);if(c.cylinder)return [Math.cos(x),Math.sin(x),0];const d=1e-6;return unit(cross(sub(source(c,x+d,y),source(c,x-d,y)),sub(source(c,x,y+d),source(c,x,y-d))));}
function sourceLoops(c,samples=10){return c.curves.map(loop=>loop.map(fn=>{const p=[],n=[];for(let i=0;i<=samples;i++){const q=fn(i/samples);p.push(source(c,...q));n.push(sourceNormal(c,...q));}return {p,n};}));}
// Rotate the ribbon normal around its boundary tangent, with corner
// values held fixed. This is an explicit edit of the stored ribbon data.
function tiltRibbon(loops,index,degrees){
 let k=0;return loops.map(l=>l.map(e=>{if(k++!==index||!degrees)return e;const n=e.n.map((N,i)=>{const t=i/(e.n.length-1),a=degrees*Math.PI/180*Math.sin(Math.PI*t),T=unit(sub(e.p[Math.min(i+1,e.p.length-1)],e.p[Math.max(0,i-1)]));return unit(add(add(mul(N,Math.cos(a)),mul(cross(T,N),Math.sin(a))),mul(T,dot(T,N)*(1-Math.cos(a)))));});return {p:e.p.map(p=>p.slice()),n};}));
}
function tangent(e,i){return unit(sub(e.p[Math.min(i+1,e.p.length-1)],e.p[Math.max(0,i-1)]));}
function controlLoops(loops){
 const size=scaleOf(loops[0].flatMap(e=>e.p)),L=size*.12;
 return loops.map(l=>l.map(e=>({p:e.p.map(p=>p.slice()),n:e.n.map(n=>n.slice()),q:e.q?e.q.map(p=>p.slice()):e.p.map((p,i)=>add(p,mul(unit(cross(e.n[i],tangent(e,i))),L)))})));
}
function editPair(loops,edge,index,P,Q){
 const out=controlLoops(loops),all=out.flat(),e=all[edge];if(!e||!e.p[index]||![...P,...Q].every(Number.isFinite))throw Error("Invalid control point");
 const before=e.p[index].slice(),delta=sub(P,before),oldN=e.n[index].slice(),frame=frameFor(loops),scale=frame.scale,moved=len(delta)>1e-10*scale;if(!moved&&dist(Q,e.q[index])<1e-10*scale)return out;
 // Shared corner positions follow together. Each adjacent ribbon keeps its
 // own transverse handle; corner tangent plane is inferred from both tangents.
 const refs=[];for(const l of out)for(const r of l)for(let i=0;i<r.p.length;i++)if((r===e&&i===index)||((index===0||index===e.p.length-1)&&(i===0||i===r.p.length-1)&&dist(r.p[i],before)<1e-8*scale))refs.push([r,i]);
 for(const [r,i] of refs){r.p[i]=P.slice();r.q[i]=add(r.q[i],delta);}
 e.q[index]=Q.slice();
 const T=tangent(e,index),D=sub(Q,P),candidate=cross(T,D);
 // A collapsed/parallel handle selects a neutral plane aligned as closely
 // as possible with the derived chart normal. It does NOT constrain curvature.
 let N=len(candidate)>1e-9*scale?unit(candidate):unit(sub(frame.n,mul(T,dot(frame.n,T))));
 if(len(N)<.5)N=oldN;if(dot(N,oldN)<0)N=mul(N,-1);
 if(refs.length>1){
  const other=refs.find(([r])=>r!==e);if(other){const corner=cross(T,tangent(...other));if(len(corner)>1e-6){N=unit(corner);if(dot(N,oldN)<0)N=mul(N,-1);
   // Lock corner plane to both edge tangents; preserve handle lengths.
   for(const [r,i] of refs){const L=len(sub(r.q[i],r.p[i]));if(L>1e-10*scale)r.q[i]=add(r.p[i],mul(unit(cross(N,tangent(r,i))),L));}
  }}
 }
 for(const [r,i] of refs)r.n[i]=N.slice();
 // A moved sample also changes neighbouring discrete tangents. Reproject
 // their stored handles into the new cross direction without changing P/Q.
 if(moved)for(const [r,i] of refs)for(const j of [i-1,i+1])if(j>0&&j<r.p.length-1){const t=tangent(r,j),v=cross(t,sub(r.q[j],r.p[j]));if(len(v)>1e-9*scale){let n=unit(v);if(dot(n,r.n[j])<0)n=mul(n,-1);r.n[j]=n;}}
 return out;
}
// Sparse editable interpolation points are independent of fit/render samples.
// Two points = line, three = circular arc when noncollinear, otherwise
// interpolating cubic spline. No preset-specific surface evaluator.
function arcData(p){
 if(p.length!==3)return null;
 const [a,b,c]=p,u=sub(b,a),v=sub(c,a),w=cross(u,v),l=dot(w,w);
 if(l<1e-18*Math.max(dot(u,u)*dot(v,v),1e-20))return null;
 const o=add(a,mul(add(mul(cross(v,w),dot(u,u)),mul(cross(w,u),dot(v,v))),.5/l)),r=dist(a,o),X=unit(sub(a,o)),Y=unit(cross(unit(w),X)),ang=q=>{const d=sub(q,o);let t=Math.atan2(dot(d,Y),dot(d,X));return t<0?t+2*Math.PI:t;};
 let mid=ang(b),end=ang(c);if(mid>end){mid-=2*Math.PI;end-=2*Math.PI;}
 return {o,r,X,Y,mid,end};
}
function cubic(points,t){
 const n=points.length,x=clamp(t)*(n-1),i=Math.min(n-2,Math.floor(x)),s=x-i,a=points[i],b=points[i+1];
 const va=i===0?sub(b,a):mul(sub(b,points[i-1]),.5),vb=i===n-2?sub(b,a):mul(sub(points[i+2],a),.5);
 return add(add(mul(a,2*s**3-3*s*s+1),mul(va,s**3-2*s*s+s)),add(mul(b,-2*s**3+3*s*s),mul(vb,s**3-s*s)));
}
// True control polygons. A three-point cage is a rational quadratic
// with angle-derived weight; all other counts are polynomial Bezier.
function controlWeight(p){if(p.length!==3)return 1;return clamp(Math.sqrt(Math.max(0,(1-dot(unit(sub(p[0],p[1])),unit(sub(p[2],p[1]))))/2)),.02,1);}
function bezier(p,t){let q=p.map(x=>x.slice());for(let n=q.length-1;n>0;n--)for(let i=0;i<n;i++)q[i]=mix(q[i],q[i+1],t);return q[0];}
function edgePosition(e,t){t=clamp(t);const p=e.p;if(p.length===3){const w=controlWeight(p),v=bezier([[...p[0],1],[...mul(p[1],w),w],[...p[2],1]],t);return mul(v.slice(0,3),1/v[3]);}return bezier(p,t);}
function edgeTangent(e,t){if(t<=1e-10)return unit(sub(e.p[1],e.p[0]));if(t>=1-1e-10)return unit(sub(e.p.at(-1),e.p.at(-2)));return unit(sub(edgePosition(e,Math.min(1,t+1e-5)),edgePosition(e,Math.max(0,t-1e-5))));}
function edgeDirection(e,t){return bezier(e.q.map((q,i)=>sub(q,e.p[i])),clamp(t));}
function fitBezier(fn,count){
 const a=fn(0),b=fn(1),n=count-1,m=count-2,bin=(n,i)=>{let r=1;for(let j=1;j<=i;j++)r=r*(n-j+1)/j;return r;},A=Array.from({length:m},()=>Array(m).fill(0)),B=Array.from({length:3},()=>Array(m).fill(0));
 for(let k=1;k<64;k++){const t=k/64,w=Array.from({length:count},(_,i)=>bin(n,i)*t**i*(1-t)**(n-i)),q=sub(sub(fn(t),mul(a,w[0])),mul(b,w[n]));for(let i=0;i<m;i++){for(let j=0;j<m;j++)A[i][j]+=w[i+1]*w[j+1];for(let d=0;d<3;d++)B[d][i]+=w[i+1]*q[d];}}
 for(let i=0;i<m;i++)A[i][i]+=1e-10;const x=B.map(v=>solve(A,v));if(x.some(v=>!v))throw Error("Control polygon fit failed");return [a,...Array.from({length:m},(_,i)=>x.map(v=>v[i])),b];
}
function fitControls(p,fn,tol){
 const a=p[0],b=p.at(-1),d=sub(b,a),size=Math.max(len(d),1e-9);
 if(p.every(q=>len(cross(sub(q,a),d))/size<tol))return {p:[a,b]};
 const arc=arcData([a,p[Math.floor((p.length-1)/2)],b]);
 if(arc&&Math.abs(arc.end)<Math.PI-1e-5&&p.every(q=>Math.abs(dist(q,arc.o)-arc.r)<tol&&Math.abs(dot(sub(q,arc.o),cross(arc.X,arc.Y)))<tol)){
  return {p:[a,add(arc.o,mul(unit(add(unit(sub(a,arc.o)),unit(sub(b,arc.o)))),arc.r/Math.cos(arc.end/2))),b]};
 }
 let q;for(const count of [4,5,7,9]){q=fitBezier(fn,count);if(Math.max(...p.map((v,i)=>dist(v,edgePosition({p:q},i/(p.length-1)))))<.001*size)break;}return {p:q};
}
function sourceControls(c){
 return c.curves.map(loop=>loop.map(fn=>{const f=t=>source(c,...fn(t)),p=Array.from({length:33},(_,i)=>f(i/32));return fitControls(p,f,1e-8*scaleOf(p));}));
}
function controlsFromSamples(loops){return loops.map(l=>l.map(e=>{const p=e.p,fn=t=>{const x=clamp(t)*(p.length-1),i=Math.min(p.length-2,Math.floor(x));return mix(p[i],p[i+1],x-i);};return fitControls(p,fn,1e-6*scaleOf(p));}));}
function sampleDerived(controls,samples=16){
 const base=sampleBoundary(controls,samples),frame=frameFor(base);
 return controls.map((loop,j)=>loop.map((e,k)=>{
  const prev=loop[(k+loop.length-1)%loop.length],next=loop[(k+1)%loop.length],T0=edgeTangent(e,0),T1=edgeTangent(e,1);
  const crossDir=(T,D)=>{let v=sub(D,mul(T,dot(T,D)));if(len(v)<1e-7)v=cross(frame.n,T);v=unit(v);if(dot(cross(T,v),frame.n)<0)v=mul(v,-1);return v;};
  const D0=crossDir(T0,mul(edgeTangent(prev,1),-1)),D1=crossDir(T1,edgeTangent(next,0));
  const p=base[j][k].p,n=p.map((_,i)=>{const t=i/samples,T=edgeTangent(e,t),v=cross(T,mix(D0,D1,t));let N=len(v)>1e-7?unit(v):unit(sub(frame.n,mul(T,dot(frame.n,T))));if(dot(N,frame.n)<0)N=mul(N,-1);return N;});
  return {p,n};
 }));
}
function sampleControls(controls,samples=16){
 const frame=frameFor(controls);
 return controls.map(loop=>loop.map(e=>{
  const p=[],n=[];for(let i=0;i<=samples;i++){
   const t=i/samples,P=edgePosition(e,t),T=edgeTangent(e,t),D=edgeDirection(e,t),N=cross(T,D);let normal=len(N)>1e-10*frame.scale?unit(N):unit(sub(frame.n,mul(T,dot(frame.n,T))));if(dot(normal,frame.n)<0)normal=mul(normal,-1);
   p.push(P);n.push(normal);
  }return {p,n};
 }));
}
function editControls(loops,edge,index,P,Q){
 const out=controlLoops(loops),e=out.flat()[edge];if(!e||!e.p[index]||![...P,...Q].every(Number.isFinite))throw Error("Invalid control pair");
 const before=e.p[index],delta=sub(P,before),size=scaleOf(out[0].flatMap(e=>e.p)),refs=[];
 for(const l of out)for(const r of l)for(let i=0;i<r.p.length;i++)if(r===e&&i===index||((index===0||index===e.p.length-1)&&(i===0||i===r.p.length-1)&&dist(r.p[i],before)<size*1e-8)){refs.push([r,i]);}
 for(const [r,i] of refs){r.p[i]=P.slice();r.q[i]=add(r.q[i],delta);}e.q[index]=Q.slice();
 // Recompute normals from the sparse input, not from a hidden dense curve.
 for(const l of out)for(const r of l)for(let i=0;i<r.p.length;i++){const T=edgeTangent(r,i/(r.p.length-1)),N=cross(T,sub(r.q[i],r.p[i]));if(len(N)>1e-10*size)r.n[i]=unit(N);}
 return out;
}
function resizeControls(loops,edge,count){
 const out=controlLoops(loops),e=out.flat()[edge];if(!e)throw Error("Invalid edge");count=Math.max(2,Math.min(17,Math.round(count)));
 const p=[],q=[],n=[];for(let i=0;i<count;i++){const t=i/(count-1),P=edgePosition(e,t),D=edgeDirection(e,t),T=edgeTangent(e,t);p.push(P);q.push(add(P,D));n.push(unit(cross(T,D)));}
 e.p=p;e.q=q;e.n=n;return out;
}
function differential(m,x,y){
 const p=m.evaluate(x,y),n=m.normal(x,y);if(!p||!n)return null;
 const h=1e-4,u=m.evaluate(x+h,y),v=m.evaluate(x,y+h),a=m.evaluate(x-h,y),b=m.evaluate(x,y-h);
 const result={p,n,tangent:u&&a?unit(sub(u,a)):null,curvature:null};
 if(![u,v,a,b].every(Boolean))return result;
 const c=m.evaluate(x+h,y+h),d=m.evaluate(x+h,y-h),e=m.evaluate(x-h,y+h),f=m.evaluate(x-h,y-h);if(![c,d,e,f].every(Boolean))return result;
 const U=mul(sub(u,a),.5/h),V=mul(sub(v,b),.5/h),UU=mul(sub(add(u,a),mul(p,2)),1/h**2),VV=mul(sub(add(v,b),mul(p,2)),1/h**2),UV=mul(add(sub(c,d),sub(f,e)),.25/h**2);
 const E=dot(U,U),F=dot(U,V),G=dot(V,V),det=E*G-F*F;if(det<1e-12)return result;
 const l=dot(n,UU),q=dot(n,UV),r=dot(n,VV),H=(G*l-2*F*q+E*r)/(2*det),K=(l*r-q*q)/det;
 const disc=Math.sqrt(Math.max(0,H*H-K));if(Number.isFinite(H+K))result.curvature={k1:H+disc,k2:H-disc,mean:H,gaussian:K};return result;
}
function reference(c,res=36){const paths=c.curves.map(l=>l.flatMap(fn=>Array.from({length:18},(_,i)=>fn(i/18)))),M=triangulate(paths,res);return {...M,v:M.p.map(p=>source(c,...p)),normals:M.p.map(p=>sourceNormal(c,...p))};}
function referenceScore(c,m,ref){const distance=c.sphere?p=>Math.abs(len(p)-1):c.cylinder?p=>Math.abs(Math.hypot(p[0],p[1])-1):distanceTree([ref]);return 100*rms(m.v.map(distance))/m.C.frame.scale;}
function dev(m,children){const a=distanceTree(children),b=distanceTree([m]);return 100*Math.sqrt((rms(m.v.map(a))**2+rms(children.flatMap(c=>c.v.map(b)))**2)/2)/m.C.frame.scale;}
function sampleRibbon(m,points){const p=[],n=[];for(const q of points){const v=m.evaluate(...q),N=m.normal(...q);if(!v||!N||!v.every(Number.isFinite)||!N.every(Number.isFinite))throw Error("Ribbon extraction outside evaluator domain");p.push(v);n.push(N);}return {p,n};}
function splitLoops(m,fraction=.5){
 const C=m.C,outer=C.paths[0],min=Math.min(...outer.map(p=>p[0])),max=Math.max(...outer.map(p=>p[0])),x=min+(max-min)*fraction+1e-9;
 const intersections=[];
 for(let i=0;i<outer.length;i++){const a=outer[i],b=outer[(i+1)%outer.length];if((a[0]<x)!==(b[0]<x))intersections.push(mix(a,b,(x-a[0])/(b[0]-a[0])));}
 if(intersections.length!==2)throw Error("This cut has multiple components or touches a corner; move cut position");
 if(C.paths.slice(1).some(p=>p.some(q=>q[0]<x)&&p.some(q=>q[0]>x)))throw Error("Cut intersects a hole; use a cut outside the hole");
 const seam=Array.from({length:25},(_,i)=>mix(intersections[0],intersections[1],i/24)),seamRibbon=sampleRibbon(m,seam);
 function side(sign){
  // Clip original directed segments, retaining source edge IDs.
  const pieces=[];
  for(const [e,edge] of C.E.entries()){if(edge.loop!==0)continue;for(let i=0;i<edge.ids.length-1;i++){let a=C.P[edge.ids[i]],b=C.P[edge.ids[i+1]],ia=sign*(a[0]-x)<=0,ib=sign*(b[0]-x)<=0;if(!ia&&!ib)continue;if(ia!==ib){const q=mix(a,b,(x-a[0])/(b[0]-a[0]));if(ia)b=q;else a=q;}if(dist(a,b)>1e-9)pieces.push({e,a,b});}}
  if(!pieces.length)throw Error("Empty cut side");
  const ordered=[];for(let i=0;i<pieces.length;i++){const a=pieces[i],b=pieces[(i+1)%pieces.length];ordered.push(a);if(dist(a.b,b.a)>1e-7){const seq=dist(a.b,seam[0])<dist(a.b,seam.at(-1))?seam:[...seam].reverse();for(let j=0;j<seq.length-1;j++)ordered.push({e:-1,a:seq[j],b:seq[j+1]});}}
  const start=ordered.findIndex((p,i)=>p.e!==ordered[(i+ordered.length-1)%ordered.length].e),arr=start>=0?ordered.slice(start).concat(ordered.slice(0,start)):ordered,groups=[];
  for(const p of arr){if(!groups.length||groups.at(-1).e!==p.e)groups.push({e:p.e,points:[p.a,p.b]});else groups.at(-1).points.push(p.b);}
  const loop=groups.map(g=>sampleRibbon(m,g.points)),holes=[];
  for(let i=1;i<C.paths.length;i++)if(sign*(C.paths[i][0][0]-x)<0)holes.push(C.E.filter(e=>e.loop===i).map(e=>sampleRibbon(m,e.ids.map(j=>C.P[j]))));
  return [loop,...holes];
 }
 return {children:[side(1),side(-1)],seam:seamRibbon,chartSeam:seam};
}
function segmented(loops){return loops.map(loop=>loop.flatMap(e=>{const i=Math.floor((e.p.length-1)/2);return i<1?[e]:[{p:e.p.slice(0,i+1),n:e.n.slice(0,i+1)},{p:e.p.slice(i),n:e.n.slice(i)}];}));}
function extendLoops(m,factor=1.15){const C=m.C,c=avg(C.paths[0]);return C.rings.map((_,li)=>C.E.filter(e=>e.loop===li).map(e=>sampleRibbon(m,e.ids.map(i=>li?C.P[i]:add(c,mul(sub(C.P[i],c),factor))))));}
function boundaryError(m){const positions=[],normals=[];for(const l of m.loops)for(const e of l)for(let i=0;i<e.p.length;i++){const r=m.atWorld(e.p[i]);if(r.p)positions.push(dist(r.p,e.p[i]));if(r.n)normals.push(angle(r.n,e.n[i]));}return {pos:100*rms(positions)/m.C.frame.scale,normal:rms(normals)};}
function seamScore(children,seam,scale,parent=null,chartSeam=null){
 const d=[],a=[],near=[],expected=(seam.p.length-1)*2;
 for(let i=0;i<seam.p.length-1;i++)for(const t of [.25,.75]){
  const p=parent&&chartSeam?parent.evaluate(...mix(chartSeam[i],chartSeam[i+1],t)):mix(seam.p[i],seam.p[i+1],t);if(!p)continue;
  const q=children.map(c=>c.atWorld(p));if(q.every(x=>x.p&&x.n)){d.push(dist(q[0].p,q[1].p));a.push(angle(q[0].n,q[1].n));}
 }
 // Compare actual rendered seam-adjacent normals at a small interior
 // distance. This is a near-seam kink indicator, not an exact G1 proof.
 if(parent&&chartSeam){for(let i=1;i<chartSeam.length-1;i++){const q=chartSeam[i],eps=.003,p=[parent.evaluate(q[0]-eps,q[1]),parent.evaluate(q[0]+eps,q[1])];if(p.every(Boolean)){const v=children.map((c,k)=>c.atWorld(p[k]));if(v.every(x=>x.p&&x.n))near.push(angle(v[0].n,v[1].n));}}}
 return d.length?{pos:100*rms(d)/scale,normal:rms(a),near:near.length?rms(near):null,coverage:d.length/expected}:null;
}
function run(c,method,res=16,cut=.5,edit=null,ref=null){
 const controls=boundaryControls(edit?.controls||sourceControls(c));let loops=method==="boundary"?sampleBoundary(controls,Math.max(12,Math.round(res*.8))):sampleDerived(controls,Math.max(12,Math.round(res*.8)));
 ref=edit?.custom?null:(ref||reference(c,Math.max(26,res*2)));
 const m=build(loops,method,res),tests={},notes={};
 const input=boundaryError(m);tests.reference=ref?referenceScore(c,m,ref):null;tests.boundary=input.pos;tests.ribbon=method==="boundary"?null:input.normal;tests.valid=m.v.every(p=>p.every(Number.isFinite))&&m.faces.every(f=>len(cross(sub(m.v[f[1]],m.v[f[0]]),sub(m.v[f[2]],m.v[f[0]])))>1e-12)?1:0;
 let children=[],childControls=[],seam=null,extension=null,repeated=[],joined=null;
 const samples=l=>method==="boundary"?sampleBoundary(l,Math.max(12,res)):sampleDerived(l,Math.max(12,res));
 {
 try{const split=splitLoops(m,cut);childControls=split.children.map(controlsFromSamples);children=childControls.map(l=>build(samples(l),method,res));seam=split.seam;tests.cut=dev(m,children);const join=seamScore(children,seam,m.C.frame.scale,m,split.chartSeam);tests.join=join?.pos??null;tests.normal=join?.normal??null;tests.near=join?.near??null;notes.join=join?"Between-knot samples: "+Math.round(join.coverage*100)+"% evaluated":"No valid between-knot seam samples";
  try{const s=splitLoops(children[0],.48),g=s.children.map(l=>build(samples(controlsFromSamples(l)),method,res));repeated=[...g,children[1]];tests.repeat=dev(m,repeated);}catch(e){notes.repeat=e.message;tests.repeat=null;}
  tests.adjacent=null;tests.adjacentPos=null;notes.adjacent="Independent edited-neighbor continuity not yet tested in A2; see cut seam normal.";
 }catch(e){notes.cut=e.message;tests.cut=tests.normal=tests.join=tests.near=tests.repeat=tests.adjacent=tests.adjacentPos=null;}
 if(method!=="boundary")try{extension=build(samples(controlsFromSamples(extendLoops(m))),method,res);tests.extension=100*rms(m.v.map(distanceTree([extension])))/m.C.frame.scale;
  const C=extension.C;const coverage=m.v.filter(p=>{const q=C.frame.local(p).slice(0,2);return !!locate(extension,q);}).length/m.v.length;notes.extension="Exterior samples from parent evaluator; original vertex coverage "+Math.round(coverage*100)+"%";if(coverage<.995)notes.extension+="; enlarged domain does not fully contain original";
 }catch(e){notes.extension=e.message;tests.extension=null;}
 }
 if(method==="boundary"){notes.extension="Not a requirement for boundary-only mode";tests.extension=null;notes.cut=(notes.cut?notes.cut+"; ":"")+"Cut reconstruction is exploratory; preservation is not required in A."; }
 try{const s=build(segmented(loops),method,res);tests.segment=dev(m,[s]);}catch(e){notes.segment=e.message;tests.segment=null;}
 return {m,controls,children,childControls,seam,extension,repeated,joined,ref,tests,notes,kind:m.kind,degree:m.degree};
}
// Distances measured along triangulation edges (Dijkstra), not exact
// continuous geodesics. Keep source and predecessor for local edge charts.
// Triangle-interior Eikonal relaxation. Start with graph distances and
// relax each face using the exact minimum of a linearly interpolated
// arrival time plus the distance from an opposite segment to a vertex.
// Numerical piecewise-flat approximation, not an exact geodesic solver.
function distanceField(m,seeds){
 const n=m.v.length,d=Array(n).fill(Infinity),source=Array(n).fill(-1),prev=Array(n).fill(-1),s=Array(n).fill(0),heap=[],fixed=new Set(seeds);
 function push(a){let i=heap.length;heap.push(a);while(i){const j=(i-1)>>1;if(heap[j][0]<=a[0])break;heap[i]=heap[j];i=j;heap[i]=a;}}
 function pop(){const a=heap[0],b=heap.pop();if(heap.length){heap[0]=b;let i=0;while(1){let j=i*2+1;if(j>=heap.length)break;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[i][0]<=heap[j][0])break;[heap[i],heap[j]]=[heap[j],heap[i]];i=j;}}return a;}
 seeds.forEach((i,j)=>{d[i]=0;source[i]=i;s[i]=j/(seeds.length-1);push([0,i]);});
 while(heap.length){const [D,i]=pop();if(D!==d[i])continue;for(const j of m.adj[i]){const q=D+dist(m.v[i],m.v[j]);if(q+1e-12<d[j]){d[j]=q;source[j]=source[i];s[j]=s[i];prev[j]=i;push([q,j]);}}}
 const faces=m.faces.map(f=>f.map((i,k)=>{const a=f[(k+1)%3],b=f[(k+2)%3],ab=sub(m.v[b],m.v[a]),L=len(ab),q=sub(m.v[i],m.v[a]),x=dot(q,ab)/Math.max(L,1e-12),y=Math.sqrt(Math.max(0,dot(q,q)-x*x));return {i,a,b,L,x,y};}));
 function update({i,a,b,L,x,y}){if(fixed.has(i)||L<1e-12)return 0;const k=(d[b]-d[a])/L;
  // Endpoint candidates were already initialized; also re-relax them.
  let t=d[a]+Math.hypot(x,y)<=d[b]+Math.hypot(x-L,y)?0:1;
  if(Math.abs(k)<1-1e-10)t=clamp((x-y*k/Math.sqrt(1-k*k))/L);
  const v=d[a]+t*(d[b]-d[a])+Math.hypot(x-t*L,y);
  if(v+1e-10<d[i]){const delta=d[i]-v;d[i]=v;s[i]=(1-t)*s[a]+t*s[b];const j=t<.5?a:b;source[i]=source[j];prev[i]=d[j]<v?j:(d[a]<d[b]?a:b);return delta;}return 0;
 }
 // Alternating sweeps avoid a directional ordering bias on the mesh.
 for(let it=0;it<80;it++){let delta=0;for(let j=0;j<faces.length;j++){const f=faces[it%2?faces.length-1-j:j];for(const row of f)delta=Math.max(delta,update(row));}if(delta<1e-8*Math.max(1,m.C.frame.scale))break;}
 return {d,source,prev,s};
}
function coordinates(m){
 const C=m.C,fields=C.E.map(e=>distanceField(m,e.ids)),n=m.v.length,nearest=[],distances=[],medial=[],medialXY=[],cells=fields.map(()=>[]),reach=fields.map(()=>[]);
 for(let i=0;i<n;i++){let k=0;for(let j=1;j<fields.length;j++)if(fields[j].d[i]<fields[k].d[i])k=j;nearest[i]=k;distances[i]=fields[k].d[i];}
 const blend=(f,w,values)=>f.reduce((a,i,j)=>a+w[j]*values[i],0);
 const position=(f,w,values)=>f.reduce((a,i,j)=>add(a,mul(values[i],w[j])),values[0].map(()=>0));
 // Clip each triangle by the linear distance inequalities. This places
 // the edge-Voronoi seams at equal-distance loci, not triangle midpoints.
 for(const f of m.faces)for(let e=0;e<fields.length;e++){
  if(fields.some((g,k)=>k!==e&&f.every(i=>g.d[i]<fields[e].d[i]-1e-10)))continue;
  let polygon=[[1,0,0],[0,1,0],[0,0,1]];
  for(let k=0;k<fields.length&&polygon.length;k++){if(k===e)continue;const delta=f.map(i=>fields[e].d[i]-fields[k].d[i]),val=w=>dot(w,delta),next=[];
   for(let j=0;j<polygon.length;j++){const a=polygon[j],b=polygon[(j+1)%polygon.length],u=val(a),v=val(b),ia=u<=1e-10,ib=v<=1e-10;if(ia)next.push(a);if(ia!==ib&&Math.abs(u-v)>1e-14)next.push(mix(a,b,clamp(u/(u-v))));}polygon=next;
  }
  if(polygon.length<3)continue;
  const g=fields[e],P=polygon.map(w=>({w,xy:position(f,w,m.p),p:position(f,w,m.v),n:unit(position(f,w,m.normals)),s:clamp(blend(f,w,g.s)),d:Math.max(0,blend(f,w,g.d))}));
  if(Math.abs(area(P.map(q=>q.xy)))<1e-14)continue;
  for(let j=0;j<P.length;j++){const a=P[j],b=P[(j+1)%P.length];if(Math.min(a.d,b.d)<m.C.frame.scale*1e-5)continue;const k=fields.findIndex((h,k)=>k!==e&&Math.abs(blend(f,a.w,h.d)-a.d)<1e-7*m.C.frame.scale&&Math.abs(blend(f,b.w,h.d)-b.d)<1e-7*m.C.frame.scale);
   if(k<0)continue;reach[e].push([a.s,a.d],[b.s,b.d]);if(e<k){medial.push([a.p,b.p]);medialXY.push([a.xy,b.xy]);}
  }
  for(let j=1;j<P.length-1;j++)cells[e].push([P[0],P[j],P[j+1]]);
 }
 // Reach envelope as a function of continuous transported boundary
 // parameter. It is estimated from the equal-distance frontier.
 const envelopes=reach.map((pairs,e)=>{const bins=Array.from({length:65},()=>null);for(const [s,d] of pairs){const i=Math.round(s*64);bins[i]=Math.max(bins[i]||0,d);}for(const tri of cells[e])for(const p of tri){const i=Math.round(p.s*64);if(bins[i]!=null)bins[i]=Math.max(bins[i],p.d);}
  const good=bins.map((d,i)=>d==null?-1:i).filter(i=>i>=0);if(!good.length){const max=Math.max(...fields[e].d.map((d,i)=>nearest[i]===e?d:0),1e-9);return bins.map(()=>max);}
  return bins.map((d,i)=>{if(d!=null)return d;const a=good.filter(j=>j<i).at(-1),b=good.find(j=>j>i);if(a==null)return bins[b];if(b==null)return bins[a];return bins[a]+(bins[b]-bins[a])*(i-a)/(b-a);});
 });
 function depth(edge,s){const bins=envelopes[edge],x=clamp(s)*64,i=Math.min(63,Math.floor(x));return Math.max(1e-9,bins[i]+(bins[i+1]-bins[i])*(x-i));}
 const charts=new Map();
 function chartValues(edge){if(charts.has(edge))return charts.get(edge);const f=fields[edge],S=f.s.slice(),T=f.d.map((d,i)=>clamp(d/depth(edge,S[i]))),allowed=S.map((s,i)=>nearest[i]===edge||C.E[edge].ids.includes(i));const r={S,T,allowed};charts.set(edge,r);return r;}
 function chartTriangles(edge){return cells[edge].map(tri=>tri.map(p=>({...p,t:clamp(p.d/depth(edge,p.s))})));}
 const ts=fields.map((_,e)=>chartTriangles(e));
 function solutions(edge,s,t){
  const target=[s,t],out=[];
  for(const tri of ts[edge]){const q=tri.map(p=>[p.s,p.t]);if(Math.abs(orient(...q))<1e-12)continue;const w=bary(target,...q);if(Math.min(...w)<-1e-8)continue;
   const interp=k=>tri.reduce((a,p,i)=>add(a,mul(p[k],w[i])),tri[0][k].map(()=>0));
   const p=interp("p"),xy=interp("xy"),n=unit(interp("n"));if(out.every(r=>dist(r.p,p)>1e-6*m.C.frame.scale))out.push({p,xy,n});}
  return out;
 }
 function boundaryPoint(edge,s){const ids=C.E[edge].ids,x=clamp(s)*(ids.length-1),k=Math.min(ids.length-2,Math.floor(x)),t=x-k,a=ids[k],b=ids[k+1];return {p:mix(m.v[a],m.v[b],t),xy:mix(m.p[a],m.p[b],t),n:unit(mix(m.normals[a],m.normals[b],t))};}
 function point(edge,mode,s,t,withPath=true){
  s=clamp(s);t=clamp(t);const sol=t<1e-10?[boundaryPoint(edge,s)]:solutions(edge,s,t);let best=sol[0],error=0;
  if(!best){let d=Infinity;for(const tri of ts[edge])for(const p of tri){const e=(p.s-s)**2+(p.t-t)**2;if(e<d){d=e;best=p;}}if(!best)return null;error=Math.sqrt(d);}
  const S=error?best.s:s,T=error?best.t:t,i=m.v.reduce((b,p,j)=>dist(p,best.p)<dist(m.v[b],best.p)?j:b,0),path=[best.p],chartPath=[best.xy];let complete=true;
  if(withPath&&T>1e-9){for(let k=1;k<=24;k++){const tt=T*(1-k/24),c=tt<1e-10?[boundaryPoint(edge,S)]:solutions(edge,S,tt);if(!c.length){complete=false;break;}c.sort((a,b)=>dist(a.p,path.at(-1))-dist(b.p,path.at(-1)));path.push(c[0].p);chartPath.push(c[0].xy);}}
  path.reverse();chartPath.reverse();
  return {...best,i,s:S,t:T,distance:T*depth(edge,S),path,chartPath,pathComplete:complete,error,ambiguity:Math.max(0,sol.length-1),interpolated:!error&&!!sol.length};
 }
 return {fields,nearest,distances,medial,medialXY,chartValues,chartTriangles,depth,point,boundaryPoint};
}
function isolines(m,field,levels){const out=[];for(const f of m.faces)for(const level of levels){const hit=[];for(let k=0;k<3;k++){const a=f[k],b=f[(k+1)%3],x=field[a],y=field[b];if((x<level)!==(y<level))hit.push(mix(m.v[a],m.v[b],(level-x)/(y-x)));}if(hit.length===2)out.push(hit);}return out;}
function coordinateTests(c,m,co){
 const errors=[],walk=[],insets=[];let ambiguous=0,total=0,missing=0;const stride=Math.max(1,Math.floor(m.v.length/36));
 for(let i=0;i<m.v.length;i+=stride){const e=co.nearest[i],V=co.chartValues(e),r=co.point(e,"medial",V.S[i],V.T[i],false);total++;if(r){errors.push(dist(r.p,m.v[i]));if(r.ambiguity)ambiguous++;if(r.error>1e-8)missing++;}else missing++;
  const f=co.fields[e],p=m.v[i],q=co.boundaryPoint(e,f.s[i]).p;let exact=null;
  if(c.sphere)exact=Math.acos(clamp(dot(unit(p),unit(q)),-1,1));else if(c.cylinder)exact=Math.hypot(Math.acos(clamp((p[0]*q[0]+p[1]*q[1])/Math.max(1e-12,Math.hypot(p[0],p[1])*Math.hypot(q[0],q[1])),-1,1)),p[2]-q[2]);else if(c.h===flat&&c.convex)exact=dist(p,q);
  if(exact!==null)walk.push(f.d[i]-exact);
 }
 if(c.h===flat&&c.convex)for(let i=0;i<m.v.length;i+=stride){const d=Math.min(...m.C.segments.map(s=>segmentFoot(m.p[i],m.C.P[s.a],m.C.P[s.b]).d))*m.C.frame.scale;insets.push(co.distances[i]-d);}
 return {coord:errors.length?100*rms(errors)/m.C.frame.scale:null,walk:walk.length?100*rms(walk)/m.C.frame.scale:null,inset:insets.length?100*rms(insets)/m.C.frame.scale:null,ambiguity:100*ambiguous/Math.max(1,total),missingChart:100*missing/Math.max(1,total)};
}
// Derived discretizations share the continuous evaluator; no refitting.
function retessellate(m,res,controls=null){
 let C=m.C,loops=m.loops;if(controls){try{loops=m.method==="boundary"?sampleBoundary(controls,Math.max(24,Math.min(48,res))):sampleDerived(controls,Math.max(24,Math.min(48,res)));C=chart(loops,m.C.frame);}catch(e){C=m.C;loops=m.loops;}}
 try{const T=triangulate(C.paths,res),v=T.p.map(p=>m.evaluate(...p)),normals=T.p.map(p=>m.normal(...p));if(v.some(p=>!p)||normals.some(n=>!n))return m;return {...m,...T,C,loops,v,normals};}catch(e){return m;}
}
function displayMesh(m,level=2){
 if(!m)return null;let p=m.p.map(q=>q.slice()),faces=m.faces.map(f=>f.slice()),v=m.v.map(q=>q.slice()),normals=m.normals.map(q=>q.slice());
 for(let l=0;l<level;l++){const edges=new Map(),F=[];
  function mid(a,b){const k=key(a,b);if(edges.has(k))return edges.get(k);const q=mix(p[a],p[b],.5),P=m.evaluate(...q),N=m.normal(...q),i=p.length;p.push(q);v.push(P||mix(v[a],v[b],.5));normals.push(N||unit(mix(normals[a],normals[b],.5)));edges.set(k,i);return i;}
  for(const [a,b,c] of faces){const x=mid(a,b),y=mid(b,c),z=mid(c,a);F.push([a,x,z],[x,b,y],[z,y,c],[x,y,z]);}faces=F;
 }
 return {v,normals,faces,loops:m.loops,kind:m.kind,degree:m.degree};
}
function traceMedial(m,co,controls,edge,s,t,absolute=null){
 const e=controls.flat()[edge];if(!e)return null;s=clamp(s);const P=edgePosition(e,s),T=edgeTangent(e,s),f=m.C.frame,q=f.local(P),xy=q.slice(0,2),N=m.normal(...xy);if(!N)return null;
 const insideDomain=p=>inside(p,m.C.paths[0])&&!m.C.paths.slice(1).some(r=>inside(p,r));
 const crossDir=unit(cross(N,T)),dir=[dot(crossDir,f.u),dot(crossDir,f.v)],eps=2e-4;
 const inward=d=>[eps,.001,.003,.007].some(a=>insideDomain(add(xy,mul(d,a))));
 if(!inward(dir)){dir[0]*=-1;dir[1]*=-1;}
 // At exact corners the normal ray can leave the domain immediately.
 if(!inward(dir))return null;
 function slope(x,y){const n=m.normal(x,y),d=n&&dot(n,f.n);if(!n||Math.abs(d)<1e-6)return null;return [-dot(n,f.u)/d,-dot(n,f.v)/d];}
 function rhs(X){const [x,y,u,v]=X,g=slope(x,y),h=2e-5;if(!g)return null;const a=slope(x+h,y),b=slope(x-h,y),c=slope(x,y+h),d=slope(x,y-h);if(!a||!b||!c||!d)return null;
  const xx=(a[0]-b[0])/(2*h),yy=(c[1]-d[1])/(2*h),xy=((a[1]-b[1])+(c[0]-d[0]))/(4*h),k=(u*u*xx+2*u*v*xy+v*v*yy)/(1+dot(g,g));return [u,v,-g[0]*k,-g[1]*k];}
 function advance(X,h){const a=rhs(X);if(!a)return null;const b=rhs(add(X,mul(a,h/2)));if(!b)return null;const c=rhs(add(X,mul(b,h/2)));if(!c)return null;const d=rhs(add(X,mul(c,h)));if(!d)return null;return add(X,mul(add(add(a,mul(b,2)),add(mul(c,2),d)),h/6));}
 function gap(p){const a=locate(m,p);if(!a)return null;const values=co.fields.map(g=>a.f.reduce((v,i,k)=>v+a.w[k]*g.d[i],0));return Math.min(...values.filter((_,i)=>i!==edge))-values[edge];}
 const g=slope(...xy);if(!g)return null;const v=mul(dir,1/Math.sqrt(dot(dir,dir)+dot(g,dir)**2)),X0=[...xy,...v],origin=m.evaluate(...xy);if(!origin)return null;
 let X=X0,L=0,reason="integration limit",samples=[{xy:xy.slice(),p:origin,d:0}];const ds=.004,limit=1.6;
 for(let i=0;i<Math.ceil(limit/ds);i++){let next=advance(X,ds);if(!next){reason="singular evaluator";break;}const p=next.slice(0,2),valid=insideDomain(p),delta=valid?gap(p):null;
  // The continuous ray is stopped at an approximate equal-distance
  // frontier. Bisection removes step-size-dependent overshoot.
  if(!valid||delta===null||(i>1&&delta<0)){
   let lo=0,hi=ds;for(let k=0;k<14;k++){const mid=(lo+hi)/2,Y=advance(X,mid),q=Y?.slice(0,2),a=q&&insideDomain(q)?gap(q):null;if(a!==null&&a>=-1e-8)lo=mid;else hi=mid;}
   if(lo>1e-8){next=advance(X,lo);const p=next.slice(0,2),P=m.evaluate(...p);if(P){L+=lo*f.scale;samples.push({xy:p,p:P,d:L});}}
   reason="sampled medial frontier";break;
  }
  const P=m.evaluate(...p);if(!P){reason="evaluation failed";break;}X=next;L+=ds*f.scale;samples.push({xy:p,p:P,d:L});
 }
 if(samples.length<2||L<1e-8)return null;
 function at(d){d=clamp(d,0,L);let i=samples.findIndex(p=>p.d>=d);if(i<=0)return samples[0];const a=samples[i-1],b=samples[i],q=mix(a.xy,b.xy,(d-a.d)/(b.d-a.d||1));return {xy:q,p:m.evaluate(...q),d};}
 const wanted=absolute==null?clamp(t)*L:Math.max(0,absolute),target=at(wanted),diff=differential(m,...target.xy);if(!diff)return null;
 const path=samples.filter(p=>p.d<target.d).concat([target]),chartPath=path.map(p=>p.xy),length=path.reduce((s,p,i)=>i?s+dist(p.p,path[i-1].p):0,0);
 return {...diff,xy:target.xy,s,t:target.d/L,distance:target.d,reach:L,path:path.map(p=>p.p),chartPath,pathLength:length,reason,clamped:wanted>L,ray:samples.map(p=>p.p),rayXY:samples.map(p=>p.xy),levels:[.2,.4,.6,.8,1].map(t=>at(t*L))};
}
function serial(m){if(!m)return null;return {v:m.v,faces:m.faces,p:m.p,normals:m.normals,nb:m.nb,adj:m.adj,rings:m.rings,loops:m.loops,kind:m.kind,degree:m.degree,C:{P:m.C.P,E:m.C.E,segments:m.C.segments,frame:{scale:m.C.frame.scale},Z:m.C.Z,slopes:m.C.slopes}};}
return {METHODS,cases,sourceLoops,source,sourceNormal,reference,build,run,tiltRibbon,controlLoops,editPair,sourceControls,sampleControls,sampleDerived,controlsFromSamples,deriveCorners,positionLoops,boundaryControls,sampleBoundary,editBoundary,resizeBoundary,edgePosition,edgeTangent,editControls,resizeControls,differential,coordinates,coordinateTests,isolines,serial,dist,sub,add,mul,dot,cross,unit,len,avg,angle,scaleOf,dev,splitLoops,extendLoops,segmented,triangulate,boundaryError,seamScore,referenceScore,retessellate,displayMesh,traceMedial};
})();
const Cage = (function cageEngine(RS){
 const {add,sub,mul,dot,cross,unit,len,avg,dist}=RS;
 const eps=1e-8,clamp=x=>Math.max(-1,Math.min(1,x)),mix=(a,b,t)=>add(mul(a,1-t),mul(b,t)),key=(a,b)=>Math.min(a,b)+":"+Math.max(a,b);
 const project=(d,n)=>sub(d,mul(n,dot(d,n)));
 function checked(v,msg){if(len(v)<eps)throw Error(msg);return unit(v)}
 function arc(A,B,T){
  let V=sub(B,A),L=len(V);if(L<eps)throw Error("Coincident arc endpoints");
  let q=project(V,T),h=len(q),f=dot(V,T);
  if(h<eps*L){if(f<=0)throw Error("Arc reverses along chord");return {radius:Infinity,at:u=>mix(A,B,u),tan:()=>T};}
  let U=unit(q),r=L*L/(2*h),theta=2*Math.atan2(h,f);
  return {radius:r,at:u=>add(A,add(mul(T,r*Math.sin(theta*u)),mul(U,r*(1-Math.cos(theta*u))))),tan:u=>add(mul(T,Math.cos(theta*u)),mul(U,Math.sin(theta*u)))};
 }
 function biarc(A,B,T0,T1){
  const v=sub(B,A),L=dot(v,v),s=dot(v,add(T0,T1)),k=2*(1-clamp(dot(T0,T1)));
  if(L<eps*eps)throw Error("Coincident edge vertices");
  const denom=s+Math.sqrt(s*s+k*L);
  if(denom<eps*Math.sqrt(L))throw Error("No stable balanced biarc");
  const d=L/denom,M=mul(add(add(A,mul(T0,d)),sub(B,mul(T1,d))),.5);
  const a=arc(A,M,T0),b=arc(B,M,mul(T1,-1));
  const tangentError=Math.acos(clamp(dot(a.tan(1),mul(b.tan(1),-1))))*180/Math.PI;
  if(tangentError>.001)throw Error("Biarc tangent mismatch");
  return {radii:[a.radius,b.radius],tangentError,at:u=>u<=.5?a.at(2*u):b.at(2-2*u),tan:u=>u<=.5?a.tan(2*u):mul(b.tan(2-2*u),-1)};
 }
 function topology(m){
  const E=new Map();m.faces.forEach((f,i)=>f.forEach((a,j)=>{const b=f[(j+1)%f.length],k=key(a,b);if(!E.has(k))E.set(k,{key:k,a:Math.min(a,b),b:Math.max(a,b),faces:[],sharp:!!m.sharp[k],straight:!!m.straight?.[k]});E.get(k).faces.push(i)}));
  if(!m.faces.length)for(let i=1;i<m.v.length;i++)E.set(key(i-1,i),{key:key(i-1,i),a:i-1,b:i,faces:[],sharp:false,straight:!!m.straight?.[key(i-1,i)]});
  return [...E.values()];
 }
 function faceNormal(v,f){let n=[0,0,0];for(let i=0;i<f.length;i++)n=add(n,cross(v[f[i]],v[f[(i+1)%f.length]]));return checked(n,"Degenerate face");}
 function polyTangents(v){
  if(v.length===2)return v.map(()=>checked(sub(v[1],v[0]),"Coincident points"));
  return v.map((p,i)=>{
   const j=Math.max(0,Math.min(i-1,v.length-3)),A=v[j],B=v[j+1],C=v[j+2],a=sub(B,A),b=sub(C,A),w=cross(a,b),l=dot(w,w);
   const forward=i===v.length-1?sub(p,v[i-1]):sub(v[i+1],p);
   if(l<eps*eps*dot(a,a)*dot(b,b))return checked(forward,"Coincident polyline points");
   const center=add(A,mul(add(mul(cross(b,w),dot(a,a)),mul(cross(w,a),dot(b,b))),1/(2*l)));
   let t=unit(cross(w,sub(p,center)));if(dot(t,forward)<0)t=mul(t,-1);return t;
  });
 }
 function build(m,res=12,samples=12){
  const v=m.v,E=topology(m),errors=[],warnings=[],normals=[],edges=[],patches=[],creaseTangents=new Map(),boundaryTangents=new Map(),endpointTangents=new Map();
  // A two-edge feature chain is smooth unless two prescribed lines form a corner.
  // A single prescribed line fixes the tangent of the adjoining interpolated edge.
  const incidentAt=i=>E.filter(e=>e.a===i||e.b===i);
  const chord=(e,i)=>sub(v[e.a===i?e.b:e.a],v[i]);
  function chainTangent(i,inc){
   if(inc.length!==2)return null;
   const lines=inc.filter(e=>e.straight);
   if(lines.length===2)return null;
   if(lines.length===1)return checked(chord(lines[0],i),"Degenerate straight edge");
   return polyTangents([add(v[i],chord(inc[0],i)),v[i],add(v[i],chord(inc[1],i))])[1];
  }
  for(let i=0;i<v.length;i++){
   const inc=incidentAt(i),crease=inc.filter(e=>e.sharp&&e.faces.length===2),boundary=inc.filter(e=>e.faces.length===1);
   for(const [chain,map] of [[crease,creaseTangents],[boundary,boundaryTangents]])try{
    const t=chainTangent(i,chain);if(t)map.set(i,t);
   }catch(e){warnings.push("Vertex "+(i+1)+": "+e.message);}
  }
  const fn=m.faces.map((f,i)=>{try{return faceNormal(v,f)}catch(e){errors.push("Face "+(i+1)+": "+e.message);return null}});
  const corners=new Map(),cornerKey=(i,f)=>i+":"+f;
  for(let i=0;i<v.length;i++){
   const remaining=new Set(m.faces.map((f,j)=>f.includes(i)&&fn[j]?j:-1).filter(x=>x>=0));
   while(remaining.size){
    const group=[remaining.values().next().value];remaining.delete(group[0]);
    for(let j=0;j<group.length;j++)for(const e of E)if(!e.sharp&&(e.a===i||e.b===i)&&e.faces.includes(group[j]))for(const f of e.faces)if(remaining.delete(f))group.push(f);
    let n=[0,0,0];for(const j of group){const f=m.faces[j],k=f.indexOf(i),u=unit(sub(v[f[(k+f.length-1)%f.length]],v[i])),w=unit(sub(v[f[(k+1)%f.length]],v[i]));n=add(n,mul(fn[j],Math.acos(clamp(dot(u,w)))));}
    if(len(n)<eps){errors.push("Vertex "+(i+1)+": undefined normal");continue;}n=unit(n);const constraints=incidentAt(i).filter(e=>e.straight&&e.faces.some(f=>group.includes(f))).map(e=>unit(chord(e,i)));
    for(const t of [creaseTangents.get(i),boundaryTangents.get(i)])if(t)constraints.push(t);
    if(constraints.length){const a=constraints[0],b=constraints.find(t=>len(cross(a,t))>eps);if(b){const q=unit(cross(a,b));n=dot(q,n)<0?mul(q,-1):q;if(constraints.some(t=>Math.abs(dot(n,t))>1e-5))warnings.push("Vertex "+(i+1)+": edge constraints do not share a tangent plane.");}else if(len(project(n,a))>eps)n=unit(project(n,a));}for(const j of group)corners.set(cornerKey(i,j),n);normals.push({i,n});
   }
  }
  let tangents=null;
  if(!m.faces.length){tangents=polyTangents(v);for(let i=0;i<v.length;i++){const inc=incidentAt(i),t=inc.length===1&&inc[0].straight?unit(chord(inc[0],i)):chainTangent(i,inc);if(t&&inc.some(e=>e.straight)){const forward=i===v.length-1?sub(v[i],v[i-1]):sub(v[i+1],v[i]);tangents[i]=dot(t,forward)<0?mul(t,-1):t;}
   let j=Math.max(0,Math.min(i-1,v.length-3)),n=v.length>2?unit(cross(sub(v[j+1],v[j]),sub(v[j+2],v[j]))):[0,0,0];if(len(n)>eps)normals.push({i,n:unit(cross(tangents[i],n))});
  }}
  for(const e of E)try{
   if(e.faces.length>2)throw Error("Non-manifold edge");
   const A=v[e.a],B=v[e.b],D=checked(sub(B,A),"Zero-length edge"),get=(i,f)=>corners.get(cornerKey(i,f));
   function tangent(i){if(e.straight)return D;if(tangents)return tangents[i];const ct=(e.faces.length===1&&boundaryTangents.get(i))||(e.sharp&&creaseTangents.get(i));if(ct)return dot(ct,D)<0?mul(ct,-1):ct;
    const ns=e.faces.map(f=>get(i,f));if(ns.some(n=>!n))throw Error("Missing vertex normal");
    if(e.sharp&&ns.length===2){let x=cross(ns[0],ns[1]);if(len(x)>eps){x=unit(x);return dot(x,D)<0?mul(x,-1):x;}}
    let t=project(D,ns[0]);if(len(t)<eps){const straight=incidentAt(i).find(q=>q.straight&&len(project(chord(q,i),ns[0]))>eps);if(straight)t=project(mul(chord(straight,i),i===e.a?-1:1),ns[0]);if(len(t)<eps)throw Error("Chord perpendicular to tangent plane");warnings.push("Edge "+e.key+": tangent derived from adjoining straight edge.");}return unit(t);
   }
   const T0=tangent(e.a),T1=tangent(e.b),c=biarc(A,B,T0,T1);endpointTangents.set(e.key,[T0,T1]);const p=Array.from({length:samples+1},(_,i)=>c.at(i/samples));
   p[0]=A.slice();p[samples]=B.slice();const ribbons={};
   for(const f of e.faces){const a=get(e.a,f),b=get(e.b,f);ribbons[f]=p.map((_,i)=>{const t=i/samples;return checked(project(mix(a,b,t),c.tan(t)),"Undefined edge normal");});}
   edges.push({...e,p,ribbons,radii:c.radii.map(x=>Number.isFinite(x)?x:null),joinError:c.tangentError});
  }catch(err){errors.push("Edge "+e.key+": "+err.message);edges.push({...e,p:[v[e.a],v[e.b]],error:err.message});}
  let boundaryError=0,seamError=0,normalError=0,valid=0,referenceError=null,creaseError=null,boundaryTangentError=null,polylineTangentError=null;
  for(const [i] of creaseTangents){const inc=E.filter(e=>e.sharp&&(e.a===i||e.b===i));if(inc.every(e=>endpointTangents.has(e.key))){const a=inc.map(e=>{const t=endpointTangents.get(e.key);return e.a===i?t[0]:mul(t[1],-1)});creaseError=Math.max(creaseError??0,Math.acos(clamp(-dot(a[0],a[1])))*180/Math.PI);}}
  for(const [i] of boundaryTangents){const inc=E.filter(e=>e.faces.length===1&&(e.a===i||e.b===i));if(inc.every(e=>endpointTangents.has(e.key))){const a=inc.map(e=>{const t=endpointTangents.get(e.key);return e.a===i?t[0]:mul(t[1],-1)});boundaryTangentError=Math.max(boundaryTangentError??0,Math.acos(clamp(-dot(a[0],a[1])))*180/Math.PI);}}
  if(!m.faces.length)for(let i=1;i<v.length-1;i++){const inc=incidentAt(i);if(inc.length===2&&!inc.every(e=>e.straight)&&inc.every(e=>endpointTangents.has(e.key))){const a=inc.map(e=>{const t=endpointTangents.get(e.key);return e.a===i?t[0]:mul(t[1],-1)});polylineTangentError=Math.max(polylineTangentError??0,Math.acos(clamp(-dot(a[0],a[1])))*180/Math.PI);}}
  // Reconcile each face corner using the two actual boundary tangents. Straight-edge constraints may imply a corner; vertices have no continuity flags.
  const edgeMap=new Map(edges.map(e=>[e.key,e]));
  for(let j=0;j<m.faces.length;j++){const f=m.faces[j];for(let k=0;k<f.length;k++){const i=f[k],prev=f[(k+f.length-1)%f.length],next=f[(k+1)%f.length],a=edgeMap.get(key(prev,i)),b=edgeMap.get(key(i,next));if(a.error||b.error)continue;const ta=endpointTangents.get(a.key),tb=endpointTangents.get(b.key),u=a.a===i?ta[0]:mul(ta[1],-1),w=b.a===i?tb[0]:mul(tb[1],-1),raw=cross(w,u);if(len(raw)<eps)continue;let n=unit(raw);if(dot(n,fn[j])<0)n=mul(n,-1);const ai=a.a===i?0:a.p.length-1,bi=b.a===i?0:b.p.length-1;if(RS.angle(a.ribbons[j][ai],n)>.01||RS.angle(b.ribbons[j][bi],n)>.01){warnings.push("Face "+(j+1)+", vertex "+(i+1)+": incompatible endpoint tangent planes.");}a.ribbons[j][ai]=n;b.ribbons[j][bi]=n;}}
  // Reinterpolate edge normal fields from reconciled endpoints, projected against sampled analytic tangents. A shared smooth edge uses a single field only if its endpoint planes agree.
  for(const e of edges){if(e.error||!e.faces.length)continue;const [T0,T1]=endpointTangents.get(e.key),c=biarc(v[e.a],v[e.b],T0,T1);if(!e.sharp&&e.faces.length===2){const [a,b]=e.faces.map(f=>e.ribbons[f]);for(const k of [0,a.length-1])if(RS.angle(a[k],b[k])>.01)warnings.push("Smooth edge "+e.key+": incompatible corner normals at vertex "+(k?e.b+1:e.a+1)+".");}
   for(const f of e.faces){const a=e.ribbons[f][0],b=e.ribbons[f].at(-1);e.ribbons[f]=e.p.map((_,i)=>{const t=i/(e.p.length-1),n=project(mix(a,b,t),c.tan(t));return len(n)>eps?unit(n):e.ribbons[f][i]});}}
  // Display the actual derived corner normals rather than stale fan averages.
  if(m.faces.length){normals.length=0;for(const e of edges)if(!e.error)for(const f of e.faces)for(const [i,n] of [[e.a,e.ribbons[f][0]],[e.b,e.ribbons[f].at(-1)]])if(!normals.some(q=>q.i===i&&dot(q.n,n)>.999999))normals.push({i,n});}
  const built=new Map(),byKey=new Map(edges.map(e=>[e.key,e]));
  for(let j=0;j<m.faces.length;j++)try{
   const f=m.faces[j],loop=f.map((a,i)=>{const b=f[(i+1)%f.length],e=byKey.get(key(a,b));if(e.error)throw Error("Invalid boundary edge");return {p:a===e.a?e.p:[...e.p].reverse(),n:a===e.a?e.ribbons[j]:[...e.ribbons[j]].reverse()};});
   const r=RS.build([loop],"derived",res),points=loop.flatMap(e=>e.p.slice(0,-1)),ns=loop.flatMap(e=>e.n.slice(0,-1));
   for(let i=0;i<points.length;i++){boundaryError=Math.max(boundaryError,dist(points[i],r.v[i]));normalError=Math.max(normalError,RS.angle(ns[i],r.normals[i]));}
   const vertices=r.v.map((p,i)=>i<points.length?points[i]:p);
   patches.push({face:j,v:vertices,faces:r.faces,normals:r.normals,kind:r.kind});built.set(j,r);valid++;
  }catch(err){errors.push("Face "+(j+1)+": "+err.message);}
  for(const e of edges)if(!e.sharp&&!e.error&&e.faces.length===2&&e.faces.every(f=>built.has(f))){
   for(const p of e.p){let a=built.get(e.faces[0]).atWorld(p).n,b=built.get(e.faces[1]).atWorld(p).n;if(a&&b)seamError=Math.max(seamError,RS.angle(a,b));}
  }
  if(seamError>1)warnings.push("Smooth seam residual "+seamError.toFixed(2)+"° exceeds 1°; G1 not achieved.");
  if(m.reference&&patches.length){const pts=patches.flatMap(p=>p.v);referenceError=Math.max(...pts.map(p=>Math.abs((m.reference==="sphere"?len(p):Math.hypot(p[0],p[1]))-1)))*100;}
  return {v,faces:m.faces,edges,normals,patches,errors,warnings:[...new Set(warnings)],metrics:{valid,total:m.faces.length,boundaryError,normalError,seamError,referenceError,creaseError,boundaryTangentError,polylineTangentError}};
 }
 function demo(id){
  let v=[],faces=[],sharp={},straight={},reference=null;
  if(id==="arc")v=[[1,0,0],[Math.SQRT1_2,Math.SQRT1_2,0],[0,1,0]];
  else if(id==="polyline")v=[[-1,-.5,0],[-.4,.5,0],[.4,.7,.2],[1,-.3,0]];
  else if(id==="sphere"){v=[[1,0,0],[0,1,0],[-1,0,0],[0,-1,0],[0,0,1],[0,0,-1]];for(let i=0;i<4;i++){faces.push([4,i,(i+1)%4]);faces.push([5,(i+1)%4,i]);}reference="sphere";}
  else if(id==="cylinder"){for(let z of [-.8,.8])for(let i=0;i<4;i++)v.push([Math.cos(i*Math.PI/2),Math.sin(i*Math.PI/2),z]);for(let i=0;i<4;i++)faces.push([i,(i+1)%4,(i+1)%4+4,i+4]);reference="cylinder";}
  else if(id==="crease"){for(let z of [-.8,0,.8])for(let i=0;i<4;i++)v.push([Math.cos(i*Math.PI/2)*(z===0?1:.7),Math.sin(i*Math.PI/2)*(z===0?1:.7),z]);for(let j=0;j<2;j++)for(let i=0;i<4;i++)faces.push([j*4+i,j*4+(i+1)%4,(j+1)*4+(i+1)%4,(j+1)*4+i]);for(let i=0;i<4;i++)sharp[key(4+i,4+(i+1)%4)]=true;}
  else if(id==="mixed"){v=[[-1,0,0],[-.3,0,0],[.3,.7,0],[1,0,0]];straight={"0:1":true};}
  else if(id==="cube"){v=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];faces=[[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];for(const f of faces)f.forEach((a,i)=>sharp[key(a,f[(i+1)%f.length])]=true);}
  else if(id==="concave"){v=[[-1,-1,0],[1,-1,0],[1,0,0],[0,0,0],[0,1,0],[-1,1,0]];faces=[[0,1,2,3,4,5]];}
  else{v=[[-1,-1,0],[0,-1,.45],[1,-1,0],[-1,1,0],[0,1,.45],[1,1,.4]];faces=[[0,1,4,3],[1,2,5,4]];}
  if(id==="cube"||id==="concave")for(const f of faces)f.forEach((a,i)=>straight[key(a,f[(i+1)%f.length])]=true);return {v,faces,sharp,straight,reference};
 }
 return {build,demo,topology,biarc};
})(RS);
