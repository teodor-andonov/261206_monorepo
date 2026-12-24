import {useState} from 'react';
import {Button} from './shadcn/button';
import {Checkbox} from './shadcn/checkbox';
import {Label} from './shadcn/label';
import {Input} from './shadcn/input';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from './shadcn/dialog';
import {renderRegion} from './mount';
import type {PublicationRequest} from '../../portable-project/publish-data.ts';
type Options={selected:PublicationRequest['occurrences'];tables:string[];selectedTables:string[];views:string[];pages:string[];selectedViews:string[];selectedPages:string[]};
function PublishForm({options,finish}:{options:Options;finish:(value?:PublicationRequest)=>void}){
 const [name,setName]=useState('publication'),[tables,setTables]=useState(options.selectedTables),[views,setViews]=useState(options.selectedViews),[pages,setPages]=useState(options.selectedPages),[dpi,setDpi]=useState(150),[formats,setFormats]=useState<NonNullable<PublicationRequest['formats']>>(['json','csv']);
 const toggle=(values:string[],v:string,checked:boolean)=>checked?[...values,v]:values.filter(x=>x!==v);
 return <Dialog open onOpenChange={open=>{if(!open)finish()}}><DialogContent><DialogHeader><DialogTitle>Publish outputs</DialogTitle><DialogDescription>Choose artifacts, then choose a destination folder. Files are saved in its exports subfolder; existing files are never overwritten.</DialogDescription></DialogHeader>
  <div className="grid gap-3 max-h-[55vh] overflow-auto"><Label htmlFor="publish-name">Output name</Label><Input id="publish-name" value={name} onChange={e=>setName(e.target.value)}/>
   <div className="grid gap-1 text-xs"><strong>{options.selected.length} selected model occurrence(s)</strong>{options.selected.map(a=><code key={JSON.stringify(a)}>{a.binding}{a.path.map(p=>'['+p+']').join('')}</code>)}</div>
   <strong className="text-sm">Schedules</strong>{options.tables.map(n=><div key={n} className="flex gap-2 items-center"><Checkbox id={'publish-table-'+n} checked={tables.includes(n)} onCheckedChange={c=>setTables(v=>toggle(v,n,!!c))}/><Label htmlFor={'publish-table-'+n}>{n}</Label></div>)}
   <strong className="text-sm">Views</strong>{options.views.map(n=><div key={n} className="flex gap-2 items-center"><Checkbox id={'publish-view-'+n} checked={views.includes(n)} onCheckedChange={c=>setViews(v=>toggle(v,n,!!c))}/><Label htmlFor={'publish-view-'+n}>{n}</Label></div>)}
<strong className="text-sm">Pages</strong>{options.pages.map(n=><div key={n} className="flex gap-2 items-center"><Checkbox id={'publish-page-'+n} checked={pages.includes(n)} onCheckedChange={c=>setPages(v=>toggle(v,n,!!c))}/><Label htmlFor={'publish-page-'+n}>{n}</Label></div>)}
<Label htmlFor="publish-dpi">PNG resolution (dpi)</Label><Input id="publish-dpi" type="number" min={36} max={600} value={dpi} onChange={e=>setDpi(Number(e.target.value))}/>
<strong className="text-sm">Formats</strong>{(['json','csv','svg','png'] as const).map(n=><div key={n} className="flex gap-2 items-center"><Checkbox id={'publish-format-'+n} checked={formats.includes(n)} onCheckedChange={c=>setFormats(v=>toggle(v,n,!!c) as typeof formats)}/><Label htmlFor={'publish-format-'+n}>{n.toUpperCase()}</Label></div>)}
  </div><DialogFooter><Button variant="ghost" onClick={()=>finish()}>Cancel</Button><Button disabled={!/^[-_a-zA-Z0-9]+$/.test(name)||!formats.length||(!options.selected.length&&!tables.length&&!views.length&&!pages.length)} onClick={()=>finish({name,occurrences:options.selected,tables,views,pages,dpi,formats})}>Choose destination</Button></DialogFooter></DialogContent></Dialog>
}
export function showPublishDialog(host:HTMLElement,options:Options){return new Promise<PublicationRequest|undefined>(resolve=>{let done=false;const finish=(v?:PublicationRequest)=>{if(done)return;done=true;renderRegion(host,null);resolve(v)};renderRegion(host,<PublishForm options={options} finish={finish}/>)})}
