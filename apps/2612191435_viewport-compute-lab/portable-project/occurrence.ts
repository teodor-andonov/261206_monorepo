import {keyPath,containsPath} from './core.ts';
export type Pick={name:string,cell?:number,member?:string,output?:boolean};
export const pickContains=(parent:Pick,child:Pick)=>parent.name===child.name&&(!parent.member||!!child.member&&containsPath(keyPath(parent.member),keyPath(child.member)));
export const picksOverlap=(a:Pick,b:Pick)=>pickContains(a,b)||pickContains(b,a);
