// Regenerate the small, synthetic OpenNURBS sample: node src/build-fixture.mjs
import rhino3dm from 'rhino3dm';
import {writeFile} from 'node:fs/promises';
import {demo} from './model.js';
const r=await rhino3dm(), file=new r.File3dm();
file.settings().modelUnitSystem=r.UnitSystem.Meters;
const layers=new Map();
for(const p of demo().parts){
  const color={r:Math.round(p.color[0]*255),g:Math.round(p.color[1]*255),b:Math.round(p.color[2]*255),a:255};
  if(!layers.has(p.group))layers.set(p.group,file.layers().addLayer(p.group,color));
  const mesh=new r.Mesh(), vertices=mesh.vertices(), faces=mesh.faces();
  for(let i=0;i<p.positions.length;i+=3)vertices.add(p.positions[i],-p.positions[i+2],p.positions[i+1]);
  for(let i=0;i<p.indices.length;i+=3)faces.addTriFace(p.indices[i],p.indices[i+1],p.indices[i+2]);
  mesh.normals().computeNormals();
  const a=new r.ObjectAttributes();a.name=p.name;a.layerIndex=layers.get(p.group);
  a.colorSource=r.ObjectColorSource.ColorFromObject;a.objectColor=color;
  a.setUserString('Element',String(p.id));a.setUserString('Zone',p.group);
  file.objects().addMesh(mesh,a);
}
await writeFile(new URL('../public/rhino-demo.3dm',import.meta.url),file.toByteArray());
