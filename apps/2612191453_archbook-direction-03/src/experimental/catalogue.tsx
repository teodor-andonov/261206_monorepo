import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Commands } from './commands.tsx'
import './theme.css'

function Catalogue() {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  return <main className="mx-auto grid max-w-2xl gap-4 p-6">
  <h1 className="text-2xl font-semibold">Archbook UI catalogue</h1>
  <Card>
    <CardHeader><CardTitle>Project actions and status</CardTitle></CardHeader>
    <CardContent className="flex flex-wrap items-center gap-2">
      <Button>Open project</Button><Button variant="outline">New project</Button>
      <Button variant="outline" disabled>Save changes</Button><Badge variant="secondary">Evaluated</Badge>
    </CardContent>
  </Card>
  <Card>
    <CardHeader><CardTitle>Navigation and commands</CardTitle></CardHeader>
    <CardContent className="grid gap-3">
      <Tabs defaultValue="objects">
        <TabsList><TabsTrigger value="objects">Objects</TabsTrigger><TabsTrigger value="files">Source files</TabsTrigger></TabsList>
        <TabsContent value="objects">Browse registered Objects.</TabsContent>
        <TabsContent value="files">Browse the source tree.</TabsContent>
      </Tabs>
      <Button ref={trigger} variant="outline" className="w-fit" onClick={() => setOpen(true)}>Commands</Button>
      <Commands open={open} setOpen={setOpen} trigger={trigger} commands={[
        { label: 'Inspect facade panels', run: () => setStatus('Facade panels selected.') },
        { label: 'Inspect panel schedule', run: () => setStatus('Panel schedule selected.') },
      ]} />
      {status && <Alert role="status"><AlertDescription>{status}</AlertDescription></Alert>}
    </CardContent>
  </Card>
  <Card>
    <CardHeader><CardTitle>Inspector fields</CardTitle></CardHeader>
    <CardContent>
      <FieldSet>
        <FieldLegend>Compute</FieldLegend>
        <FieldGroup>
          <FieldLabel><Checkbox aria-label="Enabled" defaultChecked />Enabled</FieldLabel>
          <FieldLabel className="grid w-full gap-1">Model
            <NativeSelect className="w-full" defaultValue="facade">
              <NativeSelectOption value="facade">Facade panels</NativeSelectOption>
              <NativeSelectOption value="framing">Framing</NativeSelectOption>
            </NativeSelect>
          </FieldLabel>
          <FieldLabel className="grid w-full gap-1">Bays<Input type="number" defaultValue="6" /></FieldLabel>
        </FieldGroup>
      </FieldSet>
    </CardContent>
  </Card>
  <Card>
    <CardHeader><CardTitle>Records and confirmation</CardTitle></CardHeader>
    <CardContent className="grid gap-3">
      <Collapsible defaultOpen>
        <CollapsibleTrigger render={<Button variant="ghost" />}>Elements</CollapsibleTrigger>
        <CollapsibleContent>
          <Table><TableHeader><TableRow><TableHead>Element</TableHead><TableHead>Class</TableHead></TableRow></TableHeader>
            <TableBody><TableRow><TableCell>panel-1-1</TableCell><TableCell>Glazed</TableCell></TableRow></TableBody>
          </Table>
        </CollapsibleContent>
      </Collapsible>
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="outline" className="w-fit" />}>Reload source</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Reload source</AlertDialogTitle>
            <AlertDialogDescription>The unsaved draft will be discarded.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Close</AlertDialogCancel></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </CardContent>
  </Card>
  </main>
}

const root = document.getElementById('root')
if (root) createRoot(root).render(<Catalogue />)
