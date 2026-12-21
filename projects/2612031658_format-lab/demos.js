import website from './fixtures/website-site.json' with { type: 'json' };
const paragraph='# Design intent\n\nThe canopy is composed of three panel families.\nPreserve visual continuity while minimizing geometric variation.\n\n- Compare flat and curved panels\n- Review tolerances and material assignments\n\nStatus: **work in progress**.';
const mk=(id,markdown)=>({id,kind:'content',type:'markdown',data:{markdown}});
const image=(id,caption)=>({id,kind:'content',type:'image',data:{resourceId:'facade-study',caption,fit:'contain'}});
const cont=(id,layout,children,more={})=>({id,kind:'container',layout,gap:12,...more,children});
const pb=(id,title,root,view='scroll')=>({format:'penbook',version:1,id,title,preset:{view},root});
export function demo(name,count=120){
  if(name==='website')return structuredClone(website);
  if(name==='note')return pb('note-001','Canopy research',cont('root','vertical-flow',[mk('intro',paragraph),cont('pair','horizontal-flow',[image('fig-1','Facade panel arrangement'),mk('notes','## Review\n\nArea: 2,480 m²\n\nCheck interfaces around the roof opening.')]),mk('next','## Next steps\n\nTest the three panel families against the reference model.')]));
  if(name==='board')return pb('board-001','Facade composition board',cont('root','freeform',[{...mk('title','# Facade alternatives'),placement:{x:24,y:24},width:400,height:80},{...image('image-a','Option A'),placement:{x:24,y:120},width:320,height:210,rotation:0},{...mk('note-a','## Option A\n\nUniform grid; reduced variation.'),placement:{x:360,y:120},width:260,height:210},{...mk('note-b','## Decision\n\nReview tolerance ±2 mm.'),placement:{x:24,y:350},width:596,height:120}],{width:660,height:500,background:'#f3f3f3'}),'canvas');
  if(name==='view')return {schemaVersion:1,type:'view',id:'facade-overview',name:'Facade overview',models:['frame','facade'],camera:{projection:'perspective',position:[396.22,-258.78,325.82],target:[103.38,71.56,-19.73],verticalSize:235,up:[0,0,1]},style:{mode:'property',property:['attributes','finish'],background:'#f3f4f0',surface:'#bfc8bd',edge:'#34443c',edges:true,opacity:1},analysis:{attribute:'finish',categories:{anodised:'#8faaa0',painted:'#cf7755'},legend:true},filters:[],annotations:[{type:'label',object:{modelId:'facade',id:'P001'},text:'Entrance panel'},{type:'line',from:[5,0,0],to:[5,150,0],color:'#ad5a38'}]};
  const records=Array.from({length:count},(_,i)=>({id:'P'+String(i+1).padStart(3,'0'),family:['A','B','C'][i%3],area:Math.round((2.4+(i%17)*.13)*100)/100,material:i%3===0?'aluminium':'glass',level:Math.floor(i/12)+1,locked:i%11===0}));
  if(name==='assignments')return {schemaVersion:1,modelId:'facade',assignments:records.map((p,i)=>({id:p.id,tags:i%5===0?['edge','review']:i%3===0?['opaque']:['typical'],finish:i%3===0?'painted':'anodised',checked:i%4===0}))};
  return {schemaVersion:1,modelId:'facade',units:'m',records};
}
export const names={note:'Penbook / Research note',board:'Penbook / Composition board',view:'Archbook / Model view',panels:'Archbook / Panel records',assignments:'Archbook / Manual assignments',website:'Website Builder / Complete site.json'};
