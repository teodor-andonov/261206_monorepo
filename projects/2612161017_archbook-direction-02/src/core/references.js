const encode = encodeURIComponent;
const segment = /^(?:[A-Za-z0-9_.!~*'()-]|%[0-9a-f]{2})+$/i;
const decode = (value) => segment.test(value) ? decodeURIComponent(value) : undefined;
const localKinds = ['scene', 'view', 'element'];

export const isReference = (value) => value != null && typeof value === 'object' && Object.hasOwn(value, '$ref');
export const objectRef = (modelId, id) => ({ $ref: encode(modelId) + '/' + encode(id) });
export const namedRef = (kind, id) => ({ $ref: kind + ':' + encode(id) });
export const fileRef = (path, scope = './') => ({ $ref: 'file:' + scope + path.split('/').map(encode).join('/') });

export function parseReference(value) {
  if (!isReference(value) || Object.keys(value).length !== 1 || typeof value.$ref !== 'string') return;
  const text = value.$ref;
  try {
    const colon = text.indexOf(':');
    const kind = text.slice(0, colon);
    const body = text.slice(colon + 1);
    if (kind === 'file') {
      const scope = body.startsWith('./') ? './' : body.startsWith('/') ? '/' : '';
      if (!scope) return;
      const parts = body.slice(scope.length).split('/').map(decode);
      if (parts.every(part => part && part !== '.' && part !== '..' && !/[\/\\:\u0000-\u001f]/u.test(part))) {
        return { kind, scope, path: parts.join('/') };
      }
    } else if (colon >= 0) {
      const id = decode(body);
      if (id && (kind === 'model' || kind === 'canvas' || localKinds.includes(kind))) return { kind, id };
    } else {
      const parts = text.split('/').map(decode);
      if (parts.length === 2 && parts.every(Boolean)) return { kind: 'object', modelId: parts[0], id: parts[1] };
    }
  } catch {
    // Invalid percent-encoded UTF-8.
  }
}

export function referenceId(value, kind) {
  const ref = parseReference(value);
  return ref?.kind === kind ? ref.id : undefined;
}

export function visitReferences(value, visit, path = []) {
  if (!value || typeof value !== 'object') return;
  if (isReference(value)) {
    visit(value, path);
    return;
  }
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return;
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object') visitReferences(child, visit, [...path, key]);
  }
}

export function validateReferences(value) {
  visitReferences(value, (ref, path) => {
    if (!parseReference(ref)) throw new Error('Invalid reference at ' + JSON.stringify(path) + '.');
  });
}
