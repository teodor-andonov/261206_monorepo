const alphabet="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
export const validIfcGuid=v=>typeof v==="string"&&/^[0-3][0-9A-Za-z_$]{21}$/.test(v);
export function ifcGuid(uuid=crypto.randomUUID()){let n=BigInt("0x"+uuid.replaceAll("-","")),s="";for(let i=0;i<22;i++){s=alphabet[Number(n&63n)]+s;n>>=6n;}return s;}
export function occurrenceIds(records,mappings){const ids=new Array(records.length),used=new Map();function put(i,id){if(used.has(id))throw Error("Duplicate IFC GlobalId "+id+": "+records[used.get(id)].name+" / "+records[i].name);used.set(id,i);ids[i]=id;}
for(let i=0;i<records.length;i++){const id=mappings[i].globalId;if(id){if(!validIfcGuid(id))throw Error(records[i].name+": invalid IFC::GlobalId (expected a 22-character IFC GUID)");put(i,id);}}
for(let i=0;i<records.length;i++){if(ids[i])continue;const raw=String(records[i].id);if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(raw))throw Error(records[i].name+": source object has no valid stable UUID; supply IFC::GlobalId");put(i,ifcGuid(raw));}return ids;}
