import type { ProjectClient } from './client.ts';
import { readExportArgs } from './exports.ts';
import { readEvaluationArgs, readInspectionArgs } from './inspection.ts';

type Operations = Pick<ProjectClient, 'snapshot' | 'inspect' | 'evaluate' | 'export'>;

export function projectRequests(operations: Operations) {
  return {
    'project.inspect': (_: Record<string, unknown>) => async () => operations.snapshot().project,
    'object.inspect': (input: Record<string, unknown>) => {
      const { objectId, limit } = readInspectionArgs(input, 20000);
      return async () => operations.inspect(objectId, limit);
    },
    'compute.evaluate': (input: Record<string, unknown>) => {
      const options = readEvaluationArgs(input);
      return () => operations.evaluate(options);
    },
    'object.export': (input: Record<string, unknown>) => {
      const { objectId, format, dpi } = readExportArgs(input);
      return () => operations.export(objectId, format, dpi);
    },
  };
}
