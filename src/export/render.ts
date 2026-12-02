import type { Document } from '@/data/types';
import { canvasExportSize } from '@/data/geometry';
import { printBounds } from '@/data/printGeometry';
import { drawDocumentLayer, type LayerImage } from '@/lib/drawDocumentLayer';
import { drawBackgroundCover, rasterizePageBackground, rasterizePhotoFillBackground } from '@/lib/pageBackground';

export type { LayerImage } from '@/lib/drawDocumentLayer';

/** Map of layerId → decoded image. Layers with no image (empty slots) are absent. */
export type LoadedImages = Record<string, LayerImage>;

interface RenderOptions {
  preview?: boolean;
  includeBleed?: boolean;
  paper?: boolean;
  backgroundImage?: HTMLImageElement;
}

/**
 * Render the full document — with bleed — to an offscreen canvas at the export
 * DPI. Pure Canvas2D, independent of Konva/the live DOM stage, so it is
 * deterministic and not capped by the on-screen viewport. (Chromium's per-canvas
 * dimension/area cap still applies; oversized formats require tiling — see TODO
 * in ExportService.)
 */
export function renderDocumentToCanvas(
  doc: Document,
  images: LoadedImages,
  exportDpi: number,
  options: RenderOptions = {},
): HTMLCanvasElement {
  const includeBleed = options.includeBleed !== false;
  const { w: outW, h: outH } = canvasExportSize(
    includeBleed ? doc.canvas : { ...doc.canvas, bleedMM: 0 }, exportDpi,
  );
  const { bleed, trim } = printBounds(doc.canvas);
  const output = includeBleed ? bleed : trim;
  if (![outW, outH, output.w, output.h, bleed.w, bleed.h].every((value) => Number.isFinite(value) && value > 0)) {
    throw new Error('Print dimensions must be positive and finite');
  }
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');

  if (doc.background?.kind !== 'transparent' || options.paper) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
  }

  const scaleX = outW / output.w;
  const scaleY = outH / output.h;
  ctx.setTransform(scaleX, 0, 0, scaleY, -output.x * scaleX, -output.y * scaleY);
  let bitmap: HTMLCanvasElement | undefined;
  if (doc.background?.kind === 'image') {
    const image = options.backgroundImage;
    if (!image && !options.preview) throw new Error('Missing or unreadable page background image');
    if (image) {
      if (doc.background.blurMM > 0) {
        bitmap = rasterizePageBackground(image, doc.canvas, doc.background.blurMM, Math.max(scaleX, scaleY));
      } else {
        drawBackgroundCover(ctx, image, bleed);
      }
    }
  } else if (doc.background?.kind === 'photo-fill') {
    bitmap = rasterizePhotoFillBackground(doc, images);
  }
  if (bitmap) {
    ctx.drawImage(bitmap, bleed.x, bleed.y, bleed.w, bleed.h);
    bitmap.width = 0;
    bitmap.height = 0;
  }

  const layers = [...doc.layers].sort((a, b) => a.zIndex - b.zIndex);
  for (const layer of layers) {
    drawDocumentLayer(ctx, layer, images[layer.id], doc.canvas.dpi, options.preview === true);
  }
  return canvas;
}
