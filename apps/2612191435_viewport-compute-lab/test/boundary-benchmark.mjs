import {performance} from 'node:perf_hooks';
import {point,line,boundaryPatch,coonsPatch,curveDefinition,evaluateSurface,boundaryPoint,intersectLinePatch,setBoundaryMeshCache,boundaryCacheMetrics,length,sub} from '../portable-project/core.ts';
const p=(v)=>point(...v),cases={planar:[[0,0,0],[2,0,0],[2,2,0],[0,2,0]],spatial:[[0,0,0],[2,0,0],[2,2,1],[0,2,0]]};
const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)];
const bench=(fn,n=25)=>{for(let i=0;i<5;i++)fn();return +median(Array.from({length:n},()=>{let t=performance.now();fn();return performance.now()-t})).toFixed(3)};
const report={units:'metres and milliseconds; median 25 after 5 warmups; source definitions use same four line boundaries, spatial interior laws differ'};
for(const [name,v] of Object.entries(cases)){
 const points=v.map(p),edges=points.map((a,i)=>line(a,points[(i+1)%4])),patch=()=>boundaryPatch(edges),coons=()=>coonsPatch(edges[0],edges[1],line(points[3],points[2]),line(points[0],points[3]));
 const x=patch(),y=coons(),a=x.definition,b=y.definition;
 const uv=[];for(let i=0;i<49;i++)for(let j=0;j<49;j++)uv.push([.5+(i/48-.5)*.4,.5+(j/48-.5)*.4]);
 let deviation=0;for(let i=0;i<4;i++)for(const t of [0,.13,.31,.67,.89,1]){const q=a.domain[i],r=a.domain[(i+1)%4];if(!a.planar)deviation=Math.max(deviation,length(sub(boundaryPoint(a,q[0]+(r[0]-q[0])*t,q[1]+(r[1]-q[1])*t),edges[i].definition?(()=>{const d=a.edges[i];return d.type==='line'?d.start.map((n,k)=>n+(d.end[k]-n)*t):[0,0,0]})():[0,0,0])))}
 const q=boundaryPoint(a,.5,.5),segment=line(p([q[0],q[1],q[2]-2]),p([q[0],q[1],q[2]+2]));
 report[name]={samples:uv.length,patchEvaluationMs:bench(()=>uv.forEach(([u,v])=>evaluateSurface(a,u,v))),coonsEvaluationMs:bench(()=>uv.forEach(([u,v])=>evaluateSurface(b,u,v))),
 patchColdMs:bench(()=>{setBoundaryMeshCache(new Map());patch()}),patchWarmMs:bench(patch),coonsRebuildMs:bench(coons),
 patchDefinitionBytes:Buffer.byteLength(JSON.stringify(a)),coonsDefinitionBytes:Buffer.byteLength(JSON.stringify(b)),patchPreviewFaces:x.geometry.length,coonsPreviewFaces:y.geometry.length,
 queryMs:bench(()=>intersectLinePatch(segment,x)),spatialBoundaryDeviationM:a.planar?null:deviation}
}
console.log(JSON.stringify(report,null,2));

