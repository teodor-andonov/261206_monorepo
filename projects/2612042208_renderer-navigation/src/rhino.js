// Direct OpenNURBS/Rhino file reader. Leaves all tessellation to the file author.
const metres={Angstroms:1e-10,Nanometers:1e-9,Microns:1e-6,Millimeters:.001,Centimeters:.01,Decimeters:.1,
  Meters:1,Dekameters:10,Hectometers:100,Kilometers:1e3,Megameters:1e6,Gigameters:1e9,Microinches:2.54e-8,
  Mils:2.54e-5,Inches:.0254,Feet:.3048,Yards:.9144,Miles:1609.344,PrinterPoints:.0254/72,
  PrinterPicas:.0254/6,NauticalMiles:1852,AstronomicalUnits:149597870700,LightYears:9.4607304725808e15,Parsecs:3.08567758149e16};
const enumKey=(values,value)=>Object.keys(values).find(k=>values[k]?.value===value?.value);
const fallback=[.66,.68,.70,1];

function meshBuffers(mesh,scale){
  if(!mesh)return null;
  const data=mesh.toThreejsBuffers(true);
  if(!data?.position?.length||!data.index?.length)return null;
  const positions=Float32Array.from(data.position,x=>x*scale);
  return {positions,normals:Float32Array.from(data.normal??[]),indices:Uint32Array.from(data.index)};
}

export function readRhino(rhino,bytes,name){
  if(bytes.byteLength>96*1024*1024)throw new Error('Rhino files are limited to 96 MB in this lab.');
  const doc=rhino.File3dm.fromByteArray(bytes);
  if(!doc)throw new Error('Could not read this Rhino file.');
  const parts=[];let omitted=0,triangles=0;
  try{
    const settings=doc.settings(), unit=enumKey(rhino.UnitSystem,settings.modelUnitSystem);
    settings.delete();
    const scale=metres[unit]??1;
    const layers=doc.layers(), objects=doc.objects(), layerByIndex=new Map(), layerById=new Map();
    {
      for(let i=0;i<layers.count;i++){
        const l=layers.get(i);
        const entry={name:l.fullPath||l.name,color:l.color,visible:l.visible,parent:l.parentLayerId};
        layerByIndex.set(l.index,entry);layerById.set(l.id,entry);
        l.delete();
      }
      for(let i=0;i<objects.count;i++){
        const obj=objects.get(i), attrs=obj.attributes(), geometry=obj.geometry();
        try{
          const layer=layerByIndex.get(attrs.layerIndex);
          let current=layer, hidden=!attrs.visible, seen=new Set();
          while(current&&!seen.has(current)){
            seen.add(current);hidden||=!current.visible;current=layerById.get(current.parent);
          }
          if(hidden||attrs.isInstanceDefinitionObject){omitted++;continue;}
          const rgb=attrs.colorSource.value===rhino.ObjectColorSource.ColorFromObject.value?attrs.objectColor:layer?.color;
          const color=rgb?[rgb.r/255,rgb.g/255,rgb.b/255,1]:fallback;
          const group=layer?.name??'Default';
          const metadata=attrs.getUserStrings()??[];
          const properties=metadata.length?[{name:'Rhino user text',properties:metadata}]:[];
          const buffers=[];
          const push=m=>{
            if(!m)return;
            try{const b=meshBuffers(m,scale);if(b)buffers.push(b);}
            finally{if(m!==geometry)m.delete();}
          };
          if(geometry instanceof rhino.Mesh)push(geometry);
          else if(geometry instanceof rhino.Extrusion)push(geometry.getMesh(rhino.MeshType.Render));
          else if(geometry instanceof rhino.Brep){
            const faces=geometry.faces();
            try{
              for(let f=0;f<faces.count;f++){
                const face=faces.get(f);try{push(face.getMesh(rhino.MeshType.Render));}finally{face.delete();}
              }
            }finally{faces.delete();}
          }
          if(!buffers.length){omitted++;continue;}
          for(const b of buffers){
            triangles+=b.indices.length/3;
            if(triangles>3_000_000)throw new Error('The visible mesh geometry exceeds the 3 million triangle limit.');
            parts.push({...b,id:i+1,name:attrs.name||`Rhino object ${i+1}`,type:'Rhino surface mesh',group,properties,color});
          }
        }finally{geometry?.delete();attrs.delete();obj.delete();}
      }
    }
    return {name,parts,omitted,unitsAssumed:!metres[unit]};
  }finally{doc.delete();}
}
