import { writeJSON, type ProjectFiles } from '../tools/project/files.ts';
import { blankProject, manifestPath } from '../tools/project/objects/project.ts';
import { openProjectSession } from '../engine/project-session.ts';
import { projectClient } from '../engine/client.ts';
import { projectRequests } from '../engine/requests.ts';
import { requestQueue } from '../tools/project/request-queue.ts';
import { browserObjects } from './browser-runtime.ts';
import { monitorProject } from './project-monitor.ts';
import { browserExportHost, prepareObjectRequestFolders } from './object-operations.ts';
import { projectGuidanceFiles } from './project-guidance.ts';

export async function createObjectFolder(files: ProjectFiles, name: string) {
  if ((await files.list('.')).length) throw new Error('Choose an empty folder for the new project.');
  await files.mkdir('src');
  for (const [path, content] of Object.entries(projectGuidanceFiles)) await files.write(path, content);
  await writeJSON(files, manifestPath, blankProject(name));
}

export async function openBrowserSession(
  files: ProjectFiles,
  { change, report }: Pick<Parameters<typeof openProjectSession>[1], 'change'> & { report: (message: string) => void },
) {
  const opened = await openProjectSession(files, { change, report, createRuntime: browserObjects });
  const { drafts } = opened;
  const client = projectClient(opened, browserExportHost);
  const processRequests = requestQueue(files, new Map(Object.entries(projectRequests(client))), async () => {
    if (drafts.entries().length) throw new Error('Save or discard the authored drafts before running file requests.');
    await opened.synchronize();
    if (drafts.entries().length) throw new Error('Save the reconciled project stacks before running file requests.');
  }, () => opened.closed);
  const stop = monitorProject(opened.refresh, async stopped => {
    if (stopped() || !await prepareObjectRequestFolders(files)) return;
    return processRequests(execute => navigator.locks
      ? navigator.locks.request('archbook:requests:' + opened.project.id, execute)
      : execute());
  }, report);
  const close = opened.close;
  opened.close = () => {
    stop();
    close();
  };
  return { session: opened, client };
}
