import rhino from 'rhino3dm';
export const r=await rhino();
export function synthetic(){
 const d=new r.File3dm();d.settings().modelUnitSystem=r.UnitSystem.Millimeters;
 const layer=new r.Layer();layer.name='Synthetic layer';const layerIndex=d.layers().add(layer);
 const group=new r.Group();group.name='Synthetic group';const groupIndex=d.groups().add(group);
 const material=new r.Material();material.name='Synthetic material';const materialIndex=d.materials().add(material);
 const attr=name=>{const a=new r.ObjectAttributes();a.name=name;a.layerIndex=layerIndex;a.materialSource=r.ObjectMaterialSource.MaterialFromObject;a.materialIndex=materialIndex;a.addToGroup(groupIndex);a.setUserString('role',name);return a};
 const t=d.objects();
 const point=t.addPoint([1000,2000,3000],attr('Fixture point'));
 const poly=t.addPolyline([[0,0,0],[2000,0,0],[2000,2000,0]],attr('Fixture polyline'));
 const curve=t.addCurve(r.Curve.createControlPointCurve([[0,0,0],[1000,1000,0],[2000,0,0]],2),attr('Fixture curve'));
 const mesh=new r.Mesh();for(const p of [[0,0,0],[1000,0,0],[1000,1000,0],[0,1000,0]])mesh.vertices().add(...p);mesh.faces().addQuadFace(0,1,2,3);const face=t.addMesh(mesh,attr('Fixture mesh'));
 const brep=r.Brep.createFromBoundingBox(new r.BoundingBox([0,0,0],[1000,1000,1000]));const box=t.addBrep(brep,attr('Fixture B-rep'));
 const bytes=d.toByteArray();d.delete();return {bytes,point,poly,curve,face,box};
}
export function refreshed(f){
 const d=r.File3dm.fromByteArray(f.bytes);d.objects().get(0).geometry().location=[5000,2000,3000];d.objects().delete(f.poly);
 const bytes=d.toByteArray();d.delete();return bytes;
}



