import {intersectLinePatch,discoverPatches,patchNetwork,boundaryPatch,mixedCurve,point,line,rail,cubicBezier,interpolateSpline,arc,circle,reverseCurve,polyline,chord,mapCurveDefinition,definedCurve,curveDefinition,curveDerivative,curveLength,curveTolerance,normalizedParameter,sample,loft,multiSectionLoft,surfaceDefinition,evaluateSurface,surfacePartials,definedSurface,mapSurfaceDefinition,surfaceCell,surfaceNormalAt,approximateSurfaceArea,coonsPatch,fourCornerPatch,extrusionSurface,closedExtrusion,isClosedCurve,grid,onLoft,extrudeQuad,add,sub,mul,cross,dot,length,unit,frame,framedPlane,plane,planeFromPoints,intersection,view,page,camera,type V,type Value,type Point,type Curve,type Plane,type Frame,type Loft,type Surface,type SurfaceInput,type Grid,type Cell,type Member,type Primitive,type Quad,type Command,type Port,type Guide,type PageItem,type Camera,memberAt,memberEntries,pathKey,isMemberSelection,selectionEntries,containsPath,type MemberPath,type MemberSelection} from './core.ts';
export {intersectLinePatch,discoverPatches,patchNetwork,boundaryPatch,mixedCurve,point,line,rail,cubicBezier,interpolateSpline,arc,circle,reverseCurve,polyline,chord,loft,multiSectionLoft,coonsPatch,fourCornerPatch,grid,plane,planeFromPoints,intersection,camera,view,page} from './core.ts';

export type Vector=Value&{kind:'vector';p:V};
export function vector(x:number,y:number,z:number):Vector{
 const p:V=[x,y,z];if(!p.every(Number.isFinite)||length(p)<1e-8)throw Error('Direction must be nonzero');
 return {kind:'vector',p,geometry:[{type:'line',points:[[0,0,0],p]}],properties:{x,y,z}};
}
export function lineToVector(c:Curve):Vector{
 const def=c.definition;
 if(def?.type!=='line')throw Error('Choose an exact straight segment; use Chord explicitly for a bent curve');
 return vector(...sub(def.end,def.start))
}
// Curve evaluation returns real named values, intentionally not a new object type.
export function evaluateCurveAt(curve:Curve,parameter:number){
 const t=normalizedParameter(parameter),p=point(...sample(curve,t)),def=curveDefinition(curve),derivative=curveDerivative(def,t);
 const magnitude=derivative?length(derivative):0;
 const tangent=derivative&&magnitude>curveTolerance?vector(...unit(derivative)):undefined;
 const seam=def.type==='arc'&&Math.abs(Math.abs(def.sweep)-Math.PI*2)<1e-9&&(t===0||t===1);
 return {point:p,...(tangent?{tangent}:{}),parameter:t,...(derivative?{derivativeMagnitude:magnitude}:{}),tangentStatus:tangent?(seam?'unit direction (smooth periodic seam)':'unit direction'):derivative?'zero derivative':'undefined at polyline corner or closed seam'}
}
export function evaluateCurveFrame(curve:Curve,parameter:number,up:Vector,width:number,height:number):ReturnType<typeof evaluateCurveAt>&{frame?:Plane;frameStatus:string}{
 const hit=evaluateCurveAt(curve,parameter);
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Use positive frame dimensions');
 if(!hit.tangent)return {...hit,frameStatus:'undefined: no tangent'};
 const right=cross(unit(up.p),hit.tangent.p);
 if(length(right)<=curveTolerance)return {...hit,frameStatus:'undefined: up is parallel to tangent'};
 const plane=framedPlane(frame(hit.point.p,right,up.p),width,height);
 return {...hit,frame:plane,frameStatus:'Z follows tangent; Y points toward up'}
}
export function evaluateSurfaceAt(surface:SurfaceInput,u:number,v:number,width=1,height=1):{point:Point;u:number;v:number;tangentU?:Vector;tangentV?:Vector;normal?:Vector;frame?:Plane;diagnostics:string[]}{
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Use positive frame dimensions');
 const def=surfaceDefinition(surface),p=point(...evaluateSurface(def,u,v)),d=surfacePartials(def,u,v),diagnostics=[...d.diagnostics];
 const tangentU=d.u&&length(d.u)>curveTolerance?vector(...unit(d.u)):undefined,tangentV=d.v&&length(d.v)>curveTolerance?vector(...unit(d.v)):undefined;
 const n=tangentU&&tangentV?cross(tangentU.p,tangentV.p):undefined,normal=n&&length(n)>curveTolerance?vector(...unit(n)):undefined;
 if(!normal)diagnostics.push('Singular surface normal: U/V derivatives are missing, zero or parallel');
 const local=normal&&tangentU&&tangentV?framedPlane(frame(p.p,tangentU.p,tangentV.p),width,height):undefined;
 return {point:p,u:normalizedParameter(u),v:normalizedParameter(v),...(tangentU?{tangentU}:{}),...(tangentV?{tangentV}:{}),...(normal?{normal}:{}),...(local?{frame:local}:{}),diagnostics}
}
export function measureCurveLength(curve:Curve,tolerance=1e-6){return curveLength(curveDefinition(curve),tolerance)}
export function divideCurve(curve:Curve,segments:number){
 if(!Number.isInteger(segments)||segments<1||segments>1000)throw Error('Use 1-1000 parameter divisions');
 return divideCurveAtParameters(curve,Array.from({length:segments+1},(_,i)=>i/segments))
}
export function divideCurveAtParameters(curve:Curve,parameters:number[]){
 if(!Array.isArray(parameters)||!parameters.length||parameters.length>1001)throw Error('Use 1-1001 normalized parameters');
 return parameters.map(parameter=>{const t=normalizedParameter(parameter),p=point(...sample(curve,t));return {...p,properties:{...p.properties,parameter:t}}})
}
export function extrudeOpenCurve(profile:Curve,direction:Vector):Surface{
 if(isClosedCurve(profile))throw Error('Use Extrude closed profile for a closed curve');
 return extrusionSurface(profile,direction.p)
}
export function extrudeClosedProfile(profile:Curve,direction:Vector){return closedExtrusion(profile,direction.p)}
export function pointOnCurve(curve:Curve,parameter:number):Point{return point(...sample(curve,parameter))}
export function pointOnPlane(plane:Plane,u:number,v:number,w=0):Point{
 if(![u,v,w].every(Number.isFinite))throw Error('Use finite local metre coordinates');
 return point(...add(plane.frame.origin,add(add(mul(plane.frame.x,u),mul(plane.frame.y,v)),mul(plane.frame.z,w))))
}
export function vectorLine(origin:Point,direction:Vector,distance:number):Curve{
 if(!Number.isFinite(distance)||distance<=0)throw Error('Positive length required');
 const result=line(origin,point(...add(origin.p,mul(unit(direction.p),distance))));
 return {...result,properties:{...result.properties,method:'vector line',distance}};
}
// General subdivision consumes any compatible sampled surface.
type NamedGuide=Guide&{primary?:boolean};
type GuideRecord=Record<string,{at:number;primary?:boolean}>;
type Edge={id:string;a:V;b:V;axis:'vertical'|'cross';primary:boolean;normal:V;normalMethod:string};
type GuideGrid=Grid&{edges:Edge[];surface:SurfaceInput;bays:NamedGuide[];divisions:NamedGuide[]};
function sortedGuides(data:GuideRecord):NamedGuide[]{
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Use a named record of guide properties');
 const guides=Object.entries(data).map(([id,row])=>{
  if(!id||id.includes('/')||!row||typeof row.at!=='number'||!Number.isFinite(row.at)||row.at<0||row.at>1||row.primary!==undefined&&typeof row.primary!=='boolean')throw Error('Guide '+id+': use a stable name, numeric at in [0,1] and optional boolean primary');
  return {id,at:row.at,primary:row.primary??false}
 }).sort((a,b)=>a.at-b.at);
 if(guides.length<2||guides.some((g,i)=>i>0&&g.at<=guides[i-1].at))throw Error('Use at least two distinct guide positions');
 return guides
}
function makeGrid(surface:SurfaceInput,bays:NamedGuide[],divisions:NamedGuide[]):GuideGrid{
 const members:Cell[]=[],edges=new Map<string,Edge>(),def=surfaceDefinition(surface);
 function edge(id:string,a:V,b:V,axis:Edge['axis'],primary:boolean,u:number,v:number,fallback:V){
  if(edges.has(id))return;const normal=surfaceNormalAt(def,u,v);edges.set(id,{id,a,b,axis,primary,normal:normal??fallback,normalMethod:normal?'evaluated UV edge midpoint':'adjacent evaluated cell normal (edge singular)'})
 }
 for(let j=1;j<divisions.length;j++)for(let i=1;i<bays.length;i++){
  const a=bays[i-1],b=bays[i],c=divisions[j-1],d=divisions[j],id='F/'+[a.id,b.id,c.id,d.id].join('/');
  const cell=surfaceCell(surface,id,a.at,b.at,c.at,d.at,.22),{corners,normal}=cell;members.push(cell);
  edge('U/'+[a.id,c.id,a.id,d.id].join('/'),corners[0],corners[3],'vertical',!!a.primary,a.at,(c.at+d.at)/2,normal);
  edge('U/'+[b.id,c.id,b.id,d.id].join('/'),corners[1],corners[2],'vertical',!!b.primary,b.at,(c.at+d.at)/2,normal);
  edge('W/'+[a.id,c.id,b.id,c.id].join('/'),corners[0],corners[1],'cross',false,(a.at+b.at)/2,c.at,normal);
  edge('W/'+[a.id,d.id,b.id,d.id].join('/'),corners[3],corners[2],'cross',false,(a.at+b.at)/2,d.at,normal);
 }
 return {kind:'collection',members,surface,bays,divisions,edges:[...edges.values()],properties:{count:members.length,edges:edges.size,normalMethod:'evaluated UV centers and edge midpoints',measurementMethod:'width = chord m; area = 8x8 independent UV triangles m²'}}
}
export function evaluateCellCenter(value:Member,width=1,height=1){
 const cell=value as Cell|undefined;if(!cell||cell.kind!=='cell')throw Error('Selected grid cell address no longer resolves; choose a surviving cell');
 if(!cell.surfacePoint||!cell.surfaceFrame)throw Error('Cell has no evaluated UV center; rebuild it using a mathematical surface grid');
 return {point:point(...cell.surfacePoint),normal:vector(...cell.normal),frameX:vector(...cell.surfaceFrame.x),frameY:vector(...cell.surfaceFrame.y),frame:framedPlane(cell.surfaceFrame,width,height),u:Number(cell.properties.u),v:Number(cell.properties.v),method:'evaluated UV center (frame Y orthogonalized)'}
}
export function measureSurfaceArea(surface:SurfaceInput,segments=32){return {areaM2:approximateSurfaceArea(surfaceDefinition(surface),0,1,0,1,segments),method:'UV chord-triangle sampling',segmentsPerDirection:segments,units:'m²'}}
export function guideGrid(surface:SurfaceInput,bays:GuideRecord,divisions:GuideRecord){return makeGrid(surface,sortedGuides(bays),sortedGuides(divisions))}
export function subdivide(surface:SurfaceInput,columns:number,rows:number){
 if(!Number.isInteger(columns)||!Number.isInteger(rows)||columns<1||rows<1||columns>40||rows>24)throw Error('Use 1–40 columns and 1–24 rows.');
 return makeGrid(surface,Array.from({length:columns+1},(_,i)=>({id:'b'+i,at:i/columns})),Array.from({length:rows+1},(_,i)=>({id:'d'+i,at:i/rows})));
}
export function subdivideSurfaces(surfaces:SurfaceInput[],columns:number,rows:number){
 return Object.fromEntries(surfaces.map((surface,index)=>{
  const grid=subdivide(surface,columns,rows);
  return ['surface'+(index+1),{
    cells:Object.fromEntries(grid.members.map(cell=>[cell.id,cell])),
    edges:Object.fromEntries(grid.edges.map(edge=>[edge.id,{...line(point(...edge.a),point(...edge.b)),properties:{axis:edge.axis,primary:edge.primary,lengthM:length(sub(edge.b,edge.a)),lengthMethod:'chord',normalMethod:edge.normalMethod}}]))
  }];
 }));
}
type Field=Value&{kind:'field';attractor?:V;radius?:number;near:number;far:number};
export function gradientField(near:number,far:number):Field{
 if(![near,far].every(x=>Number.isFinite(x)&&x>=0))throw Error('Depth must be nonnegative');
 return {kind:'field',near,far,properties:{mode:'gradient',near,far}};
}
export function distanceField(attractor:Point,radius:number,near:number,far:number):Field{
 if(!Number.isFinite(radius)||radius<=0)throw Error('Radius must be positive');
 return {...gradientField(near,far),attractor:attractor.p,radius,properties:{mode:'distance',radius,near,far}};
}
const center=(q:Quad)=>mul(q.reduce((a,b)=>add(a,b),[0,0,0] as V),.25);
export function blendColor(a:number,b:number,t:number){return [16,8,0].reduce((c,shift)=>c|(Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t)<<shift),0)}
export function panelize(cells:Grid,field:Field|number):Value{
 const members=cells.members.map(c=>{
  const t=typeof field==='number'?0:field.attractor?Math.min(1,length(sub(c.surfacePoint??center(c.corners),field.attractor))/field.radius!):Number(c.properties.u??0);
  const depth=typeof field==='number'?field:field.near+(field.far-field.near)*t;
  const color=typeof field==='number'?0x78abc9:blendColor(0xf8b65b,0x3b72b6,t);
  const q=c.corners.map(p=>add(center(c.corners),mul(sub(p,center(c.corners)),.95))) as Quad;
  return {id:c.id,kind:'panel',source:c.id,properties:{depthMm:depth*1000,fieldValue:t,color,width:length(sub(c.corners[1],c.corners[0])),widthMethod:'bottom chord (m)',sourceFaceAreaM2:c.properties.faceAreaM2,sourceSurfaceAreaApproxM2:c.properties.surfaceAreaApproxM2,normalMethod:c.properties.normalMethod??'legacy face normal',fieldSampling:field&&typeof field!=='number'&&field.attractor?(c.surfacePoint?'evaluated UV center':'legacy chord centroid'):'normalized U / constant'},geometry:extrudeQuad(q,c.normal,Math.max(.0001,depth),color)};
 });
 return {kind:'collection',members,properties:{count:members.length,assignmentMethod:'computed field (resampled per cell)'}};
}
const ref=(label:string,...accept:string[]):Port=>({label,kind:'reference',accept});
const num=(label:string,value=0):Port=>({label,kind:'number',default:value});
const str=(label:string,value:string,options?:string[]):Port=>({label,kind:'string',default:value,options});
export const extraGeometryCommands:Command[]=[
 {name:'vector',icon:'ArrowUpRight',label:'Vector',category:'Geometry',ports:[num('X',1),num('Y'),num('Z')],handle:'vector'},
 {name:'lineToVector',icon:'ArrowUpRight',label:'Line to vector',category:'Geometry',ports:[ref('Line','curve')]},
 {name:'pointOnCurve',icon:'LocateFixed',label:'Point on curve',category:'Geometry',ports:[ref('Curve','curve'),num('Parameter',.5)]},
 {name:'pointOnPlane',icon:'LocateFixed',label:'Point on workplane',category:'Geometry',ports:[ref('Plane','plane'),num('Local U (m)',0),num('Local V (m)',0),num('Local W (m)',0)]},
 {name:'vectorLine',icon:'ArrowRight',label:'Line from vector',category:'Geometry',ports:[ref('Origin','point'),ref('Direction','vector'),num('Length',2)],handles:[{label:'Move origin',mode:'point',argument:0},{label:'Rotate direction',mode:'vector',argument:1},{label:'Stretch length',mode:'length',argument:2}]},
 {name:'evaluateCurveAt',icon:'LocateFixed',label:'Evaluate curve',category:'Geometry',ports:[ref('Curve','curve'),num('Parameter',.5)]},
 {name:'evaluateCurveFrame',icon:'Frame',label:'Evaluate curve frame',category:'Geometry',ports:[ref('Curve','curve'),num('Parameter',.5),ref('Up direction','vector'),num('Frame width',1),num('Frame height',1)]},
 {name:'measureCurveLength',icon:'Ruler',label:'Curve length',category:'Data / Analysis',ports:[ref('Curve','curve'),num('Absolute tolerance (m)',.000001)]},
 {name:'divideCurve',icon:'Grid2X2',label:'Divide curve by count',category:'Collections',ports:[ref('Curve','curve'),num('Parameter segments',4)]},
 {name:'divideCurveAtParameters',icon:'Grid2X2',label:'Divide curve at parameters',category:'Collections',ports:[ref('Curve','curve'),{label:'Normalized parameters',kind:'json',default:[0,.25,.5,.75,1]}]},
 {name:'evaluateCellCenter',icon:'Frame',label:'Evaluate cell center',category:'Collections',ports:[ref('Cell','cell'),num('Frame width',1),num('Frame height',1)]},
 {name:'measureSurfaceArea',icon:'Ruler',label:'Approximate surface area',category:'Data / Analysis',ports:[ref('Surface','surface','plane'),num('Samples per direction',32)]},
 {name:'subdivide',icon:'Grid2X2',label:'Subdivide surface',category:'Collections',ports:[ref('Surface','surface','plane'),num('Columns',4),num('Rows',3)]},
 {name:'subdivideSurfaces',icon:'LayoutGrid',label:'Subdivide surfaces',category:'Collections',ports:[{label:'Surfaces',kind:'objects',accept:['surface','plane'],default:[],ordered:true,repeat:true,minItems:1},num('Columns',4),num('Rows',3)]},
 {name:'guideGrid',icon:'Grid3X3',label:'Subdivide surface by guide sets',category:'Collections',ports:[ref('Surface','surface','plane'),ref('Bay data','record'),ref('Division data','record')]},
 {name:'distanceField',icon:'LocateFixed',label:'Distance field',category:'Data / Analysis',ports:[ref('Attractor','point'),num('Radius',5),num('Near depth',.08),num('Far depth',.55)]},
 {name:'gradientField',icon:'SlidersHorizontal',label:'Local U gradient',category:'Data / Analysis',ports:[num('Start depth',.08),num('End depth',.55)]},
 {name:'panelize',icon:'Box',label:'Panels from field',category:'Collections',ports:[ref('Cells','collection'),ref('Depth field','field')]}
];
export type {GuideGrid,Edge};

export const nativeCommands:Command[]=([
 {name:'canopySheet',icon:'Layers',label:'Trimmed canopy sheet',category:'Geometry',ports:[]},
 {name:'intersectCanopy',icon:'Spline',label:'Intersect canopy with vertical plane',category:'Geometry',ports:[ref('Trimmed sheet','canopy-sheet'),num('Cutter X (m)',.1)]},
 {name:'splitCanopy',icon:'Layers',label:'Split canopy at intersection',category:'Geometry',ports:[ref('Intersection','canopy-intersection')]},
 {name:'smoothLoft',icon:'Layers',label:'Smooth loft through open sections',category:'Geometry',ports:[{label:'Three cubic sections',kind:'objects',accept:['curve'],default:[],ordered:true,minItems:3},{label:'Reverse each section',kind:'json',default:[false,false,false]},{label:'Preview quality',kind:'string',options:['coarse','fine'],default:'coarse'}]},
 {name:'nurbsCurve',icon:'Spline',label:'NURBS from control points',category:'Geometry',ports:[{label:'Ordered controls',kind:'objects',accept:['point'],default:[],ordered:true,minItems:3},num('Degree',2),{label:'Full knots ([] uniform)',kind:'json',default:[]},{label:'Weights ([] unit)',kind:'json',default:[]}],orderedHandles:{argument:0,label:'Move control'}},
] satisfies Command[]).map(command=>({...command,native:true}));
export const geometryCommands:Command[]=[
 {name:'point',icon:'CircleDot',label:'Point',category:'Geometry',ports:[num('X'),num('Y'),num('Z')],handle:'point'},
 {name:'line',icon:'Minus',label:'Line through points',category:'Geometry',ports:[ref('Start','point'),ref('End','point')],handles:[{label:'Move start',mode:'point',argument:0},{label:'Move end',mode:'point',argument:1}]},
 {name:'polyline',icon:'Spline',label:'Polyline',category:'Geometry',ports:[{label:'Ordered points',kind:'objects',accept:['point'],default:[],ordered:true,minItems:2},str('Closure','open',['open','closed'])],orderedHandles:{argument:0,label:'Move vertex'}},
 {name:'chord',icon:'Minus',label:'Chord of curve',category:'Geometry',ports:[ref('Curve','curve')]},
 {name:'rail',icon:'Spline',label:'Quadratic rail (3 control points)',category:'Geometry',ports:[ref('Start','point'),ref('Control','point'),ref('End','point')],handles:[{label:'Move start',mode:'point',argument:0},{label:'Move control',mode:'point',argument:1},{label:'Move end',mode:'point',argument:2}]},
 {name:'cubicBezier',icon:'Spline',label:'Cubic Bézier (4 control points)',category:'Geometry',ports:[ref('Start','point'),ref('Control 1','point'),ref('Control 2','point'),ref('End','point')],handles:[{label:'Move start',mode:'point',argument:0},{label:'Move control 1',mode:'point',argument:1},{label:'Move control 2',mode:'point',argument:2},{label:'Move end',mode:'point',argument:3}]},
 {name:'interpolateSpline',icon:'Spline',label:'Cubic spline through points',category:'Geometry',ports:[{label:'Ordered fit points',kind:'objects',accept:['point'],default:[],ordered:true,minItems:3}],orderedHandles:{argument:0,label:'Move fit point'}},
 {name:'arc',icon:'Shapes',label:'Arc on plane',category:'Geometry',ports:[ref('Plane','plane'),num('Radius',1),num('Start angle (degrees)',0),num('Sweep angle (degrees)',90)],handles:[{label:'Resize radius',mode:'radius',argument:1}]},
 {name:'circle',icon:'CircleDot',label:'Circle on plane',category:'Geometry',ports:[ref('Plane','plane'),num('Radius',1)],handles:[{label:'Resize radius',mode:'radius',argument:1}]},
 {name:'reverseCurve',icon:'RotateCw',label:'Reverse curve',category:'Geometry',ports:[ref('Curve','curve')]},
 {name:'planeFromPoints',icon:'Frame',label:'Plane from three points',category:'Geometry',ports:[ref('Origin','point'),ref('X point','point'),ref('Y point','point'),num('Width',4),num('Height',3)],handles:[{label:'Move plane origin',mode:'point',argument:0},{label:'Move X point',mode:'point',argument:1},{label:'Move Y point',mode:'point',argument:2},{label:'Resize width',mode:'planeWidth',argument:3},{label:'Resize height',mode:'planeHeight',argument:4}]},
 {name:'plane',icon:'Square',label:'Bounded plane',category:'Geometry',ports:[ref('Origin','point'),{label:'Orientation',kind:'string',default:'XY',options:['XY','XZ','YZ']},num('Width',4),num('Height',3)],handles:[{label:'Move plane origin',mode:'point',argument:0},{label:'Resize width',mode:'planeWidth',argument:2},{label:'Resize height',mode:'planeHeight',argument:3}]},
 {name:'intersection',icon:'Shapes',label:'Intersect bounded planes',category:'Geometry',ports:[ref('First plane','plane'),ref('Second plane','plane')]},
 {name:'evaluateSurfaceAt',icon:'Frame',label:'Evaluate surface UV',category:'Geometry',ports:[ref('Surface','surface','plane'),num('U',.5),num('V',.5),num('Frame width',1),num('Frame height',1)]},
 {name:'coonsPatch',icon:'Square',label:'Four-boundary patch',category:'Geometry',ports:[ref('Bottom (U forward)','curve'),ref('Right (V forward)','curve'),ref('Top (U forward)','curve'),ref('Left (V forward)','curve')]},
 {name:'fourCornerPatch',icon:'Square',label:'Four-corner patch',category:'Geometry',ports:[ref('Bottom left','point'),ref('Bottom right','point'),ref('Top right','point'),ref('Top left','point')]},
 {name:'extrudeOpenCurve',icon:'Layers',label:'Extrude open curve',category:'Geometry',ports:[ref('Profile','curve'),ref('Displacement','vector')]},
 {name:'extrudeClosedProfile',icon:'Box',label:'Extrude closed profile',category:'Geometry',ports:[ref('Profile','curve'),ref('Displacement','vector')]},
 {name:'loft',icon:'Layers',label:'Loft between curves',category:'Geometry',ports:[ref('First curve','curve'),ref('Second curve','curve')]},
 {name:'multiSectionLoft',icon:'Layers',label:'Loft through ordered sections',category:'Geometry',ports:[{label:'Ordered sections',kind:'objects',accept:['curve'],default:[],ordered:true,minItems:2},{label:'V stations (empty = uniform)',kind:'json',default:[]}]},
 {name:'grid',icon:'Grid2X2',label:'Divide surface by guides',category:'Collections',ports:[ref('Surface','surface','plane'),{label:'Guides',kind:'guides',default:[{id:'left',at:0},{id:'middle',at:.5},{id:'right',at:1}]}]}
];

export const representationCommands:Command[]=[
 {name:'camera',icon:'Camera',label:'Camera',category:'Views / Pages',ports:[{label:'Preset',kind:'string',default:'axon',options:['front','axon']}]},
 {name:'view',icon:'Scan',label:'View',category:'Views / Pages',ports:[{label:'Displayed objects',kind:'references',default:[]},{label:'Camera',kind:'reference',accept:['camera']},{label:'Display color overrides',kind:'json',default:{}}]},
 {name:'page',icon:'FileText',label:'Page',category:'Views / Pages',ports:[{label:'Title',kind:'string',default:'Untitled page'},{label:'Placements',kind:'placements',default:[]}]}
];

// This belongs to the project, not the application. Edit or replace it freely.
export function depthRule(_cell:Cell,defaultMm:number){return defaultMm}
export function makePanels(cells:Grid,defaultMm:number,overrides:Record<string,number>):Value{
 const keys=new Set(cells.members.map(c=>c.id));
 const missing=Object.keys(overrides).filter(k=>!keys.has(k));
 return {kind:'collection',properties:{count:cells.members.length,unresolved:missing,assignmentMethod:'explicit keyed overrides (missing keys retained as warnings)'},members:cells.members.map(cell=>{
   const depthMm=overrides[cell.id]??depthRule(cell,defaultMm);
   const width=length(sub(cell.corners[1],cell.corners[0]));
   return {id:cell.id,source:cell.id,kind:'panel',properties:{depthMm,width,widthMethod:'bottom chord (m)',sourceFaceAreaM2:cell.properties.faceAreaM2,sourceSurfaceAreaApproxM2:cell.properties.surfaceAreaApproxM2,normalMethod:cell.properties.normalMethod??'legacy face normal',material:'blue glass'},geometry:extrudeQuad(cell.corners,cell.normal,depthMm/1000,0x78abc9)};
 })};
}
export function summarizePanels(panels:Value,thresholdMm:number):Value{
 const rows=(panels.members??[]).map(p=>({id:p.id,depthMm:Number(p.properties.depthMm),width:Number(p.properties.width),aboveThreshold:Number(p.properties.depthMm)>thresholdMm,sourceFaceAreaM2:p.properties.sourceFaceAreaM2??null,sourceSurfaceAreaApproxM2:p.properties.sourceSurfaceAreaApproxM2??null}));
 return {kind:'table',properties:{rows,thresholdMm,totalDepthMm:rows.reduce((s,p)=>s+p.depthMm,0),count:rows.length,widthMethod:'bottom chord (m)',areaMethod:'source face triangles vs approximate 8x8 UV cell samples (m²)',totalSourceSurfaceAreaApproxM2:rows.every(r=>typeof r.sourceSurfaceAreaApproxM2==='number')?rows.reduce((sum,r)=>sum+Number(r.sourceSurfaceAreaApproxM2),0):null}};
}
// Optional UI descriptors; the recipe evaluates without these.
export const panelCommands:Command[]=[
 {name:'makePanels',icon:'PanelsTopLeft',label:'Build panels',category:'Project recipes',ports:[{label:'Cells',kind:'reference',accept:['collection']},{label:'Default depth (mm)',kind:'number',default:200},{label:'Depth overrides',kind:'json',default:{}}],memberOverride:{argument:2,property:'depthMm',label:'Depth override (mm)'}},
 {name:'summarizePanels',icon:'ChartNoAxesColumnIncreasing',label:'Panel analysis',category:'Data / Analysis',ports:[{label:'Panel collection',kind:'reference',accept:['collection']},{label:'Threshold (mm)',kind:'number',default:250}]}
];

// Project-level façade functions; this module can be replaced without changing the application.
export function facade(width:number,height:number,bow:number,x:number,y:number):Loft{
 if(width<=0||height<=0)throw Error('Positive façade dimensions required');
 const bottom=rail(point(x-width/2,y,0),point(x,y-2*bow,0),point(x+width/2,y,0));
 const top=rail(point(x-width/2,y,height),point(x,y-2*bow,height),point(x+width/2,y,height));
 return loft(bottom,top);
}
type Selection=Value&{grid:GuideGrid;ids:string[]};
function members(kind:string,grid:GuideGrid,ids:string[]):Selection{
 const valid=new Set(kind==='faceSet'?grid.members.map(c=>c.id):grid.edges.filter(e=>e.axis==='vertical').map(e=>e.id));
 return {kind,grid,ids:ids.filter(id=>valid.has(id)),properties:{ids:ids.filter(id=>valid.has(id)),unresolved:ids.filter(id=>!valid.has(id))}};
}
export const opaqueFaces=(grid:GuideGrid,ids:string[])=>members('faceSet',grid,ids);
export const pickEdges=(grid:GuideGrid,ids:string[])=>members('edgeSet',grid,ids);
export function edgeRule(grid:GuideGrid,rule:string):Selection{
 if(!['none','primary','all'].includes(rule))throw Error('Choose none, primary or all.');
 return members('edgeSet',grid,grid.edges.filter(e=>e.axis==='vertical'&&(rule==='all'||rule==='primary'&&e.primary)).map(e=>e.id));
}
const makeCollection=(members:Member[]):Value=>({kind:'collection',members,properties:{count:members.length}});
const recipeCenter=(q:Quad)=>mul(q.reduce((s,p)=>add(s,p),[0,0,0] as V),.25);
export function glazing(selection:Selection):Value{
 return makeCollection(selection.grid.members.map(c=>{
  const opaque=selection.ids.includes(c.id),q=c.corners.map(p=>add(recipeCenter(c.corners),mul(sub(p,recipeCenter(c.corners)),.992))) as Quad;
  return {id:'panel/'+c.id,source:c.id,kind:'panel',properties:{material:opaque?'opaque':'glazed'},geometry:[{type:'quad',points:q,color:opaque?0xd5c6a8:0x89b6c6}]};
 }));
}
function bar(e:Edge,width:number,depth:number,offset:number,color:number,trim=0):Primitive[]{
 const axis=unit(sub(e.b,e.a)),side=unit(cross(axis,e.normal)),normal=unit(cross(side,axis));
 const a=add(e.a,add(mul(axis,Math.min(length(sub(e.b,e.a))*.4,trim)),mul(normal,offset)));
 const b=add(e.b,add(mul(axis,-Math.min(length(sub(e.b,e.a))*.4,trim)),mul(normal,offset)));
 const q:Quad=[add(a,mul(side,-width/2)),add(b,mul(side,-width/2)),add(b,mul(side,width/2)),add(a,mul(side,width/2))];
 return extrudeQuad(q,normal,depth,color);
}
function size(n:number){if(!Number.isFinite(n)||n<=0||n>2)throw Error('Use a positive dimension no greater than 2 metres.');return n}
export function framing(grid:GuideGrid,width:number):Value{
 size(width);return makeCollection(grid.edges.map(e=>{const kind=e.axis==='vertical'?'mullion':'transom';return {id:kind+'/'+e.id,source:e.id,kind,properties:{width,material:'metal',normalMethod:e.normalMethod},geometry:bar(e,width,width*1.55,-width*1.1,0x546276,kind==='transom'?width/2:0)}}));
}
export function fins(selection:Selection,depth:number):Value{
 size(depth);return makeCollection(selection.grid.edges.filter(e=>selection.ids.includes(e.id)).map(e=>({id:'fin/'+e.id,source:e.id,kind:'fin',properties:{depth,material:'metal',normalMethod:e.normalMethod},geometry:bar(e,.032,depth,.012,0xb4602d)})));
}
export function capping(grid:GuideGrid,width:number):Value{
 size(width);const edges=grid.edges.filter(e=>e.axis==='cross'&&e.id.endsWith('/'+grid.divisions.at(-1)!.id));
 return makeCollection([{id:'cap/top',kind:'cap',properties:{width,material:'metal'},geometry:edges.flatMap(e=>bar(e,width,width*.3,width*.15,0x353c48))}]);
}
export function assemble(parts:Value[]):Value{
 if(!Array.isArray(parts)||!parts.length)throw Error('Choose assembly parts');
 const origins=new Map<string,string>(),result:Member[]=[];
 parts.forEach((part,i)=>part.members?.forEach((member,j)=>{
  const origin='parts['+i+'].members['+j+']',previous=origins.get(member.id);
  if(previous)throw Error('Duplicate member key '+JSON.stringify(member.id)+' in '+previous+' and '+origin);
  origins.set(member.id,origin);result.push(member);
 }));
 return makeCollection(result);
}
export function measureFlatness(panels:Value):Value{
 const rows=memberEntries(panels).filter(({member})=>member.kind==='panel'&&member.properties.material==='glazed').map(({member,path})=>{
  const q=member.geometry.find(p=>p.type==='quad')?.points as Quad|undefined;return {id:path.join('/'),flatnessMm:q?cornerFlatness(q):null};
 });
 return {kind:'table',properties:{rows,count:rows.length,method:'maximum corner deviation from best-fit plane (mm)'}};
}
export function assessFlatness(measurements:Value,thresholdMm:number):Value{
 if(!Number.isFinite(thresholdMm)||thresholdMm<0)throw Error('Nonnegative threshold required');
 const rows=(measurements.properties?.rows as {id:string;flatnessMm:number|null}[]).map(r=>({...r,aboveThreshold:r.flatnessMm!==null&&r.flatnessMm>thresholdMm}));
 return {kind:'table',properties:{rows,thresholdMm,count:rows.length,flagged:rows.filter(r=>r.aboveThreshold).length}};
}
export function studyView(assemblyName:string,assessment:Value,camera:Camera,colors:string):Value{
 if(!['material','flatness'].includes(colors))throw Error('Choose material or flatness.');
 const rows=assessment.properties?.rows as {id:string;flatnessMm:number|null;aboveThreshold:boolean}[];
 const result=view([assemblyName],camera,colors==='flatness'?Object.fromEntries(rows.map(r=>[assemblyName+'/'+r.id,r.flatnessMm===null?0xaf85c7:r.aboveThreshold?0xe47745:0x4e9e95])):{}); if(colors==='flatness')result.properties!.legend=[{label:'Within limit',color:0x4e9e95},{label:'Above limit',color:0xe47745},{label:'Unavailable',color:0xaf85c7}];return result;
}
type Placement=Value&{item:PageItem};
export function viewPlacement(name:string,x:number,y:number,w:number,h:number):Placement{
 const item:PageItem={type:'view',ref:name,x,y,w,h};page('',[item]);return {kind:'placement',item,properties:{...item}};
}
export function reviewPage(a:Placement,b:Placement,tableName:string,title:string,size:{widthMm:number;heightMm:number}={widthMm:297,heightMm:210}):Value{
 return page(title,[a.item,b.item,{type:'table',ref:tableName,x:.04,y:.61,w:.92,h:.34}],size);
}
const recipeRef=(label:string,...accept:string[]):Port=>({label,kind:'reference',accept});
const recipeNum=(label:string,value:number):Port=>({label,kind:'number',default:value});
const recipeStr=(label:string,value:string,options?:string[]):Port=>({label,kind:'string',default:value,options});
const arr=(label:string):Port=>({label,kind:'json',default:[]});
export const facadeCommands:Command[]=[
 {name:'facade',icon:'PanelTop',label:'Curved façade surface',category:'Project recipes',ports:[recipeNum('Width',6),recipeNum('Height',3.6),recipeNum('Bow',1.2),recipeNum('X',0),recipeNum('Y',7)]},
 {name:'opaqueFaces',icon:'CheckSquare',label:'Opaque face assignments',category:'Project recipes',ports:[recipeRef('Grid','collection'),arr('Face IDs')]},
 {name:'pickEdges',icon:'MousePointer2',label:'Picked fin edges',category:'Project recipes',ports:[recipeRef('Grid','collection'),arr('Edge IDs')]},
 {name:'edgeRule',icon:'ListChecks',label:'Rule-based fin edges',category:'Project recipes',ports:[recipeRef('Grid','collection'),recipeStr('Rule','primary',['none','primary','all'])]},
 {name:'glazing',icon:'PanelsTopLeft',label:'Glazed and opaque panels',category:'Project recipes',ports:[recipeRef('Assignments','faceSet')]},
 {name:'framing',icon:'Grid2X2',label:'Mullions and transoms',category:'Project recipes',ports:[recipeRef('Grid','collection'),recipeNum('Member width',.075)]},
 {name:'fins',icon:'AlignHorizontalSpaceAround',label:'Fins along edges',category:'Project recipes',ports:[recipeRef('Edges','edgeSet'),recipeNum('Fin depth',.35)]},
 {name:'capping',icon:'PanelTop',label:'Continuous top capping',category:'Project recipes',ports:[recipeRef('Grid','collection'),recipeNum('Cap width',.22)]},
 {name:'assemble',icon:'Blocks',label:'Collect façade parts',category:'Project recipes',ports:[{label:'Parts',kind:'objects',accept:['collection'],default:[]}]},
 {name:'measureFlatness',icon:'Ruler',label:'Measure glazing flatness',category:'Data / Analysis',ports:[recipeRef('Panels','collection')]},
 {name:'assessFlatness',icon:'ListChecks',label:'Assess glazing flatness',category:'Data / Analysis',ports:[recipeRef('Measurements','table'),recipeNum('Cutoff (mm)',24)]},
 {name:'studyView',icon:'ScanLine',label:'Analysis view',category:'Views / Pages',ports:[recipeStr('Assembly name','assembly'),recipeRef('Assessment','table'),recipeRef('Camera','camera'),recipeStr('Colors','flatness',['material','flatness'])]},
 {name:'viewPlacement',icon:'SquareDashedMousePointer',label:'Place view on page',category:'Views / Pages',ports:[recipeStr('View name','facadeView'),recipeNum('Left',.04),recipeNum('Top',.06),recipeNum('Width',.43),recipeNum('Height',.48)]},
 {name:'reviewPage',icon:'LayoutPanelTop',label:'Compose review page',category:'Views / Pages',ports:[recipeRef('First placement','placement'),recipeRef('Second placement','placement'),recipeStr('Table name','assessment'),recipeStr('Title','Review page')]}
];

export function cornerFlatness(q:Quad):number|null{
  const origin=mul(q.reduce((a,b)=>add(a,b),[0,0,0] as V),.25);
  const vertices=q.map(p=>sub(p,origin));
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
  return Math.max(...vertices.map(p=>Math.abs(p.reduce((s,v,i)=>s+v*normal[i],0))))*1000;
}

// Additive rigid/uniform transformations. Source objects remain unchanged.
type Mapping={point:(p:V)=>V;direction:(p:V)=>V;scale:number};
const finiteV=(v:V)=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const geometryKinds=['point','curve','plane','surface','mesh','collection','selection','cell','panel','module','frame','profile','fixing','mullion','transom','fin','cap','vector'];
function scaledProperties(p:Record<string,unknown>|undefined,s:number){
 if(!p)return p;const out={...p};for(const key of ['width','height','length','distance','depth','depthMm','span'])if(typeof p[key]==='number')out[key]=Number(p[key])*s;for(const key of ['areaM2','faceAreaM2','surfaceAreaApproxM2','sourceFaceAreaM2','sourceSurfaceAreaApproxM2'])if(typeof p[key]==='number')out[key]=Number(p[key])*s*s;if(typeof p.volumeM3==='number')out.volumeM3=p.volumeM3*s*s*s;return out;
}
function mapPrimitives(p:Primitive[]|undefined,m:Mapping){return p?.map(g=>({...g,points:g.points.map(m.point)}))}
function mapCellShape(c:Cell,m:Mapping){return {corners:c.corners.map(m.point) as Quad,normal:unit(m.direction(c.normal)),...(c.faceNormal?{faceNormal:unit(m.direction(c.faceNormal))}:{}),...(c.surfacePoint?{surfacePoint:m.point(c.surfacePoint)}:{}),...(c.surfaceFrame?{surfaceFrame:frame(m.point(c.surfaceFrame.origin),m.direction(c.surfaceFrame.x),m.direction(c.surfaceFrame.y))}:{})}}
function checkTransform(v:Value){
 // These cuts are qualified only in the fixture's original coordinate system.
 if(['canopy-sheet','canopy-intersection','trimmed-face','trim-edge'].includes(v.kind))throw Error('Transforming canopy trims is unsupported. Select an intersection curve to transform it independently.');
}
function mapMember(v:Member,m:Mapping):Member{
 checkTransform(v);
 if(v.kind==='curve'||v.kind==='surface'||v.kind==='plane'||v.kind==='cap')return {...v,...mapValue(v,m)} as Member;
 const result={...v,geometry:mapPrimitives(v.geometry,m)!,properties:scaledProperties(v.properties,m.scale)!,members:v.members?.map(x=>mapMember(x,m))};
 if('corners' in v && 'normal' in v){const cell=v as Cell;return {...result,...mapCellShape(cell,m)} as Cell}
 return result;
}
function mapValue(v:Value,m:Mapping):Value{
 checkTransform(v);
 if(isMemberSelection(v))return {kind:'collection',properties:{count:v.paths.length,unresolved:v.properties?.unresolved??[]},members:selectionEntries(v).map(({member,path})=>({...mapMember(member,m),id:pathKey(path),source:pathKey(path)}))};
 if(!geometryKinds.includes(v.kind)&&!v.geometry?.length&&!v.members?.length)throw Error('Choose geometric results.');
 if(v.kind==='point'){const p=v as Point;const mapped=point(...m.point(p.p));return {...v,...mapped,properties:{...v.properties,...mapped.properties}}}
 if(v.kind==='vector'){const p=v as Vector;return vector(...m.direction(p.p))}
 if(v.kind==='curve'){const c=v as Curve;return c.definition?{...c,...definedCurve(mapCurveDefinition(c.definition,m.point)),properties:scaledProperties(c.properties,m.scale)} as Curve:{...c,points:c.points.map(m.point),geometry:mapPrimitives(c.geometry,m),properties:scaledProperties(c.properties,m.scale)} as Curve}
 if(v.kind==='plane'){const p=v as Plane;return framedPlane(frame(m.point(p.p),m.direction(p.frame.x),m.direction(p.frame.y)),p.width*m.scale,p.height*m.scale)}
 if(v.kind==='surface'){const s=v as Surface,def=mapSurfaceDefinition(surfaceDefinition(s),m.point,m.direction,m.scale);if(def.type==='loft'){const l=s as Loft,sections=(l.sections??[l.lower,l.upper]).filter(Boolean).map(c=>mapValue(c,m) as Curve);if(sections.length===def.sections.length)return multiSectionLoft(sections,[...def.stations])}return definedSurface(def)}
 const mapped:Value={...v,geometry:mapPrimitives(v.geometry,m),members:v.members?.map(x=>mapMember(x,m)),properties:scaledProperties(v.properties,m.scale)};
 if(v.kind==='cap'&&Array.isArray(v.properties?.normal)&&mapped.properties)mapped.properties.normal=unit(m.direction(v.properties.normal as V));
 if('corners' in v&&'normal' in v){const c=v as Cell;return {...mapped,...mapCellShape(c,m)} as Cell}
 if('surface' in v&&'edges' in v){const g=v as GuideGrid;return {...mapped,surface:mapValue(g.surface,m) as SurfaceInput,edges:g.edges.map(e=>({...e,a:m.point(e.a),b:m.point(e.b),normal:unit(m.direction(e.normal))}))} as GuideGrid}
 return mapped;
}
function applyMapping<T extends Value|Value[]>(objects:T,m:Mapping):T{
 if(Array.isArray(objects))return objects.map(v=>mapValue(v,m)) as T;
 return mapValue(objects,m) as T;
}
const worldFrame=frame([0,0,0],[1,0,0],[0,1,0]);
function components(f:Frame,p:V):V{return [dot(p,f.x),dot(p,f.y),dot(p,f.z)]}
function inFrame(f:Frame,p:V):V{return add(add(mul(f.x,p[0]),mul(f.y,p[1])),mul(f.z,p[2]))}
function mapping(f:Frame,translation:V,angles:V,factor:number):Mapping{
 if(!finiteV(translation)||!finiteV(angles)||!Number.isFinite(factor)||factor<=0)throw Error('Use finite XYZ values and a positive uniform scale.');
 const [a,b,c]=angles.map(n=>n*Math.PI/180),[ca,cb,cc]=[Math.cos(a),Math.cos(b),Math.cos(c)],[sa,sb,sc]=[Math.sin(a),Math.sin(b),Math.sin(c)];
 const rot=([x,y,z]:V):V=>{const q:V=[x,ca*y-sa*z,sa*y+ca*z];const r:V=[cb*q[0]+sb*q[2],q[1],-sb*q[0]+cb*q[2]];return [cc*r[0]-sc*r[1],sc*r[0]+cc*r[1],r[2]]};
 const direction=(p:V)=>inFrame(f,rot(components(f,p)));
 return {direction,scale:factor,point:p=>add(add(f.origin,mul(direction(sub(p,f.origin)),factor)),inFrame(f,translation))};
}
export function move<T extends Value|Value[]>(objects:T,direction:Vector){return applyMapping(objects,mapping(worldFrame,direction.p,[0,0,0],1))}
export function rotate<T extends Value|Value[]>(objects:T,about:Plane,angle:number){return applyMapping(objects,mapping(about.frame,[0,0,0],[0,0,angle],1))}
export function scale<T extends Value|Value[]>(objects:T,center:Point,factor:number){return applyMapping(objects,mapping({...worldFrame,origin:center.p},[0,0,0],[0,0,0],factor))}
export function orient<T extends Value|Value[]>(objects:T,from:Plane,to:Plane){const direction=(p:V)=>inFrame(to.frame,components(from.frame,p));return applyMapping(objects,{direction,scale:1,point:p=>add(to.p,direction(sub(p,from.p)))})}
export function transform<T extends Value|Value[]>(objects:T,about:Plane,translation:V,rotation:V,factor:number){return applyMapping(objects,mapping(about.frame,translation,rotation,factor))}
const objectPort:Port={label:'Objects',kind:'objects',accept:geometryKinds,default:[]};
export const transformCommands:Command[]=[
 {name:'move',icon:'Move',label:'Move',category:'Transform',ports:[objectPort,ref('Vector','vector')]},
 {name:'rotate',icon:'RotateCw',label:'Rotate',category:'Transform',ports:[objectPort,ref('Rotation plane','plane'),num('Angle (degrees)',45)]},
 {name:'scale',icon:'Scaling',label:'Scale',category:'Transform',ports:[objectPort,ref('Center','point'),num('Factor',2)]},
 {name:'orient',icon:'Compass',label:'Orient',category:'Transform',ports:[objectPort,ref('Source plane','plane'),ref('Target plane','plane')]},
 {name:'transform',icon:'Combine',label:'Transform',category:'Transform',ports:[objectPort,ref('Reference frame','plane'),{label:'Translation XYZ',kind:'json',default:[0,0,0]},{label:'Rotation XYZ (degrees)',kind:'json',default:[0,0,0]},num('Scale factor',1)]}
];


// Pick and query existing members by stable keys; never duplicate geometry.
export function pickMembers(target:Value,paths:MemberPath[]):MemberSelection{
 const root=isMemberSelection(target)?target.target:target;
 if(!Array.isArray(paths)||paths.some(p=>!Array.isArray(p)||!p.length||p.some(id=>typeof id!=='string')))throw Error('Use nonempty member key paths.');
 const unique=[...new Map(paths.map(p=>[pathKey(p),[...p]])).values()];
 const allowed=isMemberSelection(target)?target.paths:undefined;
 const valid=unique.filter(p=>!!memberAt(root,p)&&(!allowed||allowed.some(q=>containsPath(q,p))));
 // Expose the selected paths under their own binding. Keep actual leaves by reference.
 function branch(parent:Value,prefix:MemberPath):Member[]{
  return (parent.members??[]).flatMap(member=>{
   const path=[...prefix,member.id];
   if(!valid.some(p=>containsPath(path,p)))return [];
   return valid.some(p=>p.length===path.length&&containsPath(path,p))?[member]:
    [{...member,geometry:[],members:branch(member,path)}]
  })
 }
 return {kind:'selection',target:root,paths:valid,members:branch(root,[]),properties:{count:valid.length,paths:valid,unresolved:unique.filter(p=>!valid.some(q=>pathKey(q)===pathKey(p)))}};
}
export function filterMembers(target:Value,property:string,match:unknown):MemberSelection{
 const root=isMemberSelection(target)?target.target:target;
 const allowed=isMemberSelection(target)?target.paths:undefined;
 const paths=memberEntries(root).filter(({member,path})=>(!allowed||allowed.some(q=>containsPath(q,path)))&&Object.is(property==='kind'?member.kind:member.properties[property],match)).map(x=>x.path);
 return pickMembers(root,paths);
}
export function memberSchedule(selection:MemberSelection):Value{
 const rows=selectionEntries(selection).map(({member,path})=>({key:path.join(' / '),kind:member.kind,...member.properties}));
 return {kind:'table',properties:{count:rows.length,rows,unresolved:selection.properties?.unresolved??[]}};
}
export const selectionCommands:Command[]=[
 {name:'pickMembers',icon:'MousePointer2',label:'Pick members',category:'Collections',ports:[ref('Collection','collection'),{label:'Members',kind:'memberKeys',default:[]}]},
 {name:'filterMembers',icon:'Filter',label:'Filter members',category:'Collections',ports:[ref('Collection','collection','selection'),str('Property','kind'),{label:'Equals',kind:'json',default:'panel'}]},
 {name:'memberSchedule',icon:'Table',label:'Member schedule',category:'Data / Analysis',ports:[ref('Selection','selection')]}
];

// A project-level adaptive module. The assembly owns the editable rule; child properties are computed.
function adaptiveModule(cell:Cell,material:string,depth:number,width:number,fieldValue:number):Member{
 const c=recipeCenter(cell.corners),inset=(f:number)=>cell.corners.map(p=>add(c,mul(sub(p,c),f))) as Quad;
 const q=inset(.88),ring=inset(.93),normal=cell.normal;
 const panel:Member={id:'panel',kind:'panel',source:cell.id,properties:{
  material,depthMm:depth*1000,width:length(sub(q[1],q[0])),height:length(sub(q[3],q[0])),fieldValue,fieldColor:blendColor(0xf8b65b,0x3b72b6,fieldValue),normalMethod:cell.properties.normalMethod??'legacy face normal',sourceFaceAreaM2:cell.properties.faceAreaM2,sourceSurfaceAreaApproxM2:cell.properties.surfaceAreaApproxM2
 },geometry:extrudeQuad(q,normal,depth,material==='opaque'?0xd5c6a8:0x89b6c6)};
 const names=['bottom','right','top','left'];
 const rails:Member[]=ring.map((p,i)=>{
  const e:Edge={id:names[i],a:p,b:ring[(i+1)%4],axis:i%2?'vertical':'cross',primary:false,normal,normalMethod:cell.properties.normalMethod as string??'legacy face normal'};
  const rail:Member={id:names[i],kind:'frameProfile',properties:{material:'metal',length:length(sub(e.b,e.a)),width},geometry:bar(e,width,width*1.4,-width*.7,0x657484,width*.25)};
  if(i===3){
   rail.members=[.23,.77].map((t,j)=>{
    const center=add(add(e.a,mul(sub(e.b,e.a),t)),mul(normal,width*.9));
    return {id:'fixing'+(j+1),kind:'fixing',properties:{material:'metal',diameterMm:12},geometry:[{type:'point',points:[center],color:0xf0a02b}]};
   })
  }return rail;
 });
 return {id:cell.id,kind:'module',source:cell.id,properties:{material,depthMm:depth*1000,fieldValue,width:panel.properties.width,height:panel.properties.height},geometry:[],members:[panel,{id:'frame',kind:'frame',properties:{material:'metal',width},geometry:[],members:rails}]};
}
export function adaptiveModules(assignments:Selection,field:Field,width:number,overrides:Record<string,number>):Value{
 size(width);const ids=new Set(assignments.grid.members.map(c=>c.id)),missing=Object.keys(overrides).filter(k=>!ids.has(k));
 const members=assignments.grid.members.map(cell=>{
  const t=field.attractor?Math.min(1,length(sub(cell.surfacePoint??recipeCenter(cell.corners),field.attractor))/field.radius!):Number(cell.properties.u??0);
  const depth=overrides[cell.id]===undefined?field.near+(field.far-field.near)*t:overrides[cell.id]/1000;
  return adaptiveModule(cell,assignments.ids.includes(cell.id)?'opaque':'glazed',size(depth),width,t);
 });
 return {kind:'collection',members,properties:{count:members.length,assignmentMethod:'computed field + explicit keyed overrides',unresolved:[...missing,...(assignments.properties?.unresolved as string[]??[])]}};
}
export const adaptiveCommands:Command[]=[
 {name:'adaptiveModules',icon:'Blocks',label:'Adaptive façade modules',category:'Project recipes',ports:[ref('Assignments','faceSet'),ref('Depth field','field'),num('Frame width',.045),{label:'Depth overrides (mm)',kind:'json',default:{}}],memberOverride:{argument:3,property:'depthMm',label:'Depth override (mm)'}}
];
// Architectural examples are ordinary project recipes. No global registry or mutation.
type Level=Value&{kind:'level';name:string;elevation:number};
type WallType=Value&{kind:'wallType';name:string;thickness:number};
type Wall=Value&{kind:'wall';name:string;baseline:Curve;base:Level;top:Level;wallType:WallType;frame:Frame;length:number;height:number;cuts?:CutData[]};
type OpeningType=Value&{kind:'openingType';name:string;fill:'door'|'window'|'void';width:number;height:number};
type PlacedOpening=Value&{kind:'door'|'window'|'opening';mark:string;placement:Plane;openingType:OpeningType};
type CutData={mark:string;host:string;type:string;fill:OpeningType['fill'];stationM:number;sillM:number;widthM:number;heightM:number;openingVolumeM3:number};
const named=(value:string,label:string)=>{if(typeof value!=='string'||!value.trim())throw Error(label+' must have a name');return value.trim()};
const dimension=(value:number,label:string)=>{if(!Number.isFinite(value)||value<=curveTolerance)throw Error(label+' must be positive');return value};
export function level(name:string,elevation:number):Level{
 if(!Number.isFinite(elevation))throw Error('Use a finite level elevation in metres');
 const label=named(name,'Level');return {kind:'level',name:label,elevation,properties:{name:label,elevationM:elevation}};
}
export function wallType(name:string,thickness:number):WallType{
 const label=named(name,'Wall type');dimension(thickness,'Wall thickness');
 return {kind:'wallType',name:label,thickness,properties:{name:label,thicknessM:thickness}};
}
// Local wall coordinates: X along baseline, Y across thickness, Z up.
const wallPoint=(host:{frame:Frame},station:number,lateral:number,height:number):V=>add(host.frame.origin,add(mul(host.frame.x,station),add(mul(host.frame.y,lateral),mul(host.frame.z,height))));
function wallPrism(host:{frame:Frame},s0:number,s1:number,h0:number,h1:number,l0:number,l1:number):{geometry:Primitive[];volumeM3:number}{
 const a=wallPoint(host,s0,l0,h0),b=wallPoint(host,s1,l0,h0),c=wallPoint(host,s1,l0,h1),d=wallPoint(host,s0,l0,h1);
 const e=wallPoint(host,s0,l1,h0),f=wallPoint(host,s1,l1,h0),g=wallPoint(host,s1,l1,h1),k=wallPoint(host,s0,l1,h1);
 return {geometry:[[a,b,c,d],[f,e,k,g],[e,a,d,k],[b,f,g,c],[a,e,f,b],[d,c,g,k]].map(points=>({type:'quad',points})),volumeM3:(s1-s0)*(h1-h0)*(l1-l0)};
}
export function wall(name:string,baseline:Curve,base:Level,top:Level,type:WallType):Wall{
 const label=named(name,'Wall'),def=curveDefinition(baseline);
 if(def.type!=='line')throw Error('Wall requires an exact straight baseline');
 const delta=sub(def.end,def.start);
 if(Math.abs(delta[2])>curveTolerance)throw Error('Wall baseline must be horizontal');
 const lengthM=dimension(Math.hypot(delta[0],delta[1]),'Wall axis length'),height=dimension(top.elevation-base.elevation,'Wall height (top minus base)'),thickness=dimension(type.thickness,'Wall thickness');
 const x:V=[delta[0]/lengthM,delta[1]/lengthM,0],z:V=[0,0,1],y=cross(z,x),origin:V=[def.start[0],def.start[1],base.elevation],f={origin,x,y,z};
 const body=wallPrism({frame:f},0,lengthM,0,height,-thickness/2,thickness/2);
 return {kind:'wall',name:label,baseline,base,top,wallType:type,frame:f,length:lengthM,height,geometry:body.geometry,
  properties:{name:label,host:label,type:type.name,base:base.name,top:top.name,baseM:base.elevation,topM:top.elevation,lengthM,heightM:height,thicknessM:thickness,grossVolumeM3:body.volumeM3,openingVolumeM3:0,netVolumeM3:body.volumeM3,station:'metres from baseline start',axisX:x,normalY:y,origin,units:'m',method:'closed planar extrusion'}};
}
// Opening plane X is local width, Y is local height, Z is normal. Origin is centre of sill.
export function wallPlane(host:Wall,station:number,sill:number):Plane{
 if(host.kind!=='wall'||!host.frame)throw Error('Choose a wall with a placement frame');
 if(![station,sill].every(Number.isFinite))throw Error('Station and sill must be finite metres');
 const p=framedPlane(frame(wallPoint(host,station,0,sill),host.frame.x,host.frame.z),.6,.6);
 return {...p,properties:{...p.properties,stationM:station,sillM:sill,orientation:'X along wall, Y up',units:'m'}};
}
export function openingType(name:string,fill:OpeningType['fill'],width:number,height:number):OpeningType{
 const label=named(name,'Opening type');if(!['door','window','void'].includes(fill))throw Error('Opening fill must be door, window or void');
 dimension(width,'Opening width');dimension(height,'Opening height');
 return {kind:'openingType',name:label,fill,width,height,properties:{name:label,fill,widthM:width,heightM:height}};
}
function validPlacement(p:Plane):Frame{
 const f=p?.frame,tol=curveTolerance*10;
 if(p?.kind!=='plane'||!f||![f.origin,f.x,f.y,f.z].every(finiteV)||[f.x,f.y,f.z].some(v=>Math.abs(length(v)-1)>tol)||
  Math.abs(dot(f.x,f.y))>tol||length(sub(cross(f.x,f.y),f.z))>tol)throw Error('Opening needs a valid orthonormal placement plane');
 return f;
}
function placedOpening(mark:string,placement:Plane,type:OpeningType,fill:OpeningType['fill'],properties:Record<string,unknown>={}):PlacedOpening{
 const label=named(mark,'Opening mark');
 if(!properties||typeof properties!=='object'||Array.isArray(properties))throw Error(label+': expected named opening properties');
 if(type?.kind!=='openingType'||type.fill!==fill)throw Error(label+': choose a '+fill+' opening type');
 const width=dimension(type.width,'Opening width'),height=dimension(type.height,'Opening height'),f=validPlacement(placement);
 // Independent fill has its own 70 mm depth, not a wall-dependent mesh.
 const local={frame:{origin:f.origin,x:f.x,y:mul(f.z,-1),z:f.y}},halfDepth=.035,margin=Math.min(.055,width/5,height/5),left=-width/2,right=width/2,geometry:Primitive[]=[];
 if(fill==='void'){
  const ps=[wallPoint(local,left,0,0),wallPoint(local,right,0,0),wallPoint(local,right,0,height),wallPoint(local,left,0,height)];
  geometry.push(...ps.map((p,i):Primitive=>({type:'line',points:[p,ps[(i+1)%4]],color:0x92a4bd})));
 }else{
  const bar=(x0:number,x1:number,z0:number,z1:number,color:number,opacity=1)=>{geometry.push(...wallPrism(local,x0,x1,z0,z1,-halfDepth,halfDepth).geometry.map(p=>({...p,color,opacity})))};
  bar(left,left+margin,0,height,0x57646d);bar(right-margin,right,0,height,0x57646d);
  bar(left+margin,right-margin,height-margin,height,0x57646d);
  if(fill==='window')bar(left+margin,right-margin,0,margin,0x57646d);
  bar(left+margin,right-margin,fill==='window'?margin:0,height-margin,fill==='window'?0x87bbd8:0x967759,fill==='window'?.45:1);
 }
 const placementProps=placement.properties??{};
 return {kind:fill==='void'?'opening':fill,mark:label,placement,openingType:type,geometry,properties:{...properties,mark:label,type:type.name,fill,widthM:width,heightM:height,origin:f.origin,widthDirection:f.x,heightDirection:f.y,...(typeof placementProps.stationM==='number'?{stationM:placementProps.stationM,sillM:placementProps.sillM}:{}),units:'m'}};
}
export function door(mark:string,placement:Plane,type:OpeningType,properties:Record<string,unknown>={}){return placedOpening(mark,placement,type,'door',properties)}
export function window(mark:string,placement:Plane,type:OpeningType,properties:Record<string,unknown>={}){return placedOpening(mark,placement,type,'window',properties)}
export function opening(mark:string,placement:Plane,type:OpeningType,properties:Record<string,unknown>={}){return placedOpening(mark,placement,type,'void',properties)}
type Cut={data:CutData;x0:number;x1:number;z0:number;z1:number};
function checkedCuts(host:Wall,openings:PlacedOpening[]):Cut[]{
 if(host.kind!=='wall'||!host.frame||host.cuts)throw Error('Cut openings requires the original uncut wall');
 if(!Array.isArray(openings))throw Error('Choose an ordered list of opening results');
 const seen=new Set<string>(),cuts:Cut[]=[],tol=curveTolerance*10;
 for(const o of openings){
  if(!['door','window','opening'].includes(o?.kind)||!o.openingType)throw Error('Choose independent door, window or opening results');
  if(seen.has(o.mark))throw Error(o.mark+': duplicate opening mark');seen.add(o.mark);
  const f=validPlacement(o.placement),delta=sub(f.origin,host.frame.origin),station=dot(delta,host.frame.x),sill=dot(delta,host.frame.z);
  if(Math.abs(dot(delta,host.frame.y))>tol||Math.min(length(sub(f.x,host.frame.x)),length(add(f.x,host.frame.x)))>tol||length(sub(f.y,host.frame.z))>tol)throw Error(o.mark+': opening plane must be on the wall centre plane, width along the baseline and height upright (normal perpendicular to wall face)');
  const {width,height}=o.openingType;
  const x0=station-width/2,x1=station+width/2,z0=sill,z1=sill+height;
  if(x0< -tol||x1>host.length+tol||z0< -tol||z1>host.height+tol)throw Error(o.mark+': opening outside wall bounds');
  const c={data:{mark:o.mark,host:host.name,type:o.openingType.name,fill:o.openingType.fill,stationM:station,sillM:sill,widthM:width,heightM:height,openingVolumeM3:width*height*host.wallType.thickness},x0:Math.max(0,x0),x1:Math.min(host.length,x1),z0:Math.max(0,z0),z1:Math.min(host.height,z1)};
  for(const p of cuts)if(Math.min(p.x1,c.x1)>Math.max(p.x0,c.x0)&&Math.min(p.z1,c.z1)>Math.max(p.z0,c.z0))throw Error(o.mark+': overlaps '+p.data.mark);
  cuts.push(c);
 }
 return cuts;
}
function partitionWall(host:Wall,cuts:Cut[]):Primitive[]{
 const xs=[...new Set([0,host.length,...cuts.flatMap(c=>[c.x0,c.x1])])].sort((a,b)=>a-b),zs=[...new Set([0,host.height,...cuts.flatMap(c=>[c.z0,c.z1])])].sort((a,b)=>a-b);
 const occupied=(i:number,j:number)=>i>=0&&j>=0&&i<xs.length-1&&j<zs.length-1&&!cuts.some(c=>(xs[i]+xs[i+1])/2>c.x0&&(xs[i]+xs[i+1])/2<c.x1&&(zs[j]+zs[j+1])/2>c.z0&&(zs[j]+zs[j+1])/2<c.z1);
 const h=host.wallType.thickness/2,geometry:Primitive[]=[];
 for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
  if(!occupied(i,j))continue;
  const x0=xs[i],x1=xs[i+1],z0=zs[j],z1=zs[j+1];
  const a=wallPoint(host,x0,-h,z0),b=wallPoint(host,x1,-h,z0),c=wallPoint(host,x1,-h,z1),d=wallPoint(host,x0,-h,z1);
  const e=wallPoint(host,x0,h,z0),f=wallPoint(host,x1,h,z0),g=wallPoint(host,x1,h,z1),k=wallPoint(host,x0,h,z1);
  const quad=(points:V[])=>geometry.push({type:'quad',points,color:0xb9afa2});
  quad([a,b,c,d]);quad([f,e,k,g]);
  if(!occupied(i-1,j))quad([e,a,d,k]);if(!occupied(i+1,j))quad([b,f,g,c]);
  if(!occupied(i,j-1))quad([a,e,f,b]);if(!occupied(i,j+1))quad([d,c,g,k]);
 }
 return geometry;
}

// Only the wall is returned. Independent door/window geometry remains at its own source addresses.
export function cutOpenings(host:Wall,openings:PlacedOpening[]):Wall{
 const cuts=checkedCuts(host,openings),gross=host.length*host.height*host.wallType.thickness,openingVolume=cuts.reduce((sum,c)=>sum+c.data.openingVolumeM3,0);
 return {...host,geometry:partitionWall(host,cuts),cuts:cuts.map(c=>c.data),
  properties:{...host.properties,grossVolumeM3:gross,openingVolumeM3:openingVolume,netVolumeM3:gross-openingVolume,openingCount:cuts.length,openingMarks:cuts.map(c=>c.data.mark),method:'rectangular partition with void boundary faces'}};
}
export function buildingSchedule(resolved:Wall,binding:string,openingAddresses:Record<string,string>):Value{
 const name=named(binding,'Finished wall binding');
 if(resolved.kind!=='wall'||!resolved.cuts)throw Error('Schedule requires a finished wall');
 const wall=resolved.properties!,rows:Record<string,unknown>[]=[{mark:'Wall',host:wall.host,type:wall.type,widthM:wall.lengthM,heightM:wall.heightM,quantity:1,grossM3:wall.grossVolumeM3,openingM3:wall.openingVolumeM3,netM3:wall.netVolumeM3}],rowAddresses=[name];
 if(!openingAddresses||Array.isArray(openingAddresses)||Object.keys(openingAddresses).length!==resolved.cuts.length)throw Error('Provide one source address for each opening mark');
 for(const p of resolved.cuts){
  const address=named(openingAddresses[p.mark],p.mark+' source address');
  rows.push({mark:p.mark,host:p.host,type:p.type,widthM:p.widthM,heightM:p.heightM,quantity:1,openingM3:p.openingVolumeM3});rowAddresses.push(address);
 }
 if(new Set(rowAddresses).size!==rowAddresses.length)throw Error('Schedule needs distinct source addresses');
 return {kind:'table',properties:{count:rows.length,openingCount:resolved.cuts.length,fillCount:resolved.cuts.filter(c=>c.fill!=='void').length,grossVolumeM3:wall.grossVolumeM3,openingVolumeM3:wall.openingVolumeM3,netVolumeM3:wall.netVolumeM3,rows,rowAddresses}};
}
const openingPorts=(mark:string):Port[]=>[str('Mark',mark),ref('Placement plane','plane'),ref('Type','openingType'),{label:'Properties',kind:'json',default:{}}];
export const architecturalCommands:Command[]=[
 {name:'level',label:'Level',category:'Architecture',icon:'Minus',ports:[str('Name','Level'),num('Elevation (m)',0)]},
 {name:'wallType',label:'Wall type',category:'Architecture',icon:'Box',ports:[str('Name','Wall 200'),num('Thickness (m)',.2)]},
 {name:'openingType',label:'Opening type',category:'Architecture',icon:'DoorOpen',ports:[str('Name','Window 1200'),str('Fill','window',['door','window','void']),num('Width (m)',1.2),num('Height (m)',1.2)]},
 {name:'wall',label:'Wall',category:'Architecture',icon:'PanelTop',ports:[str('Name','Bay'),ref('Baseline','curve'),ref('Base level','level'),ref('Top level','level'),ref('Type','wallType')],inputHandles:{argument:1,value:'baseline',modes:['point']}},
 {name:'wallPlane',label:'Wall placement plane',category:'Architecture',icon:'Frame',ports:[ref('Wall','wall'),num('Station (m)',1),num('Sill (m)',0)],handles:[{label:'Move station',argument:1,mode:'frameOffsetX'},{label:'Move sill',argument:2,mode:'frameOffsetY'}]},
 {name:'door',label:'Door',category:'Architecture',icon:'DoorOpen',ports:openingPorts('D-01'),inputHandles:{argument:1,value:'placement',modes:['point','frameOffsetX','frameOffsetY']}},
 {name:'window',label:'Window',category:'Architecture',icon:'PanelTop',ports:openingPorts('W-01'),inputHandles:{argument:1,value:'placement',modes:['point','frameOffsetX','frameOffsetY']}},
 {name:'opening',label:'Void opening',category:'Architecture',icon:'Square',ports:openingPorts('V-01'),inputHandles:{argument:1,value:'placement',modes:['point','frameOffsetX','frameOffsetY']}},
 {name:'cutOpenings',label:'Cut wall openings',category:'Architecture',icon:'LayoutGrid',ports:[ref('Wall','wall'),{label:'Openings',kind:'objects',accept:['door','window','opening'],default:[],ordered:true,minItems:0}],replaceDisplayArgument:0},
 {name:'buildingSchedule',label:'Building schedule',category:'Architecture',icon:'Table',ports:[ref('Finished wall','wall'),str('Source binding','finishedBay'),{label:'Opening addresses by mark',kind:'json',default:{}}]}
];

export const boundaryCommands:Command[]=[
 {name:'intersectLinePatch',icon:'Shapes',label:'Intersect line and boundary patch',category:'Geometry',ports:[ref('Line','curve'),ref('Patch','surface'),num('Tolerance (m)',.00001)]},
 {name:'discoverPatches',icon:'Square',label:'Patch',category:'Geometry',ports:[{label:'Boundary curves',kind:'objects',accept:['curve','collection'],collectionOf:['curve'],ordered:true,orderMatters:false,minItems:1,default:[]},num('Tolerance (m)',.000001),str('Spatial method','quadratic',['quadratic','coons','minimum-bending'])]},
 {name:'mixedCurve',icon:'Spline',label:'Mixed corner curve',category:'Geometry',ports:[{label:'Ordered control points',kind:'objects',accept:['point'],default:[],ordered:true,minItems:2},str('Closure','open',['open','closed']),{label:'Corner settings',kind:'json',default:[],perReference:'corner'}],orderedHandles:{argument:0,label:'Move control point'}},
];
