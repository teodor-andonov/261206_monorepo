export const r:any;
export type Fixture={bytes:Uint8Array;point:string;poly:string;curve:string;face:string;box:string};
export function synthetic():Fixture;
export function refreshed(f:Fixture):Uint8Array;
