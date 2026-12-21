export const bind = (key: string, label: string, intent: 'read' | 'write' = 'read', objectType: 'Model' | 'Canvas' = 'Model') =>
  ({ type: 'object', key, label, intent, objectType, required: true } as const);
export const number = (key: string, label: string, value: number, min = 0, max?: number, step = 1) =>
  ({ key, label, type: 'number', default: value, min, max, step } as const);
export const numbers = (...names: string[]) => Object.fromEntries(names.map(name => [name, 'number'] as const));

export const metrics = {
  ...numbers('areaM2', 'widthMm', 'heightMm', 'azimuthDeg', 'tiltDeg', 'planarityMm'),
  planeOrigin: 'data', planeX: 'data', planeY: 'data',
} as const;
