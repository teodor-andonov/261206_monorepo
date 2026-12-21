import { indexBlocks } from '../core/model.js';

class Selection {
  constructor(engine){this.engine=engine;this.ids=[];}
  get index(){return indexBlocks(this.engine.document);}
  get primary(){return this.ids.at(-1)||null;}
  get entries(){const index=this.index;return this.ids.map(id=>index.get(id)).filter(Boolean);}
  get parent(){return this.entries[0]?.parent||null;}
  get locked(){
    const index=this.index;
    return this.ids.some(id=>{let e=index.get(id);while(e){if(e.block.common.locked)return true;e=e.parent?index.get(e.parent.id):null;}return false;});
  }
  clear(){this.ids=[];}
  select(id,extend=false){
    const index=this.index,e=index.get(id);
    if(!e){this.clear();return;}
    if(!extend||!this.ids.length||!e.parent||e.parent.id!==this.parent?.id){this.ids=[id];return;}
    this.ids=this.ids.includes(id)?this.ids.filter(x=>x!==id):[...this.ids,id];
  }
  set(ids){this.clear();for(const id of ids)this.select(id,true);}
  reconcile(){const index=this.index;const ids=this.ids.filter(id=>index.has(id));const parent=ids.length?index.get(ids[0]).parent?.id:null;this.ids=ids.filter(id=>index.get(id).parent?.id===parent);}
}

export { Selection };
