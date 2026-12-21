import ts from 'typescript';

export type SourceFile = { path: string; text: string };
export type TypeDiagnostic = { from: number; to: number; message: string };
export type DiagnosticRequest = { id: number; path: string; files: readonly SourceFile[] };
export type DiagnosticResponse = { id: number; diagnostics: TypeDiagnostic[]; error?: string };

const libraries = '/lib';
export const editorCompilerOptions: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2023,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  allowImportingTsExtensions: true,
  noEmit: true,
  strict: true,
  skipLibCheck: true,
  allowJs: true,
  checkJs: false,
  types: [],
  lib: ['lib.es2023.d.ts', 'lib.webworker.d.ts'],
  paths: {
    archbook: ['/types/archbook.d.ts'],
    '@classcad/smlibwasm': ['/types/smlib/index.d.ts'],
    replicad: ['/types/replicad.d.ts'],
    'replicad-opencascadejs': ['/types/replicad_single.d.ts'],
    rhino3dm: ['/types/rhino3dm.d.ts'],
  },
};

export function createComputeDiagnostics(declarations: ReadonlyMap<string, string>) {
  let revision = 0;
  let project = new Map<string, { text: string; version: string }>();
  const currentText = (path: string) => project.get(path)?.text ?? declarations.get(path);
  const host: ts.LanguageServiceHost = {
    getCompilationSettings: () => editorCompilerOptions,
    getCurrentDirectory: () => '/',
    getDefaultLibFileName: options => libraries + '/' + ts.getDefaultLibFileName(options),
    getScriptFileNames: () => [...project.keys(), '/types/rhino3dm.d.ts'],
    getScriptVersion: path => project.get(path)?.version ?? '0',
    getScriptSnapshot(path) {
      const text = currentText(path);
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
    },
    useCaseSensitiveFileNames: () => true,
    readFile: currentText,
    fileExists: path => currentText(path) !== undefined,
  };
  const service = ts.createLanguageService(host);
  return ({ path, files }: Pick<DiagnosticRequest, 'path' | 'files'>): TypeDiagnostic[] => {
    revision++;
    project = new Map(files.map(({ path, text }) => {
      const name = '/' + path;
      const source = text.replace(/\r\n?/g, '\n');
      const previous = project.get(name);
      return [name, previous?.text === source ? previous : { text: source, version: String(revision) }];
    }));
    const file = '/' + path;
    if (!project.has(file)) return [];
    return [...service.getSyntacticDiagnostics(file), ...service.getSemanticDiagnostics(file)].flatMap(diagnostic => {
      const { start, length, category } = diagnostic;
      if (category !== ts.DiagnosticCategory.Error || start === undefined || length === undefined) return [];
      return [{ from: start, to: start + length,
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n') }];
    });
  };
}
