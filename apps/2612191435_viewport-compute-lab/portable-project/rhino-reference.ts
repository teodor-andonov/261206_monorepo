import type {Value,Member} from './core.ts';
export type RhinoAsset={path:string;objects:Record<string,Member>;units:string;factorToMetres:number};
let assets:Record<string,RhinoAsset>={};
export function setRhinoAssets(next:Record<string,RhinoAsset>){assets=next}
export function reference3dm(path:string,guids:string[]):Value{
 const asset=assets[path];if(!asset)throw Error('Missing or unreadable Rhino asset: '+path);
 if(!Array.isArray(guids)||new Set(guids).size!==guids.length)throw Error('Reference requires unique Rhino GUIDs');
 const members=guids.map(guid=>asset.objects[guid]??{id:guid,kind:'rhino-missing',geometry:[],properties:{asset:path,guid,status:'Missing GUID after refresh'}});
 return {kind:'collection',members,properties:{asset:path,units:asset.units,factorToMetres:asset.factorToMetres,missing:members.filter(x=>x.kind==='rhino-missing').map(x=>x.id)}};
}
