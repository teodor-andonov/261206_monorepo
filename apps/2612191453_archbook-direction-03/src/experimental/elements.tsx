import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Inspection, ObjectRef } from '../engine/client.ts'

const pageSize = 100
const collate = new Intl.Collator(undefined, { numeric: true })
function valueText(value: unknown): string {
  return value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
}

export function Elements({ detail, selection, pick, inspect }: {
  detail: Inspection
  selection: ObjectRef[]
  pick: (ref: ObjectRef, extend: boolean) => void
  inspect: (id: string) => void
}) {
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState<{ property?: string; descending: boolean }>({ descending: false })
  const [page, setPage] = useState(0)
  const columns = Object.entries(detail.schema ?? {})
  const rows = useMemo(() => {
    const query = filter.trim().toLowerCase()
    const filtered = (detail.elements ?? []).filter(row => !query ||
      row.id.toLowerCase().includes(query) || Object.values(row.values).some(value => valueText(value).toLowerCase().includes(query)))
    filtered.sort((a, b) => {
      const left = sort.property === undefined ? a.id : a.values[sort.property]
      const right = sort.property === undefined ? b.id : b.values[sort.property]
      const comparison = typeof left === 'number' && typeof right === 'number' ? left - right
        : collate.compare(valueText(left), valueText(right))
      return sort.descending ? -comparison : comparison
    })
    return filtered
  }, [detail.elements, filter, sort])
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1)
  const current = Math.min(page, lastPage)

  function heading(label: string, property?: string) {
    return <TableHead key={property} aria-sort={sort.property !== property ? 'none' : sort.descending ? 'descending' : 'ascending'}>
      <Button variant="ghost" size="sm" onClick={() => setSort(previous => ({
        property,
        descending: previous.property === property && !previous.descending,
      }))}>{label}</Button>
    </TableHead>
  }
  return <section className="grid gap-2">
    <Input aria-label="Filter Elements" placeholder="Filter Elements" value={filter}
      onChange={event => { setFilter(event.target.value); setPage(0) }} />
    <Table aria-label={detail.object.name + ' Elements'}>
      <TableHeader><TableRow>
        {heading('Element')}
        {columns.map(([key, definition]) => heading(typeof definition === 'string' ? key : definition.label ?? key, key))}
      </TableRow></TableHeader>
      <TableBody>{rows.slice(current * pageSize, (current + 1) * pageSize).map(element => <TableRow key={element.id}
        data-state={selection.some(ref => ref.objectId === detail.object.id && ref.elementId === element.id) ? 'selected' : undefined}>
        <TableCell><Button size="sm" variant="ghost" onClick={event =>
          pick({ objectId: detail.object.id, elementId: element.id }, event.shiftKey || event.ctrlKey || event.metaKey)}>
          {element.id}
        </Button></TableCell>
        {columns.map(([key]) => {
          const value = element.values[key]
          const ref = typeof value === 'object' && value !== null && 'objectId' in value && typeof value.objectId === 'string'
            ? value.objectId : undefined
          return <TableCell key={key} className="max-w-64 whitespace-normal break-words">
            {ref ? <Button variant="link" size="sm" onClick={() => inspect(ref)}>{valueText(value)}</Button> : valueText(value)}
          </TableCell>
        })}
      </TableRow>)}</TableBody>
    </Table>
    {(lastPage > 0 || !!filter) && <div className="flex items-center justify-between gap-2 text-sm">
      <span>{rows.length} matching Elements</span>
      {lastPage > 0 && <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
        <Button size="sm" variant="outline" disabled={current === lastPage} onClick={() => setPage(current + 1)}>Next</Button>
      </div>}
    </div>}
  </section>
}
