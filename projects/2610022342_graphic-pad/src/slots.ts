export const slotDefinitions={
  color:{label:'Colour',values:['#222222','#ffffff','#e03040','#3377ee','#a0b4a4'] as (string|number)[]},
  strokeWidth:{label:'Stroke width',values:[1,2,4,8,16] as (string|number)[],min:0,max:1000},
  opacity:{label:'Opacity',values:[10,25,50,75,100] as (string|number)[],min:0,max:100},
  fontSize:{label:'Font size',values:[12,16,24,32,48] as (string|number)[],min:1,max:1000},
  smoothing:{label:'Smoothing',values:[0,25,50,75,100] as (string|number)[],min:0,max:100},
  radius:{label:'Corner radius',values:[0,4,8,16,32] as (string|number)[],min:0,max:10000},
};
export type SlotKey=keyof typeof slotDefinitions;
export type SlotSets=Partial<Record<SlotKey,(string|number)[]>>;
export function validSlotValue(key:SlotKey,value:unknown):string|number|null {
  if(key==='color'){
    if(typeof value!=='string')return null;const color=value.trim();
    return /^(?:#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})|[a-z]+|(?:rgb|hsl)a?\([\d.%+\-, /]+\))$/i.test(color)&&!['inherit','initial','unset','currentcolor'].includes(color.toLowerCase())?color:null;
  }
  const number=Number(value),definition=slotDefinitions[key];
  return (typeof value==='number'||typeof value==='string'&&!!value.trim())&&Number.isFinite(number)&&number>=definition.min&&number<=definition.max?number:null;
}
export function cleanSlots(value:unknown):SlotSets {
  const result:SlotSets={};if(!value||typeof value!=='object')return result;
  for(const key of Object.keys(slotDefinitions) as SlotKey[]){const values=(value as SlotSets)[key];if(!Array.isArray(values)||values.length!==5)continue;
    const clean=values.map(v=>validSlotValue(key,v));if(clean.every(v=>v!==null))result[key]=clean as (string|number)[];
  }return result;
}
export function resolveSlots(key:SlotKey,documentSlots:SlotSets={},appSlots:SlotSets={}):(string|number)[]{return [...(documentSlots[key]||appSlots[key]||slotDefinitions[key].values)];}
