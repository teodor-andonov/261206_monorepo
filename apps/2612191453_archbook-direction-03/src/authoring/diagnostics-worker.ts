import contract from './compute.d.ts?raw';
import { createComputeDiagnostics, type DiagnosticRequest, type DiagnosticResponse } from './diagnostics.ts';

const libraries = import.meta.glob<string>([
  '../../node_modules/typescript/lib/lib.es5.d.ts',
  '../../node_modules/typescript/lib/lib.es201*.d.ts',
  '../../node_modules/typescript/lib/lib.es202[0-3]*.d.ts',
  '../../node_modules/typescript/lib/lib.webworker.d.ts',
  '../../node_modules/typescript/lib/lib.decorators*.d.ts',
], { eager: true, query: '?raw', import: 'default' });
const smlib = import.meta.glob<string>('../../node_modules/@classcad/smlibwasm/dist/*.d.ts',
  { eager: true, query: '?raw', import: 'default' });
const cad = import.meta.glob<string>([
  '../../node_modules/replicad/dist/replicad.d.ts',
  '../../node_modules/replicad-opencascadejs/dist/replicad_single.d.ts',
  '../../node_modules/rhino3dm/rhino3dm.d.ts',
], { eager: true, query: '?raw', import: 'default' });

function collect(directory: string, files: Record<string, string>) {
  return Object.entries(files).map(([name, source]) =>
    [directory + '/' + name.slice(name.lastIndexOf('/') + 1), source] as const);
}

const diagnose = createComputeDiagnostics(new Map([
  ['/types/archbook.d.ts', contract],
  ...collect('/lib', libraries),
  ...collect('/types/smlib', smlib),
  ...collect('/types', cad),
]));

self.addEventListener('message', (event: MessageEvent<DiagnosticRequest>) => {
  const request = event.data;
  let response: DiagnosticResponse;
  try {
    response = { id: request.id, diagnostics: diagnose(request) };
  } catch (error) {
    response = { id: request.id, diagnostics: [], error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
});
