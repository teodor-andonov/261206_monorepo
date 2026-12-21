// Opt-in local profiling (?profile=1); no artwork metadata or background telemetry.
export const profiling=new URLSearchParams(location.search).get('profile')==='1';
export function profileMeasure(name:string,start:number,duration?:number){
  if(!profiling)return;
  if(performance.getEntriesByName(name).length>=1000)performance.clearMeasures(name);
  performance.measure(name,duration===undefined?{start,end:performance.now()}:{start,duration});
}
if(profiling&&typeof PerformanceObserver!=='undefined'){
  try{new PerformanceObserver(list=>{for(const entry of list.getEntries())profileMeasure('gp5.browser-longtask',entry.startTime,entry.duration);}).observe({type:'longtask',buffered:true});}catch{/* Browser may not support long-task entries. */}
}
