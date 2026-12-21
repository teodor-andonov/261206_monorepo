import { invariant, copyJson, snapshot, freshId, identifier } from '../core/json.js';
import { builtins, validateConfiguration } from './config.js';

const STORAGE_KEY="penbook-01-app-presets-v1";
class PresetLibrary {
  constructor(registry,storage=null){
    this.registry=registry;this.storage=storage;this.user=[];this.warning="";
    try{
      const raw=storage?.getItem(STORAGE_KEY);
      if(raw){
        const saved=JSON.parse(raw);invariant(Array.isArray(saved),"presets","expected list");
        const ids=new Set(builtins().map(x=>x.id));
        for(const item of saved){
          identifier(item.id,"preset.id");
          invariant(!ids.has(item.id),"preset.id","duplicate");ids.add(item.id);
          invariant(typeof item.name==="string"&&item.name.trim(),"preset.name","expected name");
          this.user.push(snapshot({id:item.id,name:item.name,config:validateConfiguration(item.config,registry)}));
        }
      }
    }catch(e){this.user=[];this.warning="App presets could not be loaded: "+e.message;}
  }
  list(){return [...builtins(),...this.user].map(copyJson);}
  get(id){const p=this.list().find(x=>x.id===id);invariant(p,"preset","not found");return p;}
  save(name,config,id=null){
    name=name.trim();invariant(name&&name.length<=100,"preset.name","enter a name (1–100 characters)");
    const value=validateConfiguration(config,this.registry);
    if(id!==null)invariant(this.user.some(x=>x.id===id),"preset","built-in presets cannot be overwritten");
    const item=snapshot({id:id||freshId(),name,config:value});
    if(id===null)invariant(!this.list().some(x=>x.id===item.id),"preset.id","duplicate ID");
    const next=[...this.user.filter(x=>x.id!==item.id),item];
    this.persist(next);return copyJson(item);
  }
  remove(id){invariant(this.user.some(x=>x.id===id),"preset","built-in presets cannot be removed");this.persist(this.user.filter(x=>x.id!==id));}
  persist(next){
    invariant(this.storage,"presets","browser settings unavailable");
    this.storage.setItem(STORAGE_KEY,JSON.stringify(next));
    this.user=next;this.warning="";
  }
}
export { PresetLibrary, STORAGE_KEY };
