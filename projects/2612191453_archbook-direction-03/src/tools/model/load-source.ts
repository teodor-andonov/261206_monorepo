import type { BuildOptions, BuildResult } from 'esbuild-wasm';
import { parentPath, joinPath, type ProjectReader } from '../project/files.ts';
import { isComputeSource } from '../project/objects/project.ts';

export async function compileModel(
  esbuild: { build(options: BuildOptions): Promise<BuildResult> },
  files: ProjectReader,
  entry: string,
  validatePath: (path: string) => string = path => path,
) {
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'neutral',
    format: 'esm',
    plugins: [{
      name: 'archbook-project-files',
      setup(build) {
        build.onResolve({ filter: /.*/ }, ({ path, importer, kind }) => {
          if (kind === 'entry-point') return { path: validatePath(path), namespace: 'archbook' };
          if (!path.startsWith('./') && !path.startsWith('../')) {
            return { errors: [{ text: 'Use a relative project import: ' + path }] };
          }
          const segments = joinPath(parentPath(importer), path).split('/');
          const resolved = [];
          for (const segment of segments) {
            if (segment === '..') {
              if (!resolved.length) return { errors: [{ text: 'Import leaves the project: ' + path }] };
              resolved.pop();
            } else if (segment !== '.') resolved.push(segment);
          }
          const source = resolved.join('/');
          if (!isComputeSource(source)) {
            return { errors: [{ text: 'Project imports must specify their .ts or .js extension: ' + path }] };
          }
          return { path: validatePath(source), namespace: 'archbook' };
        });
        build.onLoad({ filter: /.*/, namespace: 'archbook' }, async ({ path }) => ({
          contents: await files.readText(path), loader: path.endsWith('.ts') ? 'ts' : 'js',
        }));
      },
    }],
  });
  const output = result.outputFiles?.[0];
  if (!output) throw new Error('Compute compilation produced no source.');
  return output.text;
}
