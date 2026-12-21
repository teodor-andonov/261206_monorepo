// Revit Import IFC Options tab-separated mapping. Keep default and subtype rules distinct.
const key=(cls,pre)=>cls.toUpperCase()+"|"+pre.toUpperCase();
export function parseRevitClassMap(text){const rows=[],index=new Map();for(const line of String(text).replace(/^\uFEFF/,"").split(/\r?\n/)){if(!line.trim()||line.trimStart().startsWith("#"))continue;const cols=line.split("\t").map(x=>x.trim());if(cols.length<3||!/^Ifc[A-Za-z0-9]+$/i.test(cols[0])||!cols[2])throw Error("Invalid Revit mapping row: "+line.slice(0,120));const [cls,pre,category,subcategory=""]=cols,r={cls,pre,category,subcategory};if(index.has(key(cls,pre)))throw Error("Duplicate Revit mapping: "+cls+" "+pre);index.set(key(cls,pre),r);rows.push(r);}if(!rows.length)throw Error("No IFC class mappings found");return {rows,index};}
// A property-conditioned mapping (e.g. [LoadBearing]) is displayed separately, not guessed.
export function revitCategory(map,cls,pre=""){const fallback=map.index.get(key(cls,""));const exact=pre?map.index.get(key(cls,pre)):null;return {selected:exact||fallback||null,fallback:fallback||null,conditions:map.rows.filter(r=>r.cls.toUpperCase()===cls.toUpperCase()&&r.pre.startsWith("["))};}
export function curtainPanelOverride(text){const map=parseRevitClassMap(text);for(const cls of ["IfcPlate","IfcPlateType"]){if(!map.index.has(key(cls,"")))throw Error("Missing default "+cls+" mapping");}return String(text).replace(/^(IfcPlate(?:Type)?)\t\t[^\r\n]*/gim,(_,cls)=>cls+"\t\tCurtain Panels\t");}
export const DEMO_CLASS_MAP=`# Relevant entries from the supplied Revit 2026 import class mapping; not the complete table.
IfcWall\t\tWalls\t
IfcWallType\t\tWalls\t
IfcSlab\t\tGeneric Models\t
IfcSlab\tFLOOR\tFloors\t
IfcSlab\tROOF\tRoofs\t
IfcSlab\tBASESLAB\tStructural Foundations\t
IfcSlab\tLANDING\tStairs\tLandings
IfcBeam\t\tStructural Framing\t
IfcColumn\t\tColumns\t
IfcColumn\t[LoadBearing]\tStructural Columns\t
IfcColumn\tCOLUMN\tColumns\t
IfcColumn\tNOTDEFINED\tColumns\t
IfcColumn\tUSERDEFINED\tColumns\t
IfcDoor\t\tDoors\t
IfcWindow\t\tWindows\t
IfcRoof\t\tRoofs\t
IfcRailing\t\tRailings\t
IfcFooting\t\tStructural Foundations\t
IfcPile\t\tStructural Foundations\t
IfcPlate\t\tStructural Framing\t
IfcPlate\tCURTAIN_PANEL\tCurtain Panels\t
IfcPlateType\t\tStructural Framing\t
IfcPlateType\tCURTAIN_PANEL\tCurtain Panels\t
IfcMember\t\tStructural Framing\t
IfcMember\tMULLION\tCurtain Wall Mullions\t
IfcBuildingElementProxy\t\tGeneric Models\t
IfcCurtainWall\t\tWalls\t
IfcCovering\t\tGeneric Models\t
IfcCovering\tCEILING\tCeilings\t
IfcCovering\tFLOORING\tFloors\t
IfcCovering\tROOFING\tRoofs\t
IfcStair\t\tStairs\t
IfcRamp\t\tRamps\t
IfcBuildingElementPart\t\tParts\t
IfcAnnotation\t\tGeneric Models\t`;
