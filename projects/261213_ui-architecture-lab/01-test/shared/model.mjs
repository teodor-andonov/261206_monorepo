export const fixture = {
  "objects": [
    {
      "id": "wall",
      "name": "Wall",
      "x": 30,
      "y": 28,
      "width": 100,
      "height": 36
    },
    {
      "id": "slab",
      "name": "Slab",
      "x": 65,
      "y": 88,
      "width": 130,
      "height": 55
    },
    {
      "id": "core",
      "name": "Core",
      "x": 155,
      "y": 28,
      "width": 45,
      "height": 44
    }
  ],
  "selection": [
    "wall"
  ],
  "anchor": "wall",
  "tab": "Plan"
};
export function createModel(initial) {
  const clone=x=>JSON.parse(JSON.stringify(x));
  let state=clone(initial), past=[],future=[],listeners=new Set();
  const notify=()=>listeners.forEach(fn=>fn(clone(state)));
  function commit(next){if(JSON.stringify(next)===JSON.stringify(state))return;past.push(clone(state));state=clone(next);future=[];notify();}
  function select(id,{toggle=false,range=false}={}){
    if(!state.objects.some(o=>o.id===id))return;
    const ids=state.objects.map(o=>o.id);let selection=[id];
    if(range&&state.anchor&&ids.includes(state.anchor)){const a=ids.indexOf(state.anchor),b=ids.indexOf(id);selection=ids.slice(Math.min(a,b),Math.max(a,b)+1);}
    else if(toggle)selection=state.selection.includes(id)?state.selection.filter(x=>x!==id):[...state.selection,id];
    state={...state,selection,anchor:range?state.anchor:id};notify();
  }
  return {setSelection(ids){const selection=[...new Set(ids)].filter(id=>state.objects.some(o=>o.id===id));if(JSON.stringify(selection)===JSON.stringify(state.selection))return;state={...state,selection,anchor:selection.at(-1)??null};notify();},get:()=>clone(state),subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},select,
    clear(){state={...state,selection:[],anchor:null};notify();},
    edit(id,key,value){if(!["name","x","y","width","height"].includes(key))return false;let v=key==="name"?String(value).trim():Number(value);if(key==="name"?!v:(!Number.isFinite(v)||((key==="width"||key==="height")&&v<=0)))return false;const o=state.objects.find(x=>x.id===id);if(!o)return false;commit({...state,objects:state.objects.map(x=>x.id===id?{...x,[key]:v}:x)});return true;},
    reorder(id,before){if(id===before||!state.objects.some(o=>o.id===id)||(before!=null&&!state.objects.some(o=>o.id===before)))return;const item=state.objects.find(o=>o.id===id),objects=state.objects.filter(o=>o.id!==id);objects.splice(before==null?objects.length:objects.findIndex(o=>o.id===before),0,item);commit({...state,objects});},
    tab(tab){if(!["Plan","Detail"].includes(tab))return;state={...state,tab};notify();},
    undo(){if(!past.length)return;future.push(clone(state));state=past.pop();notify();},
    redo(){if(!future.length)return;past.push(clone(state));state=future.pop();notify();},
    canUndo:()=>past.length>0,canRedo:()=>future.length>0,
    reset(){state=clone(initial);past=[];future=[];notify();}
  };
}
