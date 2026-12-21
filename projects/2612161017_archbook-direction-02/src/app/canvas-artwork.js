import { orderedElements } from './canvas-composition.js';
import { elementTree, imagePath } from '../tools/project/canvases.js';

export function canvasBytes(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(async (blob) => {
    if (!blob) reject(new Error('Image capture failed.'));
    else resolve(new Uint8Array(await blob.arrayBuffer()));
  }, 'image/png'));
}

function fitRect(w, h, sourceWidth, sourceHeight, fit) {
  const scale = (fit === 'cover' ? Math.max : Math.min)(w / sourceWidth, h / sourceHeight);
  const width = sourceWidth * scale, height = sourceHeight * scale;
  return { x: (w - width) / 2, y: (h - height) / 2, width, height };
}

export async function readArtworkImage(project, path) {
  return createImageBitmap(new Blob([await project.files.readBytes(path)]));
}

export async function decodeCanvasSVG(svg) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally { URL.revokeObjectURL(url); }
}

export async function loadElementImages(project, element) {
  const images = new Map();
  await Promise.all([...elementTree([element])].map(async item => {
    if (item.type !== 'image' && item.type !== 'svg') return;
    try {
      images.set(item.id, await (item.type === 'svg' ? decodeCanvasSVG(item.svg) : readArtworkImage(project, imagePath(item))));
    } catch (error) { images.set(item.id, error.message); }
  }));
  return images;
}
export function releaseElementImages(images) {
  for (const image of images?.values() ?? []) image?.close?.();
}

export function drawCanvasElement(ctx, item, images = new Map()) {
  const image = images.get(item.id);
  const { x, y, width, height } = item;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = item.color ?? '#242424';
  if (item.type === 'group') {
    ctx.translate(x, y);
    for (const child of orderedElements(item.children)) drawCanvasElement(ctx, child, images);
  } else if (item.type === 'path') {
    ctx.translate(x, y);
    const path = new Path2D(item.d);
    if (item.color !== 'none') ctx.fill(path);
    if (item.stroke) { ctx.strokeStyle = item.stroke; ctx.lineWidth = item.strokeWidth ?? 0.25; ctx.stroke(path); }
  } else if (item.type === 'text') {
    const size = item.size ?? 5;
    ctx.font = (item.bold ? 'bold ' : '') + size + 'px Arial';
    ctx.textBaseline = 'top';
    ctx.textAlign = item.align ?? 'left';
    const offset = item.align === 'center' ? width / 2 : item.align === 'right' ? width : 0;
    const lines = String(item.text ?? '').split('\n');
    const spacing = size * 1.2;
    let baseline = y;
    if (item.verticalAlign === 'middle') {
      ctx.textBaseline = 'alphabetic';
      const top = ctx.measureText(lines[0]).actualBoundingBoxAscent;
      const bottom = ctx.measureText(lines.at(-1)).actualBoundingBoxDescent;
      baseline += (height + top - bottom - (lines.length - 1) * spacing) / 2;
    }
    lines.forEach((line, index) => ctx.fillText(line, x + offset, baseline + index * spacing, width));
  } else if (image && typeof image !== 'string') {
    const rectangle = fitRect(width, height, image.width, image.height, item.fit);
    ctx.drawImage(image, x + rectangle.x, y + rectangle.y, rectangle.width, rectangle.height);
  } else if (item.type === 'image' || item.type === 'svg') {
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = '#626262'; ctx.font = '3px Arial'; ctx.textBaseline = 'top';
    ctx.fillText(typeof image === 'string' ? image : 'Choose an image', x + 2, y + 2, width - 4);
  } else if (item.type === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, 2 * Math.PI);
    ctx.fill();
  } else {
    ctx.fillRect(x, y, width, height);
  }
  ctx.restore();
}
