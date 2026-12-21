// Rhino's generated declarations omit Embind's handle destructor on some classes.
export function deleteRhinoHandle(value: unknown): void {
  if (value !== null && typeof value === 'object' && 'delete' in value && typeof value.delete === 'function') {
    value.delete();
  }
}
