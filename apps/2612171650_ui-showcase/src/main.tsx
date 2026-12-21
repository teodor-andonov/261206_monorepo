import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import {
  ArrowDownToLine, ArrowRight, ArrowUpRight, Box, Check, ChevronDown, CircleHelp,
  Command, FileText, Folder, Grid2X2, Layers, LayoutDashboard, Menu, MousePointer2,
  Move, Plus, RotateCcw, Search, Settings, SlidersHorizontal, Square, TrendingUp,
  X, ZoomIn, ZoomOut, BookOpen, PanelLeft, Globe, CalendarDays, Copy, ExternalLink
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Slider } from "@/components/ui/slider"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { Separator } from "@/components/ui/separator"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { Textarea } from "@/components/ui/textarea"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { NavigationMenu, NavigationMenuList, NavigationMenuItem, NavigationMenuLink, navigationMenuTriggerStyle } from "@/components/ui/navigation-menu"
import { AspectRatio } from "@/components/ui/aspect-ratio"
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"
import OfficialDashboard from "./official-dashboard"
import "./index.css"

type Page = "landing" | "project" | "blog" | "cad" | "dashboard"
const pages: {id: Page; label: string; icon: typeof Globe}[] = [
  {id:"landing",label:"Landing",icon:Globe},
  {id:"project",label:"Project",icon:Folder},
  {id:"blog",label:"Blog",icon:BookOpen},
  {id:"cad",label:"CAD",icon:Box},
  {id:"dashboard",label:"Dashboard",icon:LayoutDashboard}
]
const money = (n:number) => new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:0}).format(n)
function ThemeBridge() {
  useEffect(() => {
    const root = document.documentElement
    const media = matchMedia("(prefers-color-scheme: dark)")
    const sync = () => {
      const stored = localStorage.getItem("testlab-theme")
      const theme = root.dataset.theme || (stored === "dark" || stored === "light" ? stored : media.matches ? "dark" : "light")
      root.classList.toggle("dark",theme === "dark")
      root.style.colorScheme = theme
    }
    sync()
    window.addEventListener("testlab:themechange",sync)
    media.addEventListener("change",sync)
    return () => { window.removeEventListener("testlab:themechange",sync); media.removeEventListener("change",sync) }
  },[])
  return null
}
function Art({kind=0,className=""}:{kind?:number;className?:string}) {
  // Deliberately schematic, local artwork; no network assets.
  return <svg viewBox="0 0 640 400" role="img" aria-label="Abstract architectural study" className={"block h-full w-full bg-muted "+className} preserveAspectRatio="xMidYMid slice">
    <defs><pattern id={"grid-"+kind} width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" strokeOpacity=".10"/></pattern></defs>
    <rect width="640" height="400" fill={"url(#grid-"+kind+")"}/>
    {kind%3===0 ? <g transform="translate(320 208)">{Array.from({length:19},(_,i)=>{
      const k=i/18; const x=-230+k*460; const y=75*Math.sin(k*Math.PI*1.3)-32
      return <g key={i} stroke="currentColor" fill="currentColor" fillOpacity={.025+i*.007} strokeOpacity=".65"><path d={"M "+x+" "+y+" l 24 -110 95 33 -24 110 z"}/><path d={"M "+x+" "+y+" l 95 33 0 65 -95 -33 z"} fillOpacity=".12"/></g>
    })}</g> : kind%3===1 ? <g transform="translate(320 190)" fill="none" stroke="currentColor" strokeOpacity=".65">{Array.from({length:16},(_,i)=><ellipse key={i} rx={70+i*10} ry={30+i*5} transform={"rotate("+(-40+i*5)+")"}/>)}</g> : <g transform="translate(100 72)">{Array.from({length:9},(_,i)=><g key={i} fill="currentColor" fillOpacity={.04+i*.028} stroke="currentColor" strokeOpacity=".5"><path d={"M "+i*47+" "+(125-i*8)+" l 95 -45 0 155 -95 45 z"}/><path d={"M "+i*47+" "+(125-i*8)+" l 95 -45 -28 -28 -95 45 z"} fillOpacity=".20"/></g>)}</g>}
  </svg>
}
function Contact({open,setOpen,title="Get in touch"}:{open:boolean;setOpen:(v:boolean)=>void;title?:string}) {
  const [sent,setSent]=useState(false)
  useEffect(()=>{if(open)setSent(false)},[open])
  return <Dialog open={open} onOpenChange={setOpen}><DialogContent>
    <DialogHeader><DialogTitle>{sent?"Thanks for reaching out":title}</DialogTitle><DialogDescription>{sent?"Your demo submission has been recorded for this session.":"Tell us a little about what you're working on. This is a local demo."}</DialogDescription></DialogHeader>
    {sent?<DialogFooter><Button onClick={()=>setOpen(false)}>Done</Button></DialogFooter>:<form className="grid gap-4" onSubmit={e=>{e.preventDefault();setSent(true)}}>
      <div className="grid gap-2"><Label htmlFor="contact-name">Name</Label><Input id="contact-name" placeholder="Alex Morgan" required/></div>
      <div className="grid gap-2"><Label htmlFor="contact-email">Email</Label><Input id="contact-email" type="email" placeholder="alex@example.com" required/></div>
      <div className="grid gap-2"><Label htmlFor="contact-msg">Message</Label><Textarea id="contact-msg" placeholder="Tell us about your project" required/></div>
      <DialogFooter><Button variant="outline" type="button" onClick={()=>setOpen(false)}>Cancel</Button><Button type="submit">Send message <ArrowRight/></Button></DialogFooter>
    </form>}
  </DialogContent></Dialog>
}
function SiteNav({go,onContact}:{go:(p:Page)=>void;onContact:()=>void}) {
  return <nav className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 md:px-10">
    <button className="flex items-center gap-2 text-lg font-semibold tracking-tight" onClick={()=>go("landing")}><Box className="size-5"/> formwork.</button>
    <div className="flex items-center gap-2 sm:gap-5 text-sm">
      <NavigationMenu><NavigationMenuList>
      <NavigationMenuItem><NavigationMenuLink className={navigationMenuTriggerStyle()} href="#project" onClick={e=>{e.preventDefault();go("project")}}>Work</NavigationMenuLink></NavigationMenuItem>
      <NavigationMenuItem><NavigationMenuLink className={navigationMenuTriggerStyle()} href="#blog" onClick={e=>{e.preventDefault();go("blog")}}>Journal</NavigationMenuLink></NavigationMenuItem>
      </NavigationMenuList></NavigationMenu>
      <Button onClick={onContact}>Contact <ArrowUpRight/></Button>
    </div>
  </nav>
}
function Landing({go}:{go:(p:Page)=>void}) {
  const [contact,setContact]=useState(false)
  const features=[{icon:Layers,title:"Designed to evolve",description:"From concept studies to coordinated delivery, develop your ideas without starting over."},{icon:Grid2X2,title:"One shared workspace",description:"Keep your drawings, models and project information in a single place."},{icon:SlidersHorizontal,title:"Control the details",description:"Explore options and adjust parameters with clarity at every scale."}]
  return <div><SiteNav go={go} onContact={()=>setContact(true)}/>
    <main className="mx-auto max-w-7xl px-5 md:px-10">
      <section className="grid items-center gap-10 py-16 md:grid-cols-[1fr_1.1fr] md:py-24">
        <div className="space-y-6"><Badge variant="outline">Introducing Formwork 1.0 <ArrowUpRight/></Badge>
          <h1 className="max-w-xl text-5xl font-semibold tracking-tighter sm:text-6xl lg:text-7xl">Make space for better ideas.</h1>
          <p className="max-w-lg text-lg leading-relaxed text-muted-foreground">A modern workspace for design teams. Think, model and deliver ambitious work with less friction.</p>
          <div className="flex flex-wrap gap-2"><Button size="lg" onClick={()=>go("cad")}>Explore the workspace <ArrowRight/></Button><Button size="lg" variant="outline" onClick={()=>go("project")}>View a project</Button></div>
          <p className="text-xs text-muted-foreground">Built for the way design teams work.</p>
        </div>
        <Card className="overflow-hidden p-0"><div className="flex items-center justify-between border-b px-4 py-3 text-xs text-muted-foreground"><span className="flex items-center gap-2"><Box className="size-4"/> Concept model</span><Badge variant="secondary">Live preview</Badge></div><AspectRatio ratio={4/3}><Art kind={0}/></AspectRatio><div className="flex items-center justify-between border-t px-4 py-3 text-xs"><span>Form study / 001</span><span className="text-muted-foreground">Perspective</span></div></Card>
      </section>
      <Separator/>
      <section className="py-14"><div className="mb-7 max-w-xl"><h2 className="text-3xl font-semibold tracking-tight">Everything you need to move forward.</h2><p className="mt-2 text-muted-foreground">Simple tools that make complex projects more manageable.</p></div><div className="grid gap-4 md:grid-cols-3">{features.map(f=><Card key={f.title}><CardHeader><f.icon className="mb-2 size-6"/><CardTitle>{f.title}</CardTitle><CardDescription>{f.description}</CardDescription></CardHeader></Card>)}</div></section>
      <section className="grid gap-8 border-t py-14 md:grid-cols-2"><div><h2 className="text-3xl font-semibold tracking-tight">Frequently asked questions</h2><p className="mt-2 text-muted-foreground">A few things you might want to know.</p></div><Accordion>{[["Who is Formwork for?","Architects, designers and anyone managing a spatial design project."],["Does it work offline?","This showcase runs entirely in your browser after its assets have loaded."],["Can I collaborate with my team?","Collaboration is a concept for the product, not a feature of this local demo."]].map(([q,a])=><AccordionItem key={q} value={q}><AccordionTrigger>{q}</AccordionTrigger><AccordionContent>{a}</AccordionContent></AccordionItem>)}</Accordion></section>
      <section className="mb-14 flex flex-col items-start justify-between gap-4 rounded-xl border bg-muted p-8 sm:flex-row sm:items-center"><div><h2 className="text-2xl font-semibold tracking-tight">Start with an idea.</h2><p className="text-muted-foreground">See what a different workflow could look like.</p></div><Button onClick={()=>setContact(true)}>Get in touch <ArrowRight/></Button></section>
      <footer className="flex justify-between gap-4 border-t py-6 text-sm text-muted-foreground"><span>© 2026 Formwork Studio</span><span>Design tools for the built environment</span></footer>
    </main><Contact open={contact} setOpen={setContact}/>
  </div>
}
function Project({go}:{go:(p:Page)=>void}) {
  const [contact,setContact]=useState(false),[image,setImage]=useState(0),[details,setDetails]=useState(false)
  const titles=["Envelope study","Spatial organisation","Modular system"]
  return <div><SiteNav go={go} onContact={()=>setContact(true)}/><main className="mx-auto max-w-7xl px-5 py-10 md:px-10">
    <Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink href="#landing" onClick={e=>{e.preventDefault();go("landing")}}>Home</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator/><BreadcrumbItem>Selected work</BreadcrumbItem><BreadcrumbSeparator/><BreadcrumbItem><BreadcrumbPage>The Exchange</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
    <header className="my-8 grid gap-5 md:grid-cols-[1fr_auto] md:items-end"><div><div className="mb-3 flex gap-2"><Badge variant="secondary">Architecture</Badge><Badge variant="outline">2026</Badge></div><h1 className="text-5xl font-semibold tracking-tighter sm:text-6xl">The Exchange</h1><p className="mt-3 max-w-xl text-lg text-muted-foreground">A new civic interface for a changing city.</p></div><Button variant="outline" onClick={()=>setDetails(true)}>Project information <ArrowUpRight/></Button></header>
    <div className="overflow-hidden rounded-xl border"><AspectRatio ratio={16/7}><Art kind={image}/></AspectRatio><div className="flex items-center justify-between gap-3 border-t p-3 text-sm"><span>{titles[image]}</span><div className="flex gap-1">{titles.map((t,i)=><Button key={t} variant={i===image?"default":"outline"} size="sm" onClick={()=>setImage(i)} aria-label={t}>{i+1}</Button>)}</div></div></div>
    <div className="grid gap-10 py-10 md:grid-cols-[2fr_1fr]"><div className="space-y-5"><h2 className="text-3xl font-semibold tracking-tight">An open framework for public life.</h2><p className="text-lg leading-relaxed text-muted-foreground">The Exchange proposes a permeable, adaptable structure that brings together work, culture and public space. A modular envelope responds to orientation, programme and the changing conditions of the city.</p><p className="leading-relaxed">The proposal was developed through iterative geometric studies and a series of physical and computational models. The result is a coherent system that accommodates variation without losing its identity.</p></div><Card><CardHeader><CardTitle>Project facts</CardTitle><CardDescription>Concept design</CardDescription></CardHeader><CardContent className="grid gap-4 text-sm">{[["Location","London, UK"],["Area","18,400 m²"],["Year","2026"],["Team","Formwork Studio"],["Status","Design development"]].map(([k,v])=><div key={k} className="flex justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"><span className="text-muted-foreground">{k}</span><span className="font-medium text-right">{v}</span></div>)}</CardContent></Card></div>
    <Separator/><section className="py-10"><h2 className="mb-6 text-2xl font-semibold tracking-tight">Design studies</h2><div className="grid gap-4 sm:grid-cols-3">{titles.map((t,i)=><Card key={t} className="overflow-hidden p-0"><button onClick={()=>{setImage(i);window.scrollTo({top:0,behavior:"smooth"})}} className="block w-full text-left"><AspectRatio ratio={4/3}><Art kind={i}/></AspectRatio><div className="flex items-center justify-between p-4"><span className="font-medium">{t}</span><ArrowUpRight className="size-4"/></div></button></Card>)}</div></section>
    <footer className="flex items-center justify-between border-t py-6"><Button variant="ghost" onClick={()=>go("landing")}>All projects</Button><Button onClick={()=>go("cad")}>Open model <ArrowRight/></Button></footer>
  </main><Contact open={contact} setOpen={setContact}/><Dialog open={details} onOpenChange={setDetails}><DialogContent><DialogHeader><DialogTitle>The Exchange</DialogTitle><DialogDescription>Fictional project for this interface showcase.</DialogDescription></DialogHeader><p className="text-sm leading-relaxed">The model includes a parametric facade with adjustable bay count, height and curvature. Explore it in the CAD example.</p><DialogFooter><Button onClick={()=>{setDetails(false);go("cad")}}>Open model</Button></DialogFooter></DialogContent></Dialog></div>
}
const posts=[
  {title:"The case for a more adaptable design process",category:"Design",date:"16 Dec 2026",time:"6 min read",art:1,summary:"How flexible systems make room for unexpected outcomes.",body:"The most useful design systems are not those that anticipate every decision. They provide a framework within which new decisions can be made. In architecture, this means working with relationships rather than isolated objects. A single change can then be evaluated at different scales without rebuilding the model."},
  {title:"Beyond the static drawing",category:"Technology",date:"12 Dec 2026",time:"4 min read",art:2,summary:"What happens when drawings become living representations?",body:"A drawing is often treated as a snapshot of an evolving design. Connecting it to the information that generates it changes this relationship. A drawing can become a useful interface to a model instead of an independent deliverable, with clear decisions about when to freeze, annotate or publish it."},
  {title:"On material, repetition and variation",category:"Design",date:"8 Dec 2026",time:"5 min read",art:0,summary:"Notes from a series of modular envelope studies.",body:"Repetition does not necessarily imply uniformity. A repeated set of relationships can accommodate local differences in orientation, curvature and environmental conditions. The design task is to find where variation matters and where consistency creates value."},
  {title:"A small guide to local-first tools",category:"Technology",date:"1 Dec 2026",time:"8 min read",art:1,summary:"Why accessible files and predictable workflows matter.",body:"Local-first tools prioritise responsiveness, ownership and independence. A project can remain understandable even when a particular application or service is unavailable. Standard formats, explicit dependencies and transparent file structures are important foundations."}
]
function Blog({go}:{go:(p:Page)=>void}) {
  const [contact,setContact]=useState(false),[filter,setFilter]=useState("All"),[q,setQ]=useState(""),[article,setArticle]=useState<number|null>(null),[subscribed,setSubscribed]=useState(false)
  const visible=posts.filter(p=>(filter==="All"||p.category===filter)&&(p.title+" "+p.summary).toLowerCase().includes(q.toLowerCase()))
  const post=article===null?null:posts[article]
  return <div><SiteNav go={go} onContact={()=>setContact(true)}/><main className="mx-auto max-w-6xl px-5 py-12 md:px-10">
    {post ? <article className="mx-auto max-w-3xl"><Button variant="ghost" className="mb-6" onClick={()=>setArticle(null)}>← Back to journal</Button><Badge variant="secondary">{post.category}</Badge><h1 className="my-4 text-4xl font-semibold tracking-tight md:text-6xl">{post.title}</h1><p className="text-xl text-muted-foreground">{post.summary}</p><div className="my-6 flex items-center gap-3"><Avatar><AvatarFallback>AM</AvatarFallback></Avatar><div className="text-sm"><div className="font-medium">Alex Morgan</div><div className="text-muted-foreground">{post.date} · {post.time}</div></div></div><div className="mb-8 aspect-video overflow-hidden rounded-xl border"><Art kind={post.art}/></div><p className="text-lg leading-8">{post.body}</p><h2 className="mb-3 mt-8 text-2xl font-semibold">Working with systems</h2><p className="text-lg leading-8">A well-defined system is not a finished outcome. It is a collection of choices that can be tested against new information. The aim is to keep those choices visible, making iteration a natural part of the design process.</p><Separator className="my-8"/><Button variant="outline" onClick={()=>setArticle(null)}>Read more articles <ArrowRight/></Button></article>:
      <><header className="mb-10 max-w-2xl"><Badge variant="outline">Formwork Journal</Badge><h1 className="my-4 text-5xl font-semibold tracking-tighter sm:text-6xl">Ideas in progress.</h1><p className="text-lg text-muted-foreground">Notes on architecture, technology and the way we make things.</p></header>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2">{["All","Design","Technology"].map(t=><Button key={t} variant={filter===t?"default":"outline"} onClick={()=>setFilter(t)}>{t}</Button>)}</div><div className="relative w-full sm:w-64"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" placeholder="Search articles..." value={q} onChange={e=>setQ(e.target.value)}/></div></div>
      <div className="grid gap-5 sm:grid-cols-2">{visible.map(p=><Card key={p.title} className="overflow-hidden p-0"><button className="text-left" onClick={()=>{setArticle(posts.indexOf(p));window.scrollTo({top:0,behavior:"smooth"})}}><AspectRatio ratio={2}><Art kind={p.art}/></AspectRatio><div className="space-y-3 p-5"><div className="flex items-center justify-between text-xs text-muted-foreground"><Badge variant="secondary">{p.category}</Badge><span>{p.time}</span></div><h2 className="text-xl font-semibold tracking-tight">{p.title}</h2><p className="text-sm text-muted-foreground">{p.summary}</p><div className="flex items-center justify-between text-xs text-muted-foreground"><span>{p.date}</span><ArrowUpRight className="size-4"/></div></div></button></Card>)}</div>
      {!visible.length&&<Card><CardContent className="py-8 text-center text-muted-foreground">No articles match your search.</CardContent></Card>}
      <Card className="mt-10"><CardHeader><CardTitle>Stay in the loop</CardTitle><CardDescription>A short email when there's something worth sharing.</CardDescription></CardHeader><CardContent><form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setSubscribed(true)}}>{subscribed?<p className="flex items-center gap-2 text-sm"><Check className="size-4"/> Subscribed for this demo session.</p>:<><Input className="min-w-40 flex-1" type="email" required placeholder="you@example.com" aria-label="Email address"/><Button type="submit">Subscribe</Button></>}</form></CardContent></Card></>}
  </main><Contact open={contact} setOpen={setContact}/></div>
}
function Facade({bays,height,curve,angle,zoom,grid,selection,setSelection,hidden}:{bays:number;height:number;curve:number;angle:number;zoom:number;grid:boolean;selection:number;setSelection:(n:number)=>void;hidden:boolean}) {
  const theta=angle*Math.PI/180
  const project=(x:number,y:number,z:number)=>[x*Math.cos(theta)-y*Math.sin(theta),z+(x*Math.sin(theta)+y*Math.cos(theta))*.40]
  const point=(i:number,z:number)=>{const t=i/bays;return project((t-.5)*420,Math.sin(t*Math.PI)*curve*1.6,z)}
  const pair=(p:number[])=>p.map(n=>n.toFixed(2)).join(",")
  return <svg className="h-full w-full touch-manipulation" viewBox="0 0 760 500" role="img" aria-label="Interactive parametric facade schematic">
    <defs><pattern id="cad-grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="currentColor" strokeOpacity=".12"/></pattern></defs>
    {grid&&<rect width="100%" height="100%" fill="url(#cad-grid)"/>}
    <g transform={"translate(380 290) scale("+zoom+")"}>
      <path d="M-280 90 L0 205 280 90 0 -20Z" fill="currentColor" fillOpacity=".035" stroke="currentColor" strokeOpacity=".25"/>
      {!hidden&&Array.from({length:bays},(_,i)=>{const p0=point(i,0),p1=point(i+1,0),p2=point(i+1,-height),p3=point(i,-height);return <g key={i} onClick={()=>setSelection(i)} className="cursor-pointer"><polygon points={[p0,p1,p2,p3].map(pair).join(" ")} stroke="currentColor" strokeWidth={selection===i?2.3:1} fill="currentColor" fillOpacity={selection===i?.30:.07+i%2*.03}/>{[.25,.5,.75].map(t=>{const a=point(i,-height*t),b=point(i+1,-height*t);return <line key={t} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="currentColor" strokeOpacity=".45"/>})}</g>})}
      <g transform="translate(-300 150)" stroke="currentColor" strokeWidth="1.5" opacity=".65"><path d="M0 0h35M0 0v-35M0 0l-17 13"/><g stroke="none" fill="currentColor" fontSize="10"><text x="38" y="3">X</text><text x="-4" y="-39">Z</text><text x="-26" y="22">Y</text></g></g>
    </g>
  </svg>
}
function CAD(){
  const [desktop,setDesktop]=useState(()=>matchMedia("(min-width: 1024px)").matches)
  useEffect(()=>{const m=matchMedia("(min-width: 1024px)");const update=()=>setDesktop(m.matches);m.addEventListener("change",update);return()=>m.removeEventListener("change",update)},[])
  const [bays,setBays]=useState(12),[height,setHeight]=useState(130),[curve,setCurve]=useState(55),[angle,setAngle]=useState(-25),[zoom,setZoom]=useState(1),[grid,setGrid]=useState(true),[selected,setSelected]=useState(0),[hidden,setHidden]=useState(false),[name,setName]=useState("Facade system"),[query,setQuery]=useState(""),[showPanel,setShowPanel]=useState(true),[showInspector,setShowInspector]=useState(true),[tool,setTool]=useState("select"),[info,setInfo]=useState(false)
  const reset=()=>{setBays(12);setHeight(130);setCurve(55);setAngle(-25);setZoom(1);setSelected(0)}
  const exportModel=()=>{const blob=new Blob([JSON.stringify({name,bays,height,curve,angle},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="facade-parameters.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  const sliders=[{name:"Bays",value:bays,min:4,max:24,set:(v:number)=>{setBays(v);setSelected(s=>Math.min(s,v-1))}},{name:"Height",value:height,min:70,max:200,set:setHeight},{name:"Curvature",value:curve,min:0,max:100,set:setCurve},{name:"View angle",value:angle,min:-80,max:80,set:setAngle}]
  const objects=Array.from({length:bays},(_,i)=>({id:i,label:"Panel "+String(i+1).padStart(2,"0")}))
  return <div className="flex min-h-[75vh] flex-col"><header className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"><div className="flex items-center gap-2"><Box className="size-5"/><div><div className="text-sm font-medium">The Exchange / Model</div><div className="text-xs text-muted-foreground">Parametric facade · Demo</div></div></div><div className="flex gap-1"><Button variant="outline" size="sm" onClick={()=>setShowPanel(v=>!v)}><PanelLeft/> Objects</Button><Button variant="outline" size="sm" onClick={()=>setShowInspector(v=>!v)}><SlidersHorizontal/> Inspector</Button><Button size="sm" onClick={exportModel}><ArrowDownToLine/> Export</Button></div></header>
    <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2">{[{id:"select",icon:MousePointer2},{id:"orbit",icon:Move}].map(t=><Button key={t.id} variant={tool===t.id?"secondary":"ghost"} size="icon" title={t.id} aria-label={t.id} onClick={()=>setTool(t.id)}><t.icon/></Button>)}<Separator orientation="vertical" className="mx-1 h-6"/><Button variant="ghost" size="icon" title="Zoom in" onClick={()=>setZoom(z=>Math.min(2,z+.15))}><ZoomIn/></Button><Button variant="ghost" size="icon" title="Zoom out" onClick={()=>setZoom(z=>Math.max(.5,z-.15))}><ZoomOut/></Button><Button variant="ghost" size="icon" title="Reset" onClick={reset}><RotateCcw/></Button><Separator orientation="vertical" className="mx-1 h-6"/><Button variant={grid?"secondary":"ghost"} size="icon" title="Toggle grid" onClick={()=>setGrid(v=>!v)}><Grid2X2/></Button><Button variant="ghost" size="icon" title="Help" onClick={()=>setInfo(true)}><CircleHelp/></Button><span className="ml-auto text-xs text-muted-foreground">Perspective · {Math.round(zoom*100)}%</span></div>
    <div className="grid flex-1 min-h-[500px]">
      {desktop ? <ResizablePanelGroup key={String(showPanel)+String(showInspector)} orientation="horizontal" className="min-h-[560px]">
        {showPanel&&<><ResizablePanel defaultSize="18%" minSize="12%"><aside className="flex w-full flex-col border-b bg-card p-3 lg:h-full lg:w-full lg:border-r lg:border-b-0"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Objects</h2><Badge variant="secondary">{bays}</Badge></div><Input placeholder="Filter objects..." value={query} onChange={e=>setQuery(e.target.value)}/><div className="mt-4 flex items-center gap-2"><Checkbox checked={!hidden} onCheckedChange={v=>setHidden(v!==true)} aria-label="Show facade"/><Layers className="size-4"/><span className="truncate text-sm font-medium">{name}</span></div><div className="mt-2 max-h-40 space-y-1 overflow-auto lg:max-h-[420px]">{objects.filter(o=>o.label.toLowerCase().includes(query.toLowerCase())).map(o=><Button key={o.id} variant={selected===o.id?"secondary":"ghost"} className="w-full justify-start" size="sm" onClick={()=>setSelected(o.id)}><Square/>{o.label}</Button>)}</div></aside></ResizablePanel><ResizableHandle withHandle/></>}
        <ResizablePanel defaultSize={showPanel&&showInspector?"60%":showPanel||showInspector?"78%":"100%"} minSize="30%"><div className="relative min-h-[390px] h-full flex-1 overflow-hidden bg-muted/40" onPointerDown={e=>{if(tool==="orbit"){e.currentTarget.setPointerCapture(e.pointerId)}}} onPointerMove={e=>{if(tool==="orbit"&&e.buttons===1)setAngle(a=>Math.max(-80,Math.min(80,a+e.movementX*.5)))}}><div className="absolute left-3 top-3 z-10 flex gap-2"><Badge variant="outline" className="bg-background">Perspective</Badge><Badge variant="secondary">{tool==="orbit"?"Drag to orbit":"Click to select"}</Badge></div><Facade bays={bays} height={height} curve={curve} angle={angle} zoom={zoom} grid={grid} selection={selected} setSelection={n=>{if(tool==="select")setSelected(n)}} hidden={hidden}/></div></ResizablePanel>
        {showInspector&&<><ResizableHandle withHandle/><ResizablePanel defaultSize="22%" minSize="16%"><aside className="w-full border-t bg-card p-4 lg:h-full lg:w-full lg:overflow-auto lg:border-l lg:border-t-0"><h2 className="mb-4 text-sm font-semibold">Inspector</h2><Tabs defaultValue="parameters"><TabsList className="w-full"><TabsTrigger value="parameters">Parameters</TabsTrigger><TabsTrigger value="properties">Properties</TabsTrigger></TabsList><TabsContent value="parameters" className="mt-5 space-y-5"><div className="grid gap-2"><Label htmlFor="model-name">Name</Label><Input id="model-name" value={name} onChange={e=>setName(e.target.value)}/></div>{sliders.map(s=><div key={s.name} className="grid gap-3"><div className="flex items-center justify-between text-sm"><Label>{s.name}</Label><span className="font-mono text-xs text-muted-foreground">{Math.round(s.value)}</span></div><Slider aria-label={s.name} min={s.min} max={s.max} step={1} value={[s.value]} onValueChange={v=>s.set(typeof v==="number"?v:v[0])}/></div>)}<Separator/><div className="flex items-center justify-between"><Label htmlFor="cad-grid-switch">Show grid</Label><Switch id="cad-grid-switch" checked={grid} onCheckedChange={setGrid}/></div><Button variant="outline" className="w-full" onClick={reset}><RotateCcw/> Reset parameters</Button></TabsContent><TabsContent value="properties" className="mt-5"><Card><CardHeader><CardTitle>Panel {String(selected+1).padStart(2,"0")}</CardTitle><CardDescription>Generated element</CardDescription></CardHeader><CardContent className="space-y-3 text-sm">{[["Index",selected+1],["Type","Facade panel"],["Height",height+" units"],["Width",(420/bays).toFixed(1)+" units"],["Material","Glazing"]].map(([k,v])=><div key={k} className="flex justify-between gap-2"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>)}</CardContent></Card></TabsContent></Tabs></aside></ResizablePanel></>}
      </ResizablePanelGroup> : <>{showPanel&&<aside className="flex w-full flex-col border-b bg-card p-3 lg:h-full lg:w-full lg:border-r lg:border-b-0"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Objects</h2><Badge variant="secondary">{bays}</Badge></div><Input placeholder="Filter objects..." value={query} onChange={e=>setQuery(e.target.value)}/><div className="mt-4 flex items-center gap-2"><Checkbox checked={!hidden} onCheckedChange={v=>setHidden(v!==true)} aria-label="Show facade"/><Layers className="size-4"/><span className="truncate text-sm font-medium">{name}</span></div><div className="mt-2 max-h-40 space-y-1 overflow-auto lg:max-h-[420px]">{objects.filter(o=>o.label.toLowerCase().includes(query.toLowerCase())).map(o=><Button key={o.id} variant={selected===o.id?"secondary":"ghost"} className="w-full justify-start" size="sm" onClick={()=>setSelected(o.id)}><Square/>{o.label}</Button>)}</div></aside>}<div className="relative min-h-[390px] h-full flex-1 overflow-hidden bg-muted/40" onPointerDown={e=>{if(tool==="orbit"){e.currentTarget.setPointerCapture(e.pointerId)}}} onPointerMove={e=>{if(tool==="orbit"&&e.buttons===1)setAngle(a=>Math.max(-80,Math.min(80,a+e.movementX*.5)))}}><div className="absolute left-3 top-3 z-10 flex gap-2"><Badge variant="outline" className="bg-background">Perspective</Badge><Badge variant="secondary">{tool==="orbit"?"Drag to orbit":"Click to select"}</Badge></div><Facade bays={bays} height={height} curve={curve} angle={angle} zoom={zoom} grid={grid} selection={selected} setSelection={n=>{if(tool==="select")setSelected(n)}} hidden={hidden}/></div>{showInspector&&<aside className="w-full border-t bg-card p-4 lg:h-full lg:w-full lg:overflow-auto lg:border-l lg:border-t-0"><h2 className="mb-4 text-sm font-semibold">Inspector</h2><Tabs defaultValue="parameters"><TabsList className="w-full"><TabsTrigger value="parameters">Parameters</TabsTrigger><TabsTrigger value="properties">Properties</TabsTrigger></TabsList><TabsContent value="parameters" className="mt-5 space-y-5"><div className="grid gap-2"><Label htmlFor="model-name">Name</Label><Input id="model-name" value={name} onChange={e=>setName(e.target.value)}/></div>{sliders.map(s=><div key={s.name} className="grid gap-3"><div className="flex items-center justify-between text-sm"><Label>{s.name}</Label><span className="font-mono text-xs text-muted-foreground">{Math.round(s.value)}</span></div><Slider aria-label={s.name} min={s.min} max={s.max} step={1} value={[s.value]} onValueChange={v=>s.set(typeof v==="number"?v:v[0])}/></div>)}<Separator/><div className="flex items-center justify-between"><Label htmlFor="cad-grid-switch">Show grid</Label><Switch id="cad-grid-switch" checked={grid} onCheckedChange={setGrid}/></div><Button variant="outline" className="w-full" onClick={reset}><RotateCcw/> Reset parameters</Button></TabsContent><TabsContent value="properties" className="mt-5"><Card><CardHeader><CardTitle>Panel {String(selected+1).padStart(2,"0")}</CardTitle><CardDescription>Generated element</CardDescription></CardHeader><CardContent className="space-y-3 text-sm">{[["Index",selected+1],["Type","Facade panel"],["Height",height+" units"],["Width",(420/bays).toFixed(1)+" units"],["Material","Glazing"]].map(([k,v])=><div key={k} className="flex justify-between gap-2"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>)}</CardContent></Card></TabsContent></Tabs></aside>}</>}
    </div><footer className="flex flex-wrap justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground"><span>{bays} panels · 1 selected · Schematic geometry</span><span>Units: demo units · Local session</span></footer><Dialog open={info} onOpenChange={setInfo}><DialogContent><DialogHeader><DialogTitle>Viewport controls</DialogTitle><DialogDescription>Select a panel, drag in orbit mode, or use the inspector sliders to rebuild the schematic. Export downloads the current parameter JSON.</DialogDescription></DialogHeader><DialogFooter><Button onClick={()=>setInfo(false)}>Done</Button></DialogFooter></DialogContent></Dialog>
  </div>
}
function App(){
  const parse=():Page=>pages.some(p=>p.id===location.hash.slice(1))?location.hash.slice(1) as Page:"landing"
  const [page,setPage]=useState<Page>(parse)
  const go=(p:Page)=>{setPage(p);history.replaceState(null,"","#"+p);window.scrollTo({top:0})}
  useEffect(()=>{const update=()=>{const hash=location.hash.slice(1);if(pages.some(p=>p.id===hash))setPage(hash as Page)};window.addEventListener("hashchange",update);return()=>window.removeEventListener("hashchange",update)},[])
  return <><ThemeBridge/><Tabs orientation="horizontal" className="flex w-full min-w-0 flex-col gap-0" value={page} onValueChange={v=>go(v as Page)}><header className="sticky top-0 z-50 border-b bg-background"><div className="flex h-12 items-center gap-2 overflow-x-auto px-3 sm:px-5"><span className="mr-2 hidden shrink-0 text-sm font-semibold tracking-tight md:inline">shadcn Showcase</span><TabsList className="shrink-0">{pages.map(p=><TabsTrigger key={p.id} value={p.id} className="shrink-0"><p.icon className="size-4"/><span>{p.label}</span></TabsTrigger>)}</TabsList><span className="ml-auto hidden shrink-0 text-xs text-muted-foreground xl:inline">React · Tailwind · Base UI / Nova · Neutral</span></div></header>
    <TabsContent className="w-full min-w-0" value="landing"><Landing go={go}/></TabsContent><TabsContent className="w-full min-w-0" value="project"><Project go={go}/></TabsContent><TabsContent className="w-full min-w-0" value="blog"><Blog go={go}/></TabsContent><TabsContent className="w-full min-w-0" value="cad"><CAD/></TabsContent><TabsContent className="w-full min-w-0" value="dashboard"><div className="official-dashboard" onClickCapture={e=>{if((e.target as HTMLElement).closest?.('a[href="#"]'))e.preventDefault()}}><OfficialDashboard/></div></TabsContent>
  </Tabs></>
}
createRoot(document.getElementById("root")!).render(<TooltipProvider><App/><Toaster/></TooltipProvider>)
