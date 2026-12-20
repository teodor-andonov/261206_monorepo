import {canonicalIfcKey} from "./property-names.js";
// IFC4X3_ADD2 semantic mapping; explicit, validated allow-list, no Revit API.
const common=(category,values,extra=0)=>({category,values:values.split(" "),extra});
export const CLASSES={
 IfcWall:common("Walls","SOLIDWALL STANDARD POLYGONAL SHEAR MOVABLE PARAPET PARTITIONING PLUMBING ELEMENTEDWALL RETAININGWALL"),
 IfcSlab:common("Generic Models / Floors / Roofs / Foundations","FLOOR ROOF LANDING BASESLAB"),
 IfcBeam:common("Structural Framing","BEAM JOIST LINTEL"),
 IfcColumn:common("Columns / Structural Columns","COLUMN PILASTER"),
 IfcMember:common("Structural Framing","MEMBER BRACE CHORD MULLION POST"),
 IfcPlate:common("Structural Framing / Curtain Panels","CURTAIN_PANEL SHEET"),
 IfcDoor:common("Doors","DOOR GATE TRAPDOOR",4),
 IfcWindow:common("Windows","WINDOW SKYLIGHT LIGHTDOME",4),
 IfcRoof:common("Roofs","FLAT_ROOF SHED_ROOF GABLE_ROOF HIP_ROOF"),
 IfcCovering:common("Ceilings / Floors","CEILING FLOORING CLADDING ROOFING INSULATION MEMBRANE"),
 IfcRailing:common("Railings","HANDRAIL GUARDRAIL BALUSTRADE"),
 IfcFooting:common("Structural Foundations","PAD_FOOTING STRIP_FOOTING PILE_CAP"),
 IfcPile:common("Structural Foundations","BORED DRIVEN"),
 IfcBuildingElementProxy:common("Generic Models",""),
 IfcCurtainWall:common("Walls",""),
 IfcStair:common("Stairs","STRAIGHT_RUN_STAIR TWO_STRAIGHT_RUN_STAIR"),
 IfcRamp:common("Ramps","STRAIGHT_RUN_RAMP"),
 IfcBuildingElementPart:common("Parts / Generic Models","")
};
const keyClass=new Map(Object.keys(CLASSES).map(k=>[k.toLowerCase(),k]));
// Four columns: Rhino input, IFC output, expected Revit display, purpose / example.
// Revit names are based on the English reference importer. Actual bindings depend on version/template.
export const FIELDS=[
 ["IfcGlobalId","IfcRoot.GlobalId","IFC GUID","Optional persistent IFC GUID. Duplicate or invalid values block export."],
 ["IfcExportAs","Entity class (e.g. IfcWall)","Category; Export to IFC As","Classifies the object. Example: IfcWall. Revit category mapping is configurable. Alias: ifcClass."],
 ["IfcExportType","PredefinedType","IFC Predefined Type","Subtype enumeration, not a family type. Example: SOLIDWALL. Alias: IfcPredefinedType."],
 ["IfcFamilyName","Rhino_RevitMapping.FamilyName; prefix of type Name","Rhino_RevitMapping.FamilyName; part of Type name","Optional family grouping, e.g. Facade Panel. Does not create or load an RFA or set Revit's actual Family field."],
 ["IfcTypeName","IfcTypeObject.Name + IfcRelDefinesByType","Type; IfcName [Type]","A shared configuration, e.g. A-1200x600. When FamilyName is present, IFC type Name is Family: Type. Same class/family/type shares a definition."],
 ["IfcName","IfcRoot.Name","NameOverride (observed in Open IFC); IfcName (link importer)","Instance name, e.g. P-001. Defaults to Rhino object name."],
 ["IfcDescription","IfcRoot.Description","IfcDescription; Description where supported","Description of the occurrence."],
 ["IfcObjectType","IfcObject.ObjectType; IfcElementType.ElementType","Custom subtype metadata; importer-dependent","Required for USERDEFINED. Not a Revit family name."],
 ["IfcTag","IfcElement.Tag","Tag (observed in Open IFC); IfcTag (link importer); not Mark","Unique occurrence mark, e.g. P-001."],
 ["IfcMaterial","IfcMaterial.Name + material association","IFC Material Name (observed in Open IFC); IfcMaterial (link importer)","Material name, e.g. Aluminium. Swept walls also receive one material layer. Alias: material."],
 ["IfcStorey","IfcBuildingStorey.Name + containment","Level / spatial containment, importer-dependent","Level name, e.g. Level 01."],
 ["IfcStoreyElevation","IfcBuildingStorey.Elevation + placement","Level elevation, importer-dependent","Elevation in metres, e.g. 3.2. Object world position is preserved."],
 ["IfcLayer","IfcPresentationLayerAssignment","Presentation layer; importer-dependent","Explicit layer mapping only."],
 ["IfcHostTag","IfcRelVoidsElement + IfcRelFillsElement","Host relationship, importer-dependent","For a rectangular door/window, reference the unique IfcTag of a rectangular wall. Creates a separate opening, not a promise of a native Revit host."],
 ["IfcGeometry","Body.RepresentationType","No direct Revit parameter","Auto / Brep / SweptSolid. Controls representation, not classification or family behaviour."],
 ["Type.MySet.PanelCode","IfcTypeObject.HasPropertySets → Rhino_MySet.PanelCode","Rhino_MySet.PanelCode [type suffix]","Custom type-level text property. Requires IfcTypeName; shared by all instances."],
 ["MySet.PanelId","Rhino_MySet.PanelId","Rhino_MySet.PanelId","Custom instance text, e.g. P-001. Custom set names receive Rhino_ prefix."],
 ["PanelId (any plain key)","Not exported unless mapped","—","Explicitly map custom properties in the conversion panel."],
 ["Rhino object GUID (automatic)","IfcRoot.GlobalId","IFC GUID","Stable object identity for coordination. No extra user text required."],
 ["Wall dimensions (automatic)","Qto_WallBaseQuantities.Length / Width / Height / GrossVolume / NetVolume","Qto_WallBaseQuantities.*; not necessarily native dimensions","Derived from exact rectangular swept wall geometry, not typed in Rhino."]
];
export function mappingRows(){
 const rows=[...FIELDS];
 const notes={IsExternal:"External element",LoadBearing:"Structural load-bearing intent",FireRating:"Fire resistance rating (e.g. REI 60)",ThermalTransmittance:"Thermal transmittance in W/m²K",AcousticRating:"Acoustic performance rating",ExtendToStructure:"Extends to structure",Compartmentation:"Fire compartment boundary",FireExit:"Fire exit",SelfClosing:"Self-closing",SmokeStop:"Smoke stop",HandicapAccessible:"Accessible"};
 for(const [set,props] of Object.entries(PSETS))for(const [key,measure] of Object.entries(props)){
 const field=set+"."+key,kind=measure==="IFCBOOLEAN"?"Yes/no; true or false":measure==="IFCLABEL"?"Text label":"Nonnegative number";
 rows.push([field,field+" ("+measure+")",field, (notes[key]||key)+". "+kind+". Instance property."]);
 rows.push(["Type."+field,"IfcTypeObject.HasPropertySets → "+field+" ("+measure+")",field+" [type suffix]",(notes[key]||key)+". "+kind+". Shared type property; requires IfcTypeName."]);
 }
 return rows;
}
export function ifcTypeDisplayName(mapping){return mapping.family?mapping.family+": "+mapping.typeName:mapping.typeName;}

const bools=["IsExternal","LoadBearing","ExtendToStructure","Compartmentation","HandicapAccessible","FireExit","SelfClosing","SmokeStop","Combustible"];
// Curated official properties, not a universal IFC property schema. Unknown reserved Pset_ fields are rejected.
const commonFields={IsExternal:"IFCBOOLEAN",LoadBearing:"IFCBOOLEAN",FireRating:"IFCLABEL",ThermalTransmittance:"IFCTHERMALTRANSMITTANCEMEASURE",AcousticRating:"IFCLABEL"};
export const PSETS={
 Pset_WallCommon:{...commonFields,ExtendToStructure:"IFCBOOLEAN",Compartmentation:"IFCBOOLEAN"},
 Pset_SlabCommon:{...commonFields,Compartmentation:"IFCBOOLEAN"},
 Pset_BeamCommon:{IsExternal:"IFCBOOLEAN",LoadBearing:"IFCBOOLEAN",FireRating:"IFCLABEL"},
 Pset_ColumnCommon:{IsExternal:"IFCBOOLEAN",LoadBearing:"IFCBOOLEAN",FireRating:"IFCLABEL"},
 Pset_DoorCommon:{IsExternal:"IFCBOOLEAN",FireRating:"IFCLABEL",ThermalTransmittance:"IFCTHERMALTRANSMITTANCEMEASURE",AcousticRating:"IFCLABEL",FireExit:"IFCBOOLEAN",SelfClosing:"IFCBOOLEAN",SmokeStop:"IFCBOOLEAN",HandicapAccessible:"IFCBOOLEAN"},
 Pset_WindowCommon:{IsExternal:"IFCBOOLEAN",FireRating:"IFCLABEL",ThermalTransmittance:"IFCTHERMALTRANSMITTANCEMEASURE",AcousticRating:"IFCLABEL"}
};
function str(v){return String(v??"").trim();}
export function readMapping(record){const raw=Object.fromEntries(Object.entries(record.userText||{}).map(([k,v])=>[canonicalIfcKey(k),v])),m=new Map(Object.entries(raw).map(([k,v])=>[k.toLowerCase(),str(v)])),get=(...keys)=>keys.map(k=>m.get(k.toLowerCase())).find(Boolean)||"";
 const requested=get("IfcExportAs","ifcClass")||"IfcBuildingElementProxy",parts=requested.split(".");
 if(parts.length>2)throw Error("Invalid IfcExportAs: "+requested);
 const kind=keyClass.get(parts[0].toLowerCase());if(!kind)throw Error("Unsupported IFC class "+parts[0]+"; see BIM mapping guide");
 const explicit=get("IfcExportType","IfcPredefinedType"),pre=(explicit||parts[1]||"NOTDEFINED").toUpperCase();
 if(explicit&&parts[1]&&pre!==parts[1].toUpperCase())throw Error("Conflicting predefined types");
 if(!["NOTDEFINED","USERDEFINED",...CLASSES[kind].values].includes(pre))throw Error("Unsupported "+kind+" predefined type "+pre);
 const typeName=get("IfcTypeName"),objectType=get("IfcObjectType"),family=get("IfcFamilyName"),geometry=get("IfcGeometry").toLowerCase()||"auto";
 if(pre==="USERDEFINED"&&!objectType)throw Error("USERDEFINED requires IfcObjectType");
 if(!["auto","brep","sweptsolid"].includes(geometry))throw Error("IfcGeometry must be Auto, Brep or SweptSolid");
 const elevation=get("IfcStoreyElevation"),e=elevation===""?0:Number(elevation);
 if(!Number.isFinite(e))throw Error("IfcStoreyElevation must be a number in metres");
 const props={},typeProps={};for(const [key,v] of Object.entries(raw)){const p=key.split("."),isType=p[0]==="Type";if(isType)p.shift();if(p.length!==2||p[0]==="IfcExportAs")continue;const [set,property]=p;if(!set||!property||/^Ifc/i.test(set))continue;let name=set,measure="IFCTEXT";if(set.startsWith("Pset_")){const schema=PSETS[set];if(!schema?.[property])throw Error("Unsupported standard property "+key+"; see BIM mapping guide");if(set!=="Pset_"+kind.slice(3)+"Common")throw Error(set+" does not match "+kind);measure=schema[property];}else name="Rhino_"+set.replace(/^Rhino_/,"");const value=str(v);let typed=value;if(measure==="IFCBOOLEAN"){if(!/^(true|false|1|0|yes|no)$/i.test(value))throw Error(key+" requires a boolean");typed=/^(true|1|yes)$/i.test(value);}else if(measure==="IFCTHERMALTRANSMITTANCEMEASURE"){typed=Number(value);if(!value||!Number.isFinite(typed)||typed<0)throw Error(key+" requires a nonnegative number (W/m²K)");}const dest=isType?typeProps:props;(dest[name]??={})[property]={measure,value:typed};}
 if(Object.keys(typeProps).length&&!typeName)throw Error("Type properties require IfcTypeName");
 return {globalId:get("IfcGlobalId"),kind,pre,typeName,objectType,family,geometry,hostTag:get("IfcHostTag"),layer:get("IfcLayer"),name:get("IfcName")||record.name||record.id,description:get("IfcDescription"),tag:get("IfcTag"),material:get("IfcMaterial","material"),storey:get("IfcStorey")||"Model",elevation:e,props,typeProps};
}
export function preset(kind){const c=CLASSES[kind];if(!c)throw Error("Unknown class");const data={IfcExportAs:kind,IfcExportType:c.values.filter(Boolean)[0]||"NOTDEFINED",IfcName:kind.slice(3)+"-001",IfcFamilyName:kind.slice(3),IfcTypeName:"Type A",IfcMaterial:"Concrete",IfcStorey:"Level 01",IfcStoreyElevation:"0"};if(kind==="IfcWall"){data.IfcGeometry="Auto";data["Pset_WallCommon.IsExternal"]="true";data["Pset_WallCommon.LoadBearing"]="false";}return data;}
export function stableJSON(x){if(x&&typeof x==="object"&&!Array.isArray(x))return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+stableJSON(x[k])).join(",")+"}";return JSON.stringify(x);}
