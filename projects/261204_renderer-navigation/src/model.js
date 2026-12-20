import {Box3,BoxGeometry,Vector3} from 'three';

export function boxPart(id,name,group,center,dimensions,color,solid=false) {
  const g=new BoxGeometry(...dimensions).translate(...center);
  const p={id,name,group,color,solid,positions:g.attributes.position.array,
    normals:g.attributes.normal.array,indices:Uint32Array.from(g.index.array)};
  g.dispose();
  return p;
}

export function demo(kind='pavilion'){
  const parts=[];
  const add=(name,group,center,size,color,solid)=>parts.push(boxPart(parts.length+1,name,group,center,size,color,solid));
  const slab=[.70,.71,.73,1], aluminum=[.39,.43,.48,1], glass=[.53,.68,.76,1], walls=[.82,.81,.77,1];
  if(kind==='stress'){
    for(let level=0;level<5;level++)for(let z=0;z<20;z++)for(let x=0;x<20;x++){
      add(`Panel ${parts.length+1}`,`Tier ${level+1}`,[(x-9.5)*2,level*3.2,-(z-9.5)*2],[1.82,.32+(x+z)%7*.08,1.82],(x+z)%3===0?glass:slab);
    }
    return {name:'Panel array',parts,walk:false};
  }
  add('Ground slab','Structure',[0,-.16,0],[19,.32,15],slab);
  add('Upper slab','Structure',[0,3.5,-2],[15,.32,8],slab);
  add('Canopy','Structure',[0,7.1,-2],[16,.3,9],slab);
  add('Back wall','Envelope',[0,1.67,-6],[15,3.34,.3],walls,true);
  add('Left wall','Envelope',[-7.5,1.67,-2],[.3,3.34,8],walls,true);
  add('Right wall','Envelope',[7.5,1.67,-2],[.3,3.34,8],walls,true);
  for(const x of [-6,-3,0,3,6]) for(const z of [-4,2]){
    add(`Column ${x}/${z}`,'Structure',[x,1.67,z],[.32,3.34,.32],aluminum,true);
  }
  for(let i=0;i<10;i++){
    add(`Upper panel ${i+1}`,'Facade',[-6.75+i*1.5,5.35,2],[1.42,3.24,.10],glass);
  }
  for(let i=0;i<4;i++){
    add(`Partition ${i+1}`,'Interior',[1+i*1.15,1.15,-1],[1.15,2.3,.23],walls,true);
  }
  for(let i=0;i<4;i++)add(`Step ${i+1}`,'Interior',[-4,.08*(i+1),-2-i*.42],[1.5,.16*(i+1),.44],slab,true);
  return {name:'Pavilion',parts};
}

export function prepare(model){
  const bounds=new Box3(), point=new Vector3(), entities=new Map();
  let triangles=0;
  for(const p of model.parts){
    const partBox=new Box3();
    for(let i=0;i<p.positions.length;i+=3) partBox.expandByPoint(point.fromArray(p.positions,i));
    bounds.union(partBox);
    const e=entities.get(p.id);
    if(e) e.bounds.union(partBox);
    else entities.set(p.id,{...p,bounds:partBox.clone()});
    triangles+=p.indices.length/3;
  }
  if(bounds.isEmpty()) throw new Error('No visible triangle meshes in this file.');
  return {...model,bounds,entities,triangles};
}
