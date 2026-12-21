// JSON syntax is parsed by the browser. Reject values which JSON.stringify would
// silently replace or which exceed Number's safe integer range.
export function checkJson(value){
  if(typeof value==='number'){
    if(!Number.isFinite(value))throw Error('Number exceeds JavaScript’s finite range.');
    if(Number.isInteger(value)&&!Number.isSafeInteger(value))throw Error('Integer exceeds JavaScript’s safe range (±9,007,199,254,740,991).');
  }else if(value!==null&&typeof value==='object'){
    for(const child of Object.values(value))checkJson(child);
  }
  return value;
}
export function parseJson(text){return checkJson(JSON.parse(text.replace(/^\uFEFF/,'')));}
export function formatJson(value){return JSON.stringify(checkJson(value),null,2)+'\n';}
