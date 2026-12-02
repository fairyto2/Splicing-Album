import { blurRGBA } from 'glur';
import { fitPlacement, mmToPx } from '@/data/geometry';
import { printBounds } from '@/data/printGeometry';
import type { CanvasSpec, Rect } from '@/data/types';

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
