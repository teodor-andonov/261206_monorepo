import {memberAt,memberEntries} from './core.ts';
import {point,line,plane,intersection,rail,cubicBezier,interpolateSpline,arc,circle,reverseCurve,polyline,chord,lineToVector,pointOnCurve,pointOnPlane,evaluateCurveAt,evaluateCurveFrame,measureCurveLength,divideCurve,divideCurveAtParameters,multiSectionLoft,evaluateSurfaceAt,evaluateCellCenter,measureSurfaceArea,coonsPatch,fourCornerPatch,extrudeOpenCurve,extrudeClosedProfile,loft,grid,geometryCommands,camera,view,page,representationCommands,vector,vectorLine,subdivide,subdivideSurfaces,guideGrid,distanceField,gradientField,panelize,extraGeometryCommands,makePanels,summarizePanels,panelCommands,facade,opaqueFaces,pickEdges,edgeRule,glazing,framing,fins,capping,assemble,measureFlatness,assessFlatness,studyView,viewPlacement,reviewPage,facadeCommands,planeFromPoints,move,rotate,scale,orient,transform,transformCommands,pickMembers,filterMembers,memberSchedule,selectionCommands,adaptiveModules,adaptiveCommands,level,wallType,wallHost,wallBody,openingType,openingRequest,resolveWall,buildingSchedule,architecturalCommands} from './commands.ts';
// 01 – points, lines, vectors and finite plane intersection.
export const P1=point(-15,-2,0.35);
export const P2=point(-12.5,-2,2);
export const P3=point(-13,-3.6,1.3);
export const P4=point(-11,-2.3,0.55);
export const east=vector(1,0.35,0.5);
export const sharedLine=line(P1,P2);
export const brace=line(P3,P2);
export const ray=vectorLine(P4,east,3.4);
export const segmentVector=lineToVector(sharedLine);
export const openPath=polyline([P1,P2,P3],"open");
export const pathChord=chord(openPath);
export const wallOrigin=point(-12,1.4,2);
export const floorOrigin=point(-11.6,1.4,1.25);
export const wall=plane(wallOrigin,"XZ",5.6,3.5);
export const datum=plane(floorOrigin,"XY",4.2,2.6);
export const seam=intersection(wall,datum);
export const cubicExample=cubicBezier(P1,P2,P3,P4);
export const splineExample=interpolateSpline([P1,P2,P3,P4]);
export const arcExample=arc(datum,1,0,90);
export const circleExample=circle(datum,1.3);
export const reverseArc=reverseCurve(arcExample);
export const pointOnArc=pointOnCurve(arcExample,0.3);
export const localDatumPoint=pointOnPlane(datum,0.5,0.25,0);
export const curveUp=vector(0,0,1);
export const curveHit=evaluateCurveAt(cubicExample,0.45);
export const curveFrame=evaluateCurveFrame(cubicExample,0.45,curveUp,0.6,0.6);
export const tangentExample=vectorLine(curveHit.point,curveHit.tangent!,0.8);
export const measuredArc=measureCurveLength(arcExample,0.000001);
export const arcDivisions=divideCurve(arcExample,5);
export const fitDivisions=divideCurveAtParameters(splineExample,[0,0.25,0.7,1]);
// 02 – compatible curves, grid and per-member inputs.
export const A = point(-2,0,0);
export const B = point(0,-0.7,0);
export const C = point(2,0,0);
export const topOrigin = point(0,0,2);
export const upperPlane = plane(topOrigin,"XY",4,4);
export const frontPlane = plane(topOrigin,"XZ",4,4);
export const upper = intersection(upperPlane,frontPlane);
export const lower = rail(A,B,C);
export const span = line(A,C);
export const middleA=point(-2,0,1);
export const middleB=point(0,0.8,1);
export const middleC=point(2,0,1);
export const middleSection=rail(middleA,middleB,middleC);
export const sectionLoft=multiSectionLoft([lower,middleSection,upper],[0,0.4,1]);
export const sectionHit=evaluateSurfaceAt(sectionLoft,0.5,0.3,0.5,0.5);
export const patchA=point(6,0,0);
export const patchB=point(8,0,0);
export const patchC=point(8,2,1);
export const patchD=point(6,2,0);
export const patchBottom=line(patchA,patchB);
export const patchRight=line(patchB,patchC);
export const patchTop=line(patchD,patchC);
export const patchLeft=line(patchA,patchD);
export const saddlePatch=coonsPatch(patchBottom,patchRight,patchTop,patchLeft);
export const simplePatch=fourCornerPatch(patchA,patchB,patchC,patchD);
export const extrusionVector=vector(0,0,1);
export const openExtrusion=extrudeOpenCurve(patchBottom,extrusionVector);
export const profileC=point(8,2,0);
export const closedProfile=polyline([patchA,patchB,profileC,patchD],"closed");
export const cappedExtrusion=extrudeClosedProfile(closedProfile,extrusionVector);
export const skin = loft(lower,upper);
export const cells = grid(skin,[{"id":"left","at":0},{"id":"middle","at":0.5},{"id":"right","at":1}]);
export const panels = makePanels(cells,200,{});
export const analysis = summarizePanels(panels,250);
// 03 – surface subdivision, fields and generated panel arrays.
// Nested composition retains the original panel member keys.
export const nestedPanels = {kind:'collection',properties:{count:1},members:[{id:'Module A',kind:'module',geometry:[],properties:{label:'Two-panel module'},members:panels.members!}]};
export const chosenPanel = pickMembers(nestedPanels,[["Module A","middle/right"]]);
export const panelSelection = filterMembers(nestedPanels,"kind","panel");
export const panelSchedule = memberSchedule(panelSelection);
export const fieldSkin=facade(6,3.6,1.2,0,7);
export const fieldCells=subdivide(fieldSkin,6,3);
export const attractor=point(-2,4,1.3);
export const distance=distanceField(attractor,5,.08,.55);
export const gradient=gradientField(.08,.55);
export const fieldPanels=panelize(fieldCells,distance);
export const gradientSkin=facade(6,3.6,1.2,7,7);
export const gradientCells=subdivide(gradientSkin,6,3);
export const gradientPanels=panelize(gradientCells,gradient);
// 04 – guide-driven assembly and its analysis.
export const lowA=point(7,0,0);
export const lowB=point(12,1.8,0);
export const lowC=point(17,0,0);
export const highA=point(7.35,.42,3.4);
export const highB=point(12.75,-2.45,4.4);
export const highC=point(16.85,-.45,3.65);
export const lowRail=rail(lowA,lowB,lowC);
export const highRail=rail(highA,highB,highC);
export const guideSurface=loft(lowRail,highRail);
export const bays={
  b0: {at:0, primary:true},
  b1: {at:0.083333, primary:false},
  b2: {at:0.166667, primary:false},
  b3: {at:0.25, primary:true},
  b4: {at:0.333333, primary:false},
  b5: {at:0.416667, primary:false},
  b6: {at:0.5, primary:true},
  b7: {at:0.583333, primary:false},
  b8: {at:0.666667, primary:false},
  b9: {at:0.75, primary:true},
  b10: {at:0.833333, primary:false},
  b11: {at:0.916667, primary:false},
  b12: {at:1, primary:true}
};
export const divisions={
  d0: {at:0},
  d1: {at:.5},
  d2: {at:1}
};
export const facadeGrid=guideGrid(guideSurface,bays,divisions);
export const guideCenter=evaluateCellCenter(memberAt(facadeGrid, ["F/b2/b3/d0/d1"])!,0.5,0.5);
export const facadeArea=measureSurfaceArea(guideSurface,32);
export const opaque=opaqueFaces(facadeGrid,["F/b1/b2/d0/d1","F/b4/b5/d1/d2","F/b8/b9/d0/d1"]);
export const picked=pickEdges(facadeGrid,["U/b2/d0/b2/d1","U/b2/d1/b2/d2"]);
export const rule=edgeRule(facadeGrid,"primary");
export const glazingParts=glazing(opaque);
export const facadeAttractor=point(10,-1,2);
export const facadeDepth=distanceField(facadeAttractor,7,.035,.13);
export const modules=adaptiveModules(opaque,facadeDepth,.045,{"F/b6/b7/d0/d1":150});
export const framingParts=framing(facadeGrid,.075);
export const pickedFins=fins(picked,.35);
export const ruleFins=fins(rule,.35);
export const cap=capping(facadeGrid,.22);
export const assembly=assemble([modules,framingParts,pickedFins,ruleFins,cap]);
export const pickedModule=pickMembers(assembly,[["F/b0/b1/d0/d1"]]);
export const glazedPanels=filterMembers(assembly,"kind","panel");
export const glazedOnly=filterMembers(glazedPanels,"material","glazed");
export const facadeSchedule=memberSchedule(glazedOnly);
export const moduleOffset=vector(11,-5,0);
export const copiedModule=move(pickedModule,moduleOffset);
export const measurements=measureFlatness(modules);
export const assessment=assessFlatness(measurements,24);
// 05 - additive transformations with explicit frames.
export const trOrigin=point(-12,7,0);
export const trX=point(-11,7,0);
export const trY=point(-12,8,0);
export const trPlane=planeFromPoints(trOrigin,trX,trY,2,2);
export const trTargetOrigin=point(-7,8,1);
export const trTarget=plane(trTargetOrigin,"XZ",2,2);
export const trVector=vector(2,0,0);
export const trLine=line(trOrigin,trY);
export const moved=move(trLine,trVector);
export const movedCurves=move([lower,upper],trVector);
export const movedLoft=loft(movedCurves[0],movedCurves[1]);
export const division=subdivideSurfaces([skin,movedLoft],3,2);
export const rotated=rotate(trLine,trPlane,45);
export const scaled=scale(moved,trOrigin,1.5);
export const oriented=orient(trLine,trPlane,trTarget);
export const transformed=transform(trLine,trPlane,[0,3,0],[0,0,45],1.5);
// 06 - architectural host definitions, shared type and independently resolved geometry.
export const bayStart=point(-3,13,0);
export const bayEnd=point(3,13,0);
export const returnStart=point(3,13,0);
export const returnEnd=point(3,15.5,0);
export const bayAxis=line(bayStart,bayEnd);
export const returnAxis=line(returnStart,returnEnd);
export const baseLevel=level("Ground",0);
export const topLevel=level("Ceiling",3);
export const sharedWallType=wallType("Wall 200",.2);
export const bayHost=wallHost("Bay",bayAxis,baseLevel,topLevel,sharedWallType);
export const returnHost=wallHost("Return",returnAxis,baseLevel,topLevel,sharedWallType);
export const bayWall=wallBody(bayHost);
export const returnWall=wallBody(returnHost);
export const doorType=openingType("Door 1000","door",1,2.1);
export const windowType=openingType("Window 1200","window",1.2,1.2);
export const doorRequest=openingRequest("D-01",bayHost,doorType,1,0);
export const windowRequest1=openingRequest("W-01",bayHost,windowType,3,.9);
export const windowRequest2=openingRequest("W-02",bayHost,windowType,bayHost.length-1,.9);
export const bay=resolveWall(bayHost,[doorRequest,windowRequest1,windowRequest2]);
export const baySchedule=buildingSchedule(bay,"bay");
// Views and Pages are ordinary reusable named values.
export const axonCamera=camera("axon");
export const frontCamera=camera("front");
// View classifications are authored presentation choices, not model edits.
export const buildingView=view(["bay.wall","bay.fills","returnWall"],axonCamera,{"bay/wall":0xc2b7a6,"returnWall":0xc2b7a6,...Object.fromEntries(Object.entries(bay.fills).map(([mark,fill])=>["bay/fills/"+mark,fill.kind==="window"?0x78abc6:0xa68461]))});
export const buildingSheet=page("Architectural bay",[
 {"type":"view","ref":"buildingView","x":.04,"y":.04,"w":.92,"h":.43},
 {"type":"table","ref":"baySchedule","x":.04,"y":.51,"w":.92,"h":.45}
]);
export const assemblyView = view(["lower","upper","panels"],axonCamera,{});
export const depthView = view(["panels"],frontCamera,Object.fromEntries((analysis.properties?.rows as {id:string;aboveThreshold:boolean}[]).map(row=>["panels/"+row.id,row.aboveThreshold?0xe47745:0x4e9e95])));
export const sheet = page("Panel study",[
 {"type":"view","ref":"assemblyView","x":0.04,"y":0.06,"w":0.43,"h":0.48},
 {"type":"view","ref":"depthView","x":0.53,"y":0.06,"w":0.43,"h":0.48},
 {"type":"table","ref":"analysis","x":0.04,"y":0.61,"w":0.92,"h":0.34}
]);
export const facadeView=studyView("assembly",assessment,axonCamera,"material");
export const facadeAnalysis=studyView("assembly",assessment,frontCamera,"flatness");
export const facadeDepthView=view(["assembly"],frontCamera,Object.fromEntries(memberEntries(modules).filter(x=>x.member.kind==="panel").map(x=>["assembly/"+x.path.join("/"),Number(x.member.properties.fieldColor)])));
export const facadeSchedulePage=page("Façade glazing schedule",[
 {"type":"view","ref":"facadeDepthView","x":.04,"y":.04,"w":.92,"h":.42},
 {"type":"table","ref":"facadeSchedule","x":.04,"y":.50,"w":.92,"h":.46}
],{widthMm:420,heightMm:297});
export const slot1=viewPlacement("facadeView",.04,.06,.43,.48);
export const slot2=viewPlacement("facadeAnalysis",.53,.06,.43,.48);
export const facadeSheet=reviewPage(slot1,slot2,"assessment","Guide-driven assembly",{widthMm:420,heightMm:297});
export const display=["P1","P2","P3","P4","sharedLine","brace","ray","segmentVector","openPath","pathChord","cubicExample","splineExample","arcExample","circleExample","reverseArc","curveHit","curveFrame","tangentExample","arcDivisions","fitDivisions","wall","datum","seam","A","B","C","lower","upper","panels","attractor","fieldPanels","gradientPanels","assembly","facadeAttractor","copiedModule","trLine","moved","movedCurves","movedLoft","division","rotated","scaled","oriented","transformed","bay.wall","bay.fills","returnWall"];
export const groups={
 "01 Points and lines":["P1","P2","P3","P4","east","sharedLine","brace","ray","wallOrigin","floorOrigin","wall","datum","seam"],
 "02 Curves and collections":["A","B","C","topOrigin","upperPlane","frontPlane","upper","lower","span","middleA","middleB","middleC","middleSection","sectionLoft","sectionHit","patchA","patchB","patchC","patchD","patchBottom","patchRight","patchTop","patchLeft","saddlePatch","simplePatch","extrusionVector","openExtrusion","profileC","closedProfile","cappedExtrusion","skin","cells","panels","analysis","nestedPanels","chosenPanel","panelSelection","panelSchedule","movedCurves","movedLoft","division"],
 "03 Fields and arrays":["fieldSkin","fieldCells","attractor","distance","gradient","fieldPanels","gradientSkin","gradientCells","gradientPanels"],
 "04 Guide-driven assembly":["lowA","lowB","lowC","highA","highB","highC","lowRail","highRail","guideSurface","bays","divisions","facadeGrid","guideCenter","facadeArea","opaque","picked","rule","glazingParts","facadeAttractor","facadeDepth","modules","framingParts","pickedFins","ruleFins","cap","assembly","pickedModule","glazedPanels","glazedOnly","facadeSchedule","moduleOffset","copiedModule","measurements","assessment"],
 "05 Transformations":["trOrigin","trX","trY","trPlane","trTargetOrigin","trTarget","trVector","trLine","moved","rotated","scaled","oriented","transformed"],
 "06 Architectural host":["bayStart","bayEnd","returnStart","returnEnd","bayAxis","returnAxis","baseLevel","topLevel","sharedWallType","bayHost","returnHost","bayWall","returnWall","doorType","windowType","doorRequest","windowRequest1","windowRequest2","bay","baySchedule"],
 "Views and pages":["axonCamera","frontCamera","buildingView","buildingSheet","assemblyView","depthView","sheet","facadeView","facadeAnalysis","facadeDepthView","facadeSchedulePage","slot1","slot2","facadeSheet"]
};
export const commands = [...geometryCommands,...extraGeometryCommands,...panelCommands,...facadeCommands,...representationCommands,...transformCommands,...selectionCommands,...adaptiveCommands,...architecturalCommands];
