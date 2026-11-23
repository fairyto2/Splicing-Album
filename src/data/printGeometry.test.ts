import { describe, expect, it } from 'vitest';
import { fullBleedPhoto, printBounds, printGuideGeometry, validPrintMargins } from './printGeometry';

const canvas = { widthMM: 200, heightMM: 200, dpi: 254, bleedMM: 3 };

describe('print geometry', () => {
  it('measures the finish and bleed rectangles in physical units', () => {
    const { trim, bleed } = printBounds(canvas);
    expect(trim).toEqual({ x: 0, y: 0, w: 2000, h: 2000 });
    expect(bleed).toEqual({ x: expect.closeTo(-30), y: expect.closeTo(-30), w: 2060, h: 2060 });
  });

  it('keeps both safe areas and the binding lines on the correct sides of a spread', () => {
    const layout = printGuideGeometry({ ...canvas, safeMarginMM: 5, bindingMarginMM: 8 }, 2);
    expect(layout.fold).toBe(1000);
    expect(layout.bindingLines).toEqual([920, 1080]);
    expect(layout.safety).toEqual([
      { x: 50, y: 50, w: 870, h: 1900 },
      { x: 1080, y: 50, w: 870, h: 1900 },
    ]);
  });

  it('places a single page binding margin at the selected edge', () => {
    const layout = printGuideGeometry({ ...canvas, safeMarginMM: 5, bindingMarginMM: 8, bindingEdge: 'right' }, 1);
    expect(layout.bindingLines).toEqual([1920]);
    expect(layout.safety).toEqual([{ x: 50, y: 50, w: 1870, h: 1900 }]);
  });

  it('detects margins that leave no safe space on either printed page', () => {
    const settings = { ...canvas, safeMarginMM: 20, bindingMarginMM: 80 };
    expect(validPrintMargins(settings, 1)).toBe(true);
    expect(validPrintMargins(settings, 2)).toBe(false);
  });
});

describe('full-bleed photos', () => {
  it('positions the original photo to cover the entire physical region', () => {
    const { frame, placement } = fullBleedPhoto(canvas, { imageW: 5000, imageH: 2500, rotation: 0 });
    expect(frame).toEqual(printBounds(canvas).bleed);
    expect(placement).toEqual({ x: -1030, y: 0, scale: 2060 / 2500 });
  });

  it('includes each full-bleed corner in a rotated layer mask', () => {
    const page = { ...canvas, heightMM: 130, dpi: 300 };
    const photo = { imageW: 2500, imageH: 1250, rotation: 31 };
    const { frame } = fullBleedPhoto(page, photo);
    const { bleed } = printBounds(page);
    const angle = -photo.rotation * Math.PI / 180;
    const center = { x: frame.x + frame.w / 2, y: frame.y + frame.h / 2 };

    for (const x of [bleed.x, bleed.x + bleed.w]) {
      for (const y of [bleed.y, bleed.y + bleed.h]) {
        const dx = x - center.x;
        const dy = y - center.y;
        expect(Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle))).toBeLessThanOrEqual(frame.w / 2 + 1e-9);
        expect(Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle))).toBeLessThanOrEqual(frame.h / 2 + 1e-9);
      }
    }
  });
});
