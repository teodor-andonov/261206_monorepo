import { useRef, type RefObject } from 'react'
import { Combobox, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '@/components/ui/combobox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export type Command = { label: string; run: () => void }

export function Commands({ open, setOpen, commands, trigger }: {
  open: boolean
  setOpen: (open: boolean) => void
  commands: readonly Command[]
  trigger?: RefObject<HTMLButtonElement | null>
}) {
  const search = useRef<HTMLInputElement>(null)

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent initialFocus={search} finalFocus={trigger}>
      <DialogHeader>
        <DialogTitle>Commands</DialogTitle>
        <DialogDescription>Find a project action or Object.</DialogDescription>
      </DialogHeader>
      <Combobox<Command> items={commands} inline open={open} autoHighlight itemToStringLabel={command => command.label}
        onValueChange={command => {
          if (!command) return
          setOpen(false)
          command.run()
        }}>
        <ComboboxInput ref={search} aria-label="Search commands" placeholder="Search commands" showTrigger={false} />
        <ComboboxEmpty className="block text-left">No matching commands.</ComboboxEmpty>
        <ComboboxList className="max-h-64">
          {(command: Command) => <ComboboxItem key={command.label} value={command}>{command.label}</ComboboxItem>}
        </ComboboxList>
      </Combobox>
    </DialogContent>
  </Dialog>
}
