import { Box, ChevronRight, Eye, FileCode, Square, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { ObjectGroup, ObjectSummary, ProjectClient, ProjectSummary } from '../engine/client.ts'

const icons = { Model: Box, Compute: Zap, View: Eye, Canvas: Square }
const types = ['Model', 'Compute', 'View', 'Canvas'] as const

function BranchTrigger({ label }: { label: string }) {
  return <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="group w-full justify-start" />}>
    <ChevronRight className="group-aria-expanded:rotate-90" /><span className="truncate">{label}</span>
  </CollapsibleTrigger>
}

export function Explorer({ project, client, selected, select, sourcePath, openSource }: {
  project: ProjectSummary
  client: ProjectClient
  selected?: string
  select: (id: string) => void
  sourcePath?: string
  openSource: (path: string) => void
}) {
  function objectRow(item: ObjectSummary) {
    const Icon = icons[item.type]
    return <Button key={item.id} variant={selected === item.id ? 'secondary' : 'ghost'} size="sm"
      className="w-full justify-start text-left" aria-pressed={selected === item.id} onClick={() => select(item.id)}>
      <Icon /><span className="truncate">{item.name}</span>
    </Button>
  }

  function groups(nodes: readonly ObjectGroup[], objects: readonly ObjectSummary[]) {
    return nodes.map(group => <Collapsible key={group.id} defaultOpen className="pl-3">
      <BranchTrigger label={group.name} />
      <CollapsibleContent className="grid gap-0.5 border-l pl-2">
        {objects.filter(item => item.groupId === group.id).map(objectRow)}
        {groups(group.children ?? [], objects)}
      </CollapsibleContent>
    </Collapsible>)
  }

  function files(parent: string) {
    return client.sources().filter(({ path }) => path.slice(0, path.lastIndexOf('/')) === parent)
      .map(({ path, kind }) => {
        const name = path.slice(parent.length + 1)
        return kind === 'directory' ? <Collapsible key={path} className="pl-2">
          <BranchTrigger label={name} />
          <CollapsibleContent className="border-l pl-2">{files(path)}</CollapsibleContent>
        </Collapsible> : <Button key={path} variant={path === sourcePath ? 'secondary' : 'ghost'} size="sm"
          className="w-full justify-start" aria-pressed={path === sourcePath} onClick={() => openSource(path)}>
          <FileCode /><span className="truncate">{name}</span>
        </Button>
      })
  }

  return <nav aria-label="Project" className="rounded-xl border bg-card p-3">
    <Tabs defaultValue="objects">
      <TabsList aria-label="Project navigation">
        <TabsTrigger value="objects">Objects</TabsTrigger>
        <TabsTrigger value="files">Source files</TabsTrigger>
      </TabsList>
      <TabsContent value="objects" className="space-y-2">
        {!project.objects.length && <p className="px-2 py-3 text-muted-foreground">This project is empty.</p>}
        {types.map(type => {
          const objects = project.objects.filter(item => item.type === type)
          const branches = project.groups?.[type] ?? []
          return (!!objects.length || !!branches.length) && <Collapsible key={type} defaultOpen>
            <BranchTrigger label={type + 's'} />
            <CollapsibleContent className="grid gap-0.5">
              {objects.filter(item => !item.groupId).map(objectRow)}
              {groups(branches, objects)}
            </CollapsibleContent>
          </Collapsible>
        })}
      </TabsContent>
      <TabsContent value="files">{files('src')}</TabsContent>
    </Tabs>
  </nav>
}
