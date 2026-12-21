// A bounded 2D-canvas rasterizer for browsers that expose neither graphics API.
import {BoxGeometry,Color,Matrix4,Vector3,WebGLCoordinateSystem} from 'three';

export const softwareTriangleLimit=40000;
export function clipNear(vertices){
  const result=[];
  for(let i=0;i<vertices.length;i++){
    const a=vertices[i],b=vertices[(i+1)%vertices.length],da=a[2]+a[3],db=b[2]+b[3];
    if(da>=0)result.push(a);
    if((da>=0)!==(db>=0)){
      const t=da/(da-db);result.push(a.map((v,j)=>v+(b[j]-v)*t));
    }
  }
  return result;
}
const edge=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
export function drawTriangle(pixels,depth,w,h,a,b,c,color){
  const area=edge(a,b,c[0],c[1]);
  if(!Number.isFinite(area)||Math.abs(area)<1e-6)return;
  const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))), x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
  const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))), y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const l=edge(b,c,x+.5,y+.5)/area, m=edge(c,a,x+.5,y+.5)/area, n=1-l-m;
    if(l<0||m<0||n<0)continue;
    const z=l*a[2]+m*b[2]+n*c[2], i=y*w+x;
    if(z>=depth[i]||z>1)continue;
    depth[i]=z;
    pixels[i*4]=color[0];pixels[i*4+1]=color[1];pixels[i*4+2]=color[2];
  }
}
const light=new Vector3(.4,.85,.5).normalize();
const proxiesLimit=2000;
function prepareSoftware(objects){
  const total=objects.reduce((n,m)=>n+m.geometry.index.count/3,0);
  if(total<=softwareTriangleLimit)return {objects,proxies:false};
  // Keep the software path bounded for heavy local files; simple boxes are a deliberate approximation.
  const list=[];
  for(const m of objects.slice(0,proxiesLimit)){
    m.geometry.computeBoundingBox();
    const box=m.geometry.boundingBox, size=box.getSize(new Vector3()), center=box.getCenter(new Vector3());
    if(box.isEmpty())continue;
    const proxy=new BoxGeometry(...size.toArray()).translate(...center.toArray());
    list.push({geometry:proxy,source:m});
  }
  return {objects:list,proxies:true};
}
export function makeSoftware(canvas){
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('Canvas 2D is unavailable.');
  let scene={objects:[],proxies:false}, image, depth, lastKey;
  const matrix=new Matrix4(), color=new Color(), backdrop=new Color(), normal=new Vector3(), v1=new Vector3(), v2=new Vector3(), v3=new Vector3();
  function release(){if(scene.proxies)for(const o of scene.objects)o.geometry.dispose();}
  return {
    kind:'cpu',get simplified(){return scene.proxies;},
    setObjects(objects){release();scene=prepareSoftware(objects);lastKey=null;},
    resize(w,h){
      const scale=Math.min(1,540/Math.max(w,h));
      const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
      if(image&&width===canvas.width&&height===canvas.height)return;
      canvas.width=width;canvas.height=height;image=ctx.createImageData(width,height);depth=new Float32Array(width*height);lastKey=null;
    },
    draw(state,camera,id,background){
      if(!image)return null;
      if(camera.coordinateSystem!==WebGLCoordinateSystem){camera.coordinateSystem=WebGLCoordinateSystem;camera.updateProjectionMatrix();}
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      const k=matrix.elements.join(',')+'|'+id+'|'+background;
      if(k===lastKey)return null;
      lastKey=k;
      backdrop.setStyle(background).getRGB(backdrop,'srgb');
      const red=backdrop.r*255,green=backdrop.g*255,blue=backdrop.b*255;
      const w=canvas.width,h=canvas.height,px=image.data;depth.fill(Infinity);
      for(let i=0;i<px.length;i+=4){px[i]=red;px[i+1]=green;px[i+2]=blue;px[i+3]=255;}
      const e=matrix.elements;
      for(const entry of scene.objects){
        const mesh=entry.source??entry, geom=entry.geometry, a=geom.attributes.position.array, ids=geom.index.array;
        mesh.material.color.getRGB(color,'srgb');
        const projected=[];
        for(let i=0;i<a.length;i+=3){
          const x=a[i],y=a[i+1],z=a[i+2];
          projected.push([e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],
            e[2]*x+e[6]*y+e[10]*z+e[14],e[3]*x+e[7]*y+e[11]*z+e[15]]);
        }
        for(let i=0;i<ids.length;i+=3){
          const indices=[ids[i],ids[i+1],ids[i+2]], q=indices.map(j=>projected[j]);
          if(q.some(x=>!x))continue;
          const clipped=q.every(x=>x[2]>=-x[3])?q:clipNear(q);
          if(clipped.length<3||clipped.some(x=>!(x[3]>1e-8)))continue;
          const s=clipped.map(([x,y,z,cw])=>[(x/cw+1)*w/2,(1-y/cw)*h/2,z/cw]);
          v1.fromArray(a,indices[0]*3);v2.fromArray(a,indices[1]*3).sub(v1);v3.fromArray(a,indices[2]*3).sub(v1);
          normal.crossVectors(v2,v3).normalize();
          const tone=.56+.38*Math.max(0,normal.dot(light))+.06*Math.max(0,normal.y);
          const rgb=[color.r*255*tone,color.g*255*tone,color.b*255*tone];
          for(let n=1;n<s.length-1;n++)drawTriangle(px,depth,w,h,s[0],s[n],s[n+1],rgb);
        }
      }
      ctx.putImageData(image,0,0);
      return scene.objects.length;
    },
    dispose:release,
  };
}
