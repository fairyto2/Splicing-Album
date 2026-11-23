import { centreRect, fitPlacement, mmToPx } from './geometry';
import type { CanvasSpec, Layer, Rect } from './types';

/** Exact print dimensions in design pixels, before output pixel rounding. */
export function printBounds(canvas: CanvasSpec) {
  const w = mmToPx(canvas.widthMM, canvas.dpi);
  const h = mmToPx(canvas.heightMM, canvas.dpi);
  const bleed = mmToPx(canvas.bleedMM, canvas.dpi);
  return {
    trim: { x: 0, y: 0, w, h },
    bleed: { x: -bleed, y: -bleed, w: w + 2 * bleed, h: h + 2 * bleed },
  };
}

export function printGuideGeometry(canvas: CanvasSpec, pageCount: 1 | 2) {
  const bounds = printBounds(canvas);
  const { w, h } = bounds.trim;
  const pageWidth = w / pageCount;
  const safe = mmToPx(canvas.safeMarginMM ?? 0, canvas.dpi);
  const binding = Math.min(pageWidth, mmToPx(canvas.bindingMarginMM ?? 0, canvas.dpi));
  const leftBinding = canvas.bindingEdge !== 'right';
  const safety: Rect[] = [];

  for (let index = 0; index < pageCount; index++) {
    const boundOnLeft = pageCount === 2 ? index === 1 : leftBinding;
    const left = boundOnLeft ? Math.max(binding, safe) : safe;
    const right = boundOnLeft ? safe : Math.max(binding, safe);
    if ((left || right) && pageWidth > left + right && h > 2 * safe) {
      safety.push({ x: index * pageWidth + left, y: safe, w: pageWidth - left - right, h: h - 2 * safe });
    }
  }

  const bindingLines = pageCount === 2
    ? [pageWidth - binding, pageWidth + binding]
    : [leftBinding ? binding : w - binding];
  return { ...bounds, safety, bindingLines: binding > 0 ? bindingLines : [], fold: pageCount === 2 ? pageWidth : null };
}

export function validPrintMargins(canvas: CanvasSpec, pageCount: 1 | 2): boolean {
  const { bleedMM, safeMarginMM = 0, bindingMarginMM = 0 } = canvas;
  return [bleedMM, safeMarginMM, bindingMarginMM].every((mm) => Number.isFinite(mm) && mm >= 0)
    && 2 * safeMarginMM < canvas.heightMM
    && safeMarginMM + Math.max(safeMarginMM, bindingMarginMM) < canvas.widthMM / pageCount;
}

/** Expand the frame around its existing angle so it covers every print corner. */
export function fullBleedPhoto(canvas: CanvasSpec, layer: Pick<Layer, 'imageW' | 'imageH' | 'rotation'>) {
  const { bleed } = printBounds(canvas);
  const angle = layer.rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const frame = centreRect(bleed, bleed.w * cos + bleed.h * sin, bleed.w * sin + bleed.h * cos);
  const placement = fitPlacement(layer.imageW, layer.imageH, frame.w, frame.h, 'cover');
  return { frame, placement, fit: 'cover' as const };
}
