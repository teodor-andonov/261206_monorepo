export type Page = "landing" | "project" | "blog" | "cad" | "dashboard"
export type Status = "Active" | "Review" | "Complete" | "Planned"
export type Project = { id: number; name: string; client: string; status: Status; progress: number; value: number }
export type Model = { count: number; height: number; curvature: number; angle: number; selected: number; grid: boolean }
export type Article = { title: string; category: "Design" | "Technology"; date: string; excerpt: string; body: string[] }
export type State = {
  page: Page; study: number; article: number | null; filter: "All" | Article["category"]; search: string;
  model: Model; projects: Project[]; projectSearch: string; status: "All" | Status; sort: boolean; period: 3 | 6
}
export const pages: ReadonlyArray<{id:Page;label:string;icon:string}> = [
  {id:"landing",label:"Landing",icon:"home"},{id:"project",label:"Project",icon:"folder"},{id:"blog",label:"Blog",icon:"book"},{id:"cad",label:"CAD",icon:"box"},{id:"dashboard",label:"Dashboard",icon:"chart"}
]
export const statuses: readonly Status[] = ["Active","Review","Complete","Planned"]
export const initial: State = {
  page:"landing",study:0,article:null,filter:"All",search:"",
  model:{count:14,height:135,curvature:65,angle:-25,selected:0,grid:true},
  projects:[
    {id:1,name:"The Exchange",client:"Civic Trust",status:"Active",progress:74,value:68000},
    {id:2,name:"North Yard",client:"Studio North",status:"Review",progress:92,value:42000},
    {id:3,name:"West Pavilion",client:"City Council",status:"Complete",progress:100,value:36000},
    {id:4,name:"Field House",client:"Private client",status:"Active",progress:48,value:24500},
    {id:5,name:"Meridian",client:"Urban Partners",status:"Planned",progress:12,value:52000}
  ],projectSearch:"",status:"All",sort:false,period:6
}
export const articles: readonly Article[] = [
  {title:"A building is a set of relationships",category:"Design",date:"16 Dec 2026",excerpt:"What happens when we design systems rather than isolated objects?",body:["A project begins with relationships: between a site and its surroundings, between programme and space, and between a structure and the forces it carries.","Working with explicit relationships makes change a natural part of the process. The model can describe possibilities rather than a single final configuration."]},
  {title:"The case for smaller tools",category:"Technology",date:"12 Dec 2026",excerpt:"Building software that is precise, transparent and easy to adapt.",body:["A tool does not need to do everything to be useful. Small, composable utilities often offer a more predictable workflow than a single complex application.","The challenge is to make the boundaries between these utilities explicit and keep the underlying data accessible."]},
  {title:"Order without uniformity",category:"Design",date:"08 Dec 2026",excerpt:"Repetition as a foundation for variation in architectural systems.",body:["A repeated element can respond to local constraints without losing its identity. The result is neither arbitrary variation nor uniform repetition.","A useful modular system provides a clear rule set while making room for difference."]},
  {title:"A model is not a drawing",category:"Technology",date:"02 Dec 2026",excerpt:"Keeping the information behind a representation accessible.",body:["Drawings and views are different ways to interrogate a model. They each communicate a particular set of relationships.","By separating data from presentation, the same source can support many interpretations without duplicating information."]}
]
export type Action =
  | {type:"page";page:Page} | {type:"study";index:number} | {type:"article";index:number|null}
  | {type:"filter";value:State["filter"]} | {type:"search";value:string}
  | {type:"model";patch:Partial<Model>} | {type:"resetModel"}
  | {type:"projectSearch";value:string} | {type:"status";value:State["status"]} | {type:"sort"}
  | {type:"period";value:3|6} | {type:"addProject";project:Omit<Project,"id">}
export function reduce(s:State,a:Action):State {
  switch(a.type){
    case "page":return {...s,page:a.page,article:null}
    case "study":return {...s,study:a.index}
    case "article":return {...s,article:a.index}
    case "filter":return {...s,filter:a.value}
    case "search":return {...s,search:a.value}
    case "model":{const m={...s.model,...a.patch};return {...s,model:{...m,selected:Math.min(m.selected,m.count-1)}}}
    case "resetModel":return {...s,model:{...initial.model}}
    case "projectSearch":return {...s,projectSearch:a.value}
    case "status":return {...s,status:a.value}
    case "sort":return {...s,sort:!s.sort}
    case "period":return {...s,period:a.value}
    case "addProject":return {...s,projects:[...s.projects,{...a.project,id:Math.max(0,...s.projects.map(p=>p.id))+1}],projectSearch:"",status:"All"}
  }
}
export const money=(n:number)=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:0}).format(n)
export function visibleProjects(s:State):Project[]{
  return s.projects.filter(p=>(s.status==="All"||p.status===s.status)&&(p.name+" "+p.client).toLowerCase().includes(s.projectSearch.toLowerCase())).sort((a,b)=>s.sort?b.value-a.value:a.id-b.id)
}
