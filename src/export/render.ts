import type { Document, Layer } from '@/data/types';
import { canvasExportSize } from '@/data/geometry';
import { drawText } from '@/lib/drawText';
import { printBounds } from '@/data/printGeometry';
import { drawBackgroundCover, rasterizePageBackground } from '@/lib/pageBackground';

export type LayerImage = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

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
  if (doc.background?.kind === 'image') {
    const image = options.backgroundImage;
    if (!image && !options.preview) throw new Error('Missing or unreadable page background image');
    if (image) {
      if (doc.background.blurMM > 0) {
        const bitmap = rasterizePageBackground(image, doc.canvas, doc.background.blurMM, Math.max(scaleX, scaleY));
        ctx.drawImage(bitmap, bleed.x, bleed.y, bleed.w, bleed.h);
        bitmap.width = 0;
        bitmap.height = 0;
      } else {
        drawBackgroundCover(ctx, image, bleed);
      }
    }
  }

  const layers = [...doc.layers].sort((a, b) => a.zIndex - b.zIndex);
  for (const layer of layers) {
    drawLayer(ctx, layer, images[layer.id], doc.canvas.dpi, options.preview === true);
  }
  return canvas;
}

function drawLayer(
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

  // Rotate around the frame centre, then translate so the frame's top-left is at origin.
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.translate(-fw / 2, -fh / 2);

  // Clip to the frame rectangle (the mask) in local coords — this guarantees
  // the visible pixels are exactly image ∩ frame.
  ctx.beginPath();
  ctx.rect(0, 0, fw, fh);
  ctx.clip();

  if (layer.text) {
    drawText(ctx, layer.text, layer.frame, designDpi);
  } else if (img && layer.imageW > 0) {
    const dw = layer.imageW * layer.placement.scale;
    const dh = layer.imageH * layer.placement.scale;
    const dx = layer.placement.x;
    const dy = layer.placement.y;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    // Empty template slot → light grey placeholder.
    ctx.fillStyle = '#d9d9d9';
    ctx.fillRect(0, 0, fw, fh);
  }

  ctx.restore();
}
