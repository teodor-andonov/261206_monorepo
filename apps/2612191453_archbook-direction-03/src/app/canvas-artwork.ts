import type { ProjectFiles } from '../tools/project/files.ts';

interface Artwork {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  size?: number;
  bold?: boolean;
  align?: CanvasTextAlign;
  text?: unknown;
  fit?: string;
}

export function canvasBytes(canvas: HTMLCanvasElement): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => canvas.toBlob(async blob => {
    if (!blob) reject(new Error('Image capture failed.'));
    else resolve(new Uint8Array(await blob.arrayBuffer()));
  }, 'image/png'));
}

export async function readArtworkImage({ files }: { files: Pick<ProjectFiles, 'readBytes'> }, path: string) {
  return createImageBitmap(new Blob([await files.readBytes(path)]));
}

export function drawCanvasElement(ctx: CanvasRenderingContext2D, item: Artwork, images: ReadonlyMap<string, ImageBitmap> = new Map()) {
  const { x, y, width, height } = item;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = item.color ?? '#242424';
  if (item.type === 'text') {
    const size = item.size ?? 5;
    ctx.font = (item.bold ? 'bold ' : '') + size + 'px Arial';
    ctx.textBaseline = 'top';
    ctx.textAlign = item.align ?? 'left';
    const offset = ctx.textAlign === 'center' ? width / 2 : ctx.textAlign === 'right' ? width : 0;
    const lines = String(item.text ?? '').split('\n');
    lines.forEach((line, index) => ctx.fillText(line, x + offset, y + index * size * 1.2, width));
  } else if (item.type === 'image') {
    const image = images.get(item.id);
    if (!image) {
      ctx.restore();
      return;
    }
    const scale = (item.fit === 'cover' ? Math.max : Math.min)(width / image.width, height / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
  } else if (item.type === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, 2 * Math.PI);
    ctx.fill();
  } else {
    ctx.fillRect(x, y, width, height);
  }
  ctx.restore();
}
