import { describe, expect, it } from 'vitest';
import { isSimplePolygon } from '@/lib/photoLayoutMask';
import { photoArrangementArea, planPhotoArrangement, type ArrangementRegion } from './photoArrangement';
import type { ShapeMask } from './shapePacking';
import type { CanvasSpec, Layer, LibraryImage, Rect } from './types';

const canvas: CanvasSpec = {
  widthMM: 200, heightMM: 150, dpi: 25.4, bleedMM: 3, safeMarginMM: 5, bindingMarginMM: 12,
};
const gapMM = 3;
const area = photoArrangementArea(canvas)!;

function photo(id: string, w: number, h: number): LibraryImage {
  return { id, src: `asset:${id}`, w, h, name: id };
}

const selection = [
  photo('landscape', 1600, 900), photo('portrait', 900, 1600), photo('square', 1200, 1200),
  photo('panorama', 2000, 450), photo('vertical', 700, 1700), photo('standard', 1500, 1000),
  photo('wide', 1800, 1000),
];

function assertFullPhotos(layers: Layer[], bounds: Rect) {
  for (const [index, layer] of layers.entries()) {
    const { x, y, w, h } = layer.frame;
    expect(layer.fit).toBe('contain');
    expect(layer.placement.x).toBeCloseTo(0, 8);
    expect(layer.placement.y).toBeCloseTo(0, 8);
    expect(layer.imageW * layer.placement.scale).toBeCloseTo(w, 8);
    expect(layer.imageH * layer.placement.scale).toBeCloseTo(h, 8);
    expect(x).toBeGreaterThanOrEqual(bounds.x - 1e-8);
    expect(y).toBeGreaterThanOrEqual(bounds.y - 1e-8);
    expect(x + w).toBeLessThanOrEqual(bounds.x + bounds.w + 1e-8);
    expect(y + h).toBeLessThanOrEqual(bounds.y + bounds.h + 1e-8);
    for (const other of layers.slice(index + 1)) {
      const next = other.frame;
      const separation = Math.max(next.x - x - w, x - next.x - next.w,
        next.y - y - h, y - next.y - next.h);
      expect(separation).toBeGreaterThanOrEqual(gapMM - 1e-8);
    }
  }
}

describe('aspect-ratio photo arrangements', () => {
  it('places every photo in order at its full aspect ratio and respects print margins and spacing', () => {
    const pages = planPhotoArrangement(selection, {
      canvas, gapMM, maximumPerPage: 3, region: { kind: 'rectangle', order: 'ordered', uniformity: 0.6 },
    })!;
    expect(area).toEqual({ x: 12, y: 5, w: 183, h: 140 });
    expect(pages.map(({ photos }) => photos.length)).toEqual([3, 3, 1]);
    expect(pages.flatMap(({ photos }) => photos)).toEqual(selection);
    for (const { spread } of pages) {
      expect(spread.document.canvas).toEqual(canvas);
      expect(spread.document.frameLocked).toBe(false);
      assertFullPhotos(spread.document.layers, area);
    }
  });

  it('supports a single column and gives the preferred photo more space', () => {
    const square = [photo('first', 1000, 1000), photo('featured', 1000, 1000)];
    const [page] = planPhotoArrangement(square, {
      canvas, gapMM, maximumPerPage: 2, preferredPhoto: 'featured',
      region: { kind: 'rectangle', order: 'singleColumn', uniformity: 0.6 },
    })!;
    const [first, second] = page.spread.document.layers;
    expect(first.frame.x + first.frame.w / 2).toBeCloseTo(second.frame.x + second.frame.w / 2, 8);
    expect(second.frame.y - first.frame.y - first.frame.h).toBeCloseTo(gapMM, 8);
    expect(second.frame.w).toBeGreaterThan(first.frame.w);
    assertFullPhotos(page.spread.document.layers, area);
  });

  it('offers a different arrangement with the same originals and handles larger photo selections', () => {
    const layout = { canvas, gapMM, maximumPerPage: 20,
      region: { kind: 'rectangle', order: 'automatic', uniformity: 0.6 } as const };
    const photos = Array.from({ length: 17 }, (_, i) => ({ ...selection[i % selection.length], id: String(i) }));
    const [first] = planPhotoArrangement(photos, layout)!;
    const [second] = planPhotoArrangement(photos, { ...layout, variation: 1 })!;
    expect(new Set(first.photos)).toEqual(new Set(photos));
    expect(new Set(second.photos)).toEqual(new Set(photos));
    expect(second.spread.document.layers.map((layer) => layer.frame))
      .not.toEqual(first.spread.document.layers.map((layer) => layer.frame));
    assertFullPhotos(first.spread.document.layers, area);
    assertFullPhotos(second.spread.document.layers, area);
  });
});

describe('photo arrangements inside outlines', () => {
  const columns = 26;
  const rows = 24;
  const mask: ShapeMask = {
    columns, rows,
    cells: Uint8Array.from({ length: columns * rows }, (_, index) => {
      const y = Math.floor(index / columns);
      const x = index % columns;
      return y >= 2 && y < 22 && Math.abs(x - 13) <= y / 2 ? 1 : 0;
    }),
  };

  it('keeps complete photos inside a shape, with repeats limited by the chosen photo count', () => {
    const photos = selection.slice(0, 3);
    const layout = { canvas, gapMM, maximumPerPage: 15 };
    const [withoutRepeats] = planPhotoArrangement(photos, {
      ...layout, region: { kind: 'shape', mask, repeat: false },
    })!;
    expect(withoutRepeats.photos).toEqual(photos);
    const [page] = planPhotoArrangement(photos, {
      ...layout, region: { kind: 'shape', mask, repeat: true },
    })!;
    expect(page.photos.slice(0, photos.length)).toEqual(photos);
    expect(page.photos.length).toBeGreaterThan(photos.length);
    expect(page.photos.length).toBeLessThanOrEqual(layout.maximumPerPage);
    const { layers } = page.spread.document;
    assertFullPhotos(layers, area);
    for (const { frame } of layers) {
      const left = (frame.x - area.x) / area.w * columns;
      const top = (frame.y - area.y) / area.h * rows;
      const right = left + frame.w / area.w * columns;
      const bottom = top + frame.h / area.h * rows;
      for (let y = Math.floor(top + 1e-8); y < bottom - 1e-8; y++) {
        for (let x = Math.floor(left + 1e-8); x < right - 1e-8; x++) {
          expect(mask.cells[y * columns + x]).toBe(1);
        }
      }
    }
  });

  it('rejects an empty mask and keeps simple polygons valid when a vertex is added on an edge', () => {
    const region: ArrangementRegion = { kind: 'shape', repeat: true,
      mask: { ...mask, cells: new Uint8Array(mask.cells.length) } };
    expect(planPhotoArrangement(selection, { canvas, region, gapMM, maximumPerPage: 6 })).toBeNull();
    const a = { x: 0.1, y: 0.1 };
    const b = { x: 0.9, y: 0.1 };
    const c = { x: 0.9, y: 0.9 };
    const d = { x: 0.1, y: 0.9 };
    expect(isSimplePolygon([a, { x: 0.5, y: 0.1 }, b, c, d])).toBe(true);
    expect(isSimplePolygon([a, c, b, d])).toBe(false);
  });
});
