import { blurRGBA } from 'glur';
import { fitPlacement, mmToPx } from '@/data/geometry';
import { printBounds } from '@/data/printGeometry';
import type { CanvasSpec, Document, Rect } from '@/data/types';
import { drawDocumentLayer, type LayerImage } from './drawDocumentLayer';
import { fillPhotoGaps } from './fillPhotoGaps';

export function drawBackgroundCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, bounds: Rect) {
  const { naturalWidth, naturalHeight } = image;
  const { x, y, scale } = fitPlacement(naturalWidth, naturalHeight, bounds.w, bounds.h, 'cover');
  ctx.save();
  ctx.beginPath();
  ctx.rect(bounds.x, bounds.y, bounds.w, bounds.h);
  ctx.clip();
  ctx.drawImage(image, bounds.x + x, bounds.y + y, naturalWidth * scale, naturalHeight * scale);
  ctx.restore();
}

export function rasterizePageBackground(
  image: HTMLImageElement, canvas: CanvasSpec, blurMM: number, pixelsPerDesignPixel: number,
): HTMLCanvasElement {
  const { bleed } = printBounds(canvas);
  // Keep the reusable background bitmap within the memory budget of mobile rendering.
  const scale = Math.min(pixelsPerDesignPixel, 4096 / Math.max(bleed.w, bleed.h),
    Math.sqrt(4_000_000 / (bleed.w * bleed.h)));
  const result = document.createElement('canvas');
  result.width = Math.max(1, Math.round(bleed.w * scale));
  result.height = Math.max(1, Math.round(bleed.h * scale));
  const ctx = result.getContext('2d', { willReadFrequently: blurMM > 0 });
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, result.width, result.height);

  const scaleX = result.width / bleed.w;
  const scaleY = result.height / bleed.h;
  ctx.scale(scaleX, scaleY);
  drawBackgroundCover(ctx, image, { x: 0, y: 0, w: bleed.w, h: bleed.h });

  const radius = mmToPx(blurMM, canvas.dpi) * Math.min(scaleX, scaleY);
  if (radius >= 0.5) {
    const pixels = ctx.getImageData(0, 0, result.width, result.height);
    blurRGBA(pixels.data, pixels.width, pixels.height, radius);
    ctx.putImageData(pixels, 0, 0);
  }
  return result;
}

export function rasterizePhotoFillBackground(
  doc: Document, images: Readonly<Record<string, LayerImage>>,
): HTMLCanvasElement | undefined {
  if (doc.background?.kind !== 'photo-fill') return undefined;
  const photos = doc.layers.filter((layer) => !layer.text && layer.imageSrc
    && layer.imageW > 0 && layer.imageH > 0 && images[layer.id]);
  if (photos.length === 0) return undefined;

  const { bleed } = printBounds(doc.canvas);
  // A consistent sample size keeps previews and full-resolution exports aligned.
  const scale = Math.min(1, 1200 / Math.max(bleed.w, bleed.h));
  const result = document.createElement('canvas');
  result.width = Math.max(1, Math.round(bleed.w * scale));
  result.height = Math.max(1, Math.round(bleed.h * scale));
  const ctx = result.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas context unavailable');

  const scaleX = result.width / bleed.w;
  const scaleY = result.height / bleed.h;
  ctx.setTransform(scaleX, 0, 0, scaleY, -bleed.x * scaleX, -bleed.y * scaleY);
  for (const layer of photos.sort((a, b) => a.zIndex - b.zIndex)) {
    drawDocumentLayer(ctx, layer, images[layer.id], doc.canvas.dpi, false);
  }

  const pixels = ctx.getImageData(0, 0, result.width, result.height);
  if (!fillPhotoGaps(pixels.data, pixels.width, pixels.height)) return undefined;
  const radius = mmToPx(doc.background.blurMM, doc.canvas.dpi) * Math.min(scaleX, scaleY);
  if (radius >= 0.5) blurRGBA(pixels.data, pixels.width, pixels.height, radius);
  ctx.putImageData(pixels, 0, 0);
  return result;
}
