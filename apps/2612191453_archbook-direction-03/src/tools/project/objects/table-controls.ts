import { isId, isRecord } from './project.ts';

export type TableColumn = { key: string; label?: string; type: 'text' | 'number' | 'boolean'; required?: boolean };

export function isTableColumn(value: unknown): value is TableColumn {
  return isRecord(value) && isId(value.key) &&
    (value.type === 'text' || value.type === 'number' || value.type === 'boolean') &&
    (value.label === undefined || typeof value.label === 'string') &&
    (value.required === undefined || typeof value.required === 'boolean');
}

export function isTableColumns(value: unknown): value is TableColumn[] {
  return Array.isArray(value) && value.every(isTableColumn) && new Set(value.map(column => column.key)).size === value.length;
}

export function validTableCell(column: TableColumn, value: unknown) {
  if (value === undefined || value === null || value === '') return !column.required;
  if (column.type === 'text') return typeof value === 'string';
  if (column.type === 'boolean') return typeof value === 'boolean';
  return typeof value === 'number' && Number.isFinite(value);
}
