// Generate local raster install icons with Node built-ins (no runtime library).
import {deflateSync} from 'node:zlib';
import {writeFile} from 'node:fs/promises';
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function chunk(type,data){const name=Buffer.from(type),payload=Buffer.concat([name,data]);let c=0xffffffff;for(const x of payload)c=crcTable[(c^x)&255]^(c>>>8);const size=Buffer.alloc(4),sum=Buffer.alloc(4);size.writeUInt32BE(data.length);sum.writeUInt32BE((c^0xffffffff)>>>0);return Buffer.concat([size,payload,sum])}
function pixel(x,y){
 const corner=Math.hypot(Math.max(0,96-x,x-416),Math.max(0,96-y,y-416));
 if(corner>96)return [0,0,0,0];
 let v=39;
 if(x>=136&&x<=376&&y>=92&&y<=420&&(y>=170||x<=298+y-92))v=x>=298&&y<=170?184:245;
 for(const [yy,end] of [[218,332],[269,332],[320,288]])if(Math.hypot(Math.max(180-x,0,x-end),y-yy)<=8.5)v=85;
 return [v,v,v,255];
}
export async function buildIcons(){
 for(const n of [192,512]){
  const raw=Buffer.alloc((n*4+1)*n),header=Buffer.alloc(13);header.writeUInt32BE(n,0);header.writeUInt32BE(n,4);header[8]=8;header[9]=6;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)raw.set(pixel((x+.5)*512/n,(y+.5)*512/n),y*(n*4+1)+1+x*4);
  await writeFile('build/icon-'+n+'.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
 }
}
