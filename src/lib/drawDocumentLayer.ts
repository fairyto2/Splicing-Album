import type { Layer } from '@/data/types';
import { drawText } from './drawText';

export type LayerImage = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

export function drawDocumentLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  img: LayerImage | undefined,
  designDpi: number,
  preview: boolean,
): void {
  if (!layer.text && (!img || layer.imageW <= 0 || layer.imageH <= 0) && !preview) {
    if (layer.imageSrc) throw new Error(`Missing or unreadable image in ${layer.name}`);
    return;
  }
  ctx.save();
  ctx.globalAlpha = layer.opacity;

  const { x, y, w: fw, h: fh } = layer.frame;
  const cx = x + fw / 2;
  const cy = y + fh / 2;

  // Rotate around the frame centre, then translate to the frame's top-left.
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.translate(-fw / 2, -fh / 2);
  ctx.beginPath();
  ctx.rect(0, 0, fw, fh);
  ctx.clip();

  if (layer.text) {
    drawText(ctx, layer.text, layer.frame, designDpi);
  } else if (img && layer.imageW > 0) {
    const { x: dx, y: dy, scale } = layer.placement;
    ctx.drawImage(img, dx, dy, layer.imageW * scale, layer.imageH * scale);
  } else {
    ctx.fillStyle = '#d9d9d9';
    ctx.fillRect(0, 0, fw, fh);
  }

  ctx.restore();
}
