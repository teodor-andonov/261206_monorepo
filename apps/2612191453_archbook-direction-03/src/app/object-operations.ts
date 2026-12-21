import { isMissingFile, type ProjectFiles } from '../tools/project/files.ts';
import type { ExportHost } from '../engine/exports.ts';
import { canvasBytes } from './canvas-artwork.ts';
import { autoFrameView, modelRepresentation, renderObjectCanvas, viewCamera } from './object-presentation.ts';
import { renderViewImage } from './scene.ts';

export const browserExportHost: ExportHost = {
  async render({ files, project, latest, object, format, dpi }) {
    const snapshots = latest?.snapshots ?? new Map();
    if (object.type === 'Canvas') {
      const state = snapshots.get(object.id);
      const { width, height } = state?.data ?? {};
      if (!state || typeof width !== 'number' || typeof height !== 'number' || !width || !height) {
        throw new Error('The Canvas has no current sheet to export.');
      }
      const output = await renderObjectCanvas(files, project, snapshots, object.id, state, dpi);
      const warnings = latest?.staleObjects.has(object.id) ? ['Canvas results are stale.', ...output.issues] : output.issues;
      const png = await canvasBytes(output.canvas);
      if (format === 'png') return { data: png, warnings };
      const { PDFDocument } = await import('pdf-lib');
      const document = await PDFDocument.create();
      const pageWidth = width * 72 / 25.4;
      const pageHeight = height * 72 / 25.4;
      const page = document.addPage([pageWidth, pageHeight]);
      page.drawImage(await document.embedPng(png), { x: 0, y: 0, width: pageWidth, height: pageHeight });
      return { data: new Uint8Array(await document.save()), warnings };
    }
    const { records, representation, issues } = modelRepresentation(project, snapshots, object.view);
    const camera = viewCamera(object.view.camera, project.upAxis);
    const data = await canvasBytes(renderViewImage(camera, records, 1600, 1000, project.upAxis, representation,
      autoFrameView(object.view.camera)));
    return { data, warnings: issues };
  },
  withOutputLock(projectId, write) {
    return globalThis.navigator?.locks ? navigator.locks.request('archbook:output:' + projectId, write) : write();
  },
};

export async function prepareObjectRequestFolders(files: Pick<ProjectFiles, 'list' | 'mkdir'>) {
  try { await files.list('.agents/requests'); }
  catch (error) { if (isMissingFile(error)) return false; throw error; }
  await files.mkdir('.agents/results');
  return true;
}
