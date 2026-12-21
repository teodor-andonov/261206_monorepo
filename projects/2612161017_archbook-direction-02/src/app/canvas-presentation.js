import { PDFDocument } from 'pdf-lib';
import { createCanvasComposition, visibleOnCanvas } from './canvas-composition.js';
import { canvasBytes, drawCanvasElement, loadElementImages, releaseElementImages } from './canvas-artwork.js';
import { renderViewImage } from './scene.js';

export async function renderCanvas(project, runtime, canvas, format, dpi = 150) {
  if (format === 'png') return renderCanvasPage(project, runtime, canvas, dpi);
  if (format !== 'pdf') throw new Error('Choose PNG or PDF.');
  return renderCanvasPdf(project, runtime, [canvas], dpi);
}

async function renderCanvasPage(project, runtime, canvas, dpi) {
  if (!canvas.bounds) throw new Error('Set Canvas bounds and save before exporting.');
  const { width, height } = canvas.bounds;
  const pixels = dpi / 25.4;
  if (!(pixels > 0 && width * pixels <= 8192 && height * pixels <= 8192)) {
    throw new Error('Choose a Canvas size and resolution up to 8192 pixels per dimension.');
  }
  const { records, graphics, generatedRecords, viewRecords } = await runtime.canvasExportData(canvas.id);
  const composition = createCanvasComposition()(project, canvas, records, graphics, generatedRecords, viewRecords);
  if (composition.issues.length) throw new Error(composition.issues.join(' '));

  const raster = document.createElement('canvas');
  raster.width = Math.max(1, Math.round(width * pixels));
  raster.height = Math.max(1, Math.round(height * pixels));
  const context = raster.getContext('2d');
  context.scale(raster.width / width, raster.height / height);
  context.fillStyle = canvas.background ?? '#ffffff';
  context.fillRect(0, 0, width, height);
  for (const layer of composition.layers) {
    const { rect, source, presentation } = layer;
    if (!visibleOnCanvas(rect, composition.extent)) continue;
    if (layer.kind !== 'view') {
      const images = await loadElementImages(project, source);
      try {
        if (viewRecords) {
          const failure = [...images.values()].find(image => typeof image === 'string');
          if (failure) throw new Error(source.name + ': ' + failure);
        }
        drawCanvasElement(context, source, images);
      }
      finally { releaseElementImages(images); }
      continue;
    }
    const w = Math.max(1, Math.round(rect.width * pixels));
    const h = Math.max(1, Math.round(rect.height * pixels));
    if (w > 8192 || h > 8192) throw new Error('View ' + source.name + ' exceeds 8192 pixels per dimension.');
    const image = await renderViewImage({ ...presentation.view, camera: source.camera }, presentation.records, w, h, project.project.upAxis, {
      representation: presentation.representation, paperScale: source.annotationUnits === 'viewport' ? undefined : h / rect.height,
    });
    context.drawImage(image, rect.x, rect.y, rect.width, rect.height);
  }
  return canvasBytes(raster);
}

export async function renderCanvasPdf(project, runtime, canvases, dpi = 150) {
  const pdf = await PDFDocument.create();
  const points = 72 / 25.4;
  for (const canvas of canvases) {
    const bytes = await renderCanvasPage(project, runtime, canvas, dpi);
    const { width, height } = canvas.bounds;
    const page = pdf.addPage([width * points, height * points]);
    page.drawImage(await pdf.embedPng(bytes), { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
  }
  return pdf.save();
}
