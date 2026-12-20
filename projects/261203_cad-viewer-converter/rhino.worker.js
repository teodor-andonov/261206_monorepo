// Workers own their WASM instances; only serializable geometry and source bytes cross the boundary.
import {initRhino,readRhino,makeRhinoDemo} from "./rhino.js";
import {initNativeRhino,prepareNativeRecords} from "./native-nurbs.js";
import {expandBlocks} from "./block.js";
import {prepareSubDRecords} from "./subd.js";
import {prepareRhinoPreview} from "./rhino-preview.js";
import {prepareSampledRecords} from "./conversion.js";
import {writeIFC} from "./ifc.js";
import {makeIFCDemo} from "./ifc-demo.js";
import {inspectRhino,sha} from "./rhino-archive.js";
const progress=stage=>self.postMessage({stage});
self.onmessage=async({data})=>{try{let result,transfer=[];if(data.task==="read"){
const bytes=new Uint8Array(data.bytes);progress("Reading Rhino objects…");let rhino=readRhino(await initRhino(),bytes),normalizedBytes=null;if(rhino.records.some(r=>/InstanceReference/.test(r.geometry))){progress("Expanding block instances…");const expanded=await expandBlocks(await initNativeRhino(),bytes);normalizedBytes=expanded.bytes;rhino=readRhino(await initRhino(),normalizedBytes);rhino.blockExpansion=expanded.count;rhino.blockDefinitions=expanded.definitions||[];rhino.blockInstances=expanded.roots||[];}if(rhino.records.some(r=>r.geometry==="SubD")){progress("Meshing SubD limit surfaces…");prepareSubDRecords(await initNativeRhino(),normalizedBytes||bytes,rhino.records);rhino.warnings=rhino.records.filter(r=>!r.complete&&!r.pointGeometry).map(r=>r.name+": "+r.diagnostic);}if(rhino.records.some(r=>!r.complete&&/Brep|Surface|Extrusion/i.test(r.geometry))){progress("Sampling trimmed surface previews…");prepareRhinoPreview(await initNativeRhino(),normalizedBytes||bytes,rhino.records);}result={rhino,normalizedBytes};if(normalizedBytes)transfer.push(normalizedBytes.buffer);
}else if(data.task==="ifc"){const {mode,configuration,representationTest,mapping,name}=data;let records=data.records;const bytes=new Uint8Array(data.bytes);if(records.some(r=>!r.pointGeometry&&r.geometry!=="Mesh"&&!r.planarFaces?.length&&(mode==="native"||/Curve|Line|Arc|Polyline/i.test(r.geometry)))){progress("Reading exact Rhino B-rep topology…");records=prepareNativeRecords(await initNativeRhino(),bytes,records);}if(configuration)records=prepareSampledRecords(records,configuration);progress("Writing IFC entities…");result=writeIFC(records,{name,mode,mapping,representationTest,geometrySettings:configuration?{...configuration.geometry,sphere:configuration.sphere}:null,naming:configuration?.naming||"source"});
}else if(data.task==="demo"){progress("Generating Rhino demo…");result=makeIFCDemo(await initNativeRhino(),{extended:true});transfer.push(result.buffer);
}else if(data.task==="mesh-demo"){result=makeRhinoDemo(await initRhino());transfer.push(result.buffer);
}else if(data.task==="archive"){const bytes=new Uint8Array(data.bytes);result={...inspectRhino(await initRhino(),bytes),sha256:await sha(bytes)};}else throw Error("Unknown Rhino worker task");self.postMessage({result},transfer);
}catch(e){self.postMessage({error:e.message||String(e)});}};
