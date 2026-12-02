import { centreRect } from './geometry';
import type { LibraryImage, Rect } from './types';

export interface ShapePoint {
  x: number;
  y: number;
}

export interface ShapeMask {
  columns: number;
  rows: number;
  cells: Uint8Array;
}

export interface PlacedPhoto {
  photo: LibraryImage;
  frame: Rect;
}

interface ShapePackingOptions {
  area: Rect;
  gap: number;
  limit: number;
  repeat: boolean;
  preferredPhoto?: string;
  variation: number;
}

function blockedPrefixSum(mask: ShapeMask, free: Uint8Array) {
  const stride = mask.columns + 1;
  const sum = new Uint32Array(stride * (mask.rows + 1));
  for (let y = 0; y < mask.rows; y++) {
    let blocked = 0;
    for (let x = 0; x < mask.columns; x++) {
      blocked += free[y * mask.columns + x] ? 0 : 1;
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + blocked;
    }
  }
  return sum;
}

function nearestOpenBlock(
  mask: ShapeMask, sum: Uint32Array, w: number, h: number, anchor: ShapePoint,
): Rect | undefined {
  const stride = mask.columns + 1;
  let nearest: Rect | undefined;
  let distance = Infinity;
  for (let y = 0; y + h <= mask.rows; y++) {
    const top = y * stride;
    const bottom = (y + h) * stride;
    for (let x = 0; x + w <= mask.columns; x++) {
      const blocked = sum[bottom + x + w] - sum[bottom + x] - sum[top + x + w] + sum[top + x];
      if (blocked) continue;
      const d = (x + w / 2 - anchor.x) ** 2 + (y + h / 2 - anchor.y) ** 2;
      if (d < distance) {
        distance = d;
        nearest = { x, y, w, h };
      }
    }
  }
  return nearest;
}

function fitOpenBlock(
  mask: ShapeMask, sum: Uint32Array, ratio: number, targetArea: number, anchor: ShapePoint,
): Rect | undefined {
  const landscape = ratio >= 1;
  const longRatio = landscape ? ratio : 1 / ratio;
  const maxLong = landscape ? mask.columns : mask.rows;
  let minimum = 1;
  let maximum = Math.min(maxLong, Math.max(1, Math.floor(Math.sqrt(targetArea * longRatio))));
  let best: Rect | undefined;
  // A smaller block still fits anywhere a larger block of this aspect ratio fits.
  while (minimum <= maximum) {
    const long = Math.floor((minimum + maximum) / 2);
    const short = Math.max(1, Math.ceil(long / longRatio));
    const block = nearestOpenBlock(mask, sum, landscape ? long : short, landscape ? short : long, anchor);
    if (block) {
      best = block;
      minimum = long + 1;
    } else {
      maximum = long - 1;
    }
  }
  return best;
}

export function packShapePhotos(
  photos: readonly LibraryImage[], mask: ShapeMask, options: ShapePackingOptions,
): PlacedPhoto[] | null {
  const anchors: ShapePoint[] = [];
  for (let y = 0; y < mask.rows; y++) {
    for (let x = 0; x < mask.columns; x++) {
      if (mask.cells[y * mask.columns + x]) anchors.push({ x: x + 0.5, y: y + 0.5 });
    }
  }
  if (!anchors.length || !photos.length) return null;

  const { area, gap, limit, repeat, preferredPhoto, variation } = options;
  const unitW = area.w / mask.columns;
  const unitH = area.h / mask.rows;
  const gapX = Math.ceil(gap / unitW);
  const gapY = Math.ceil(gap / unitH);
  const targetCount = repeat ? Math.min(limit, Math.max(12, photos.length * 2)) : photos.length;
  const minRepeatArea = Math.max(3, anchors.length / (limit * 5));

  for (const fraction of [1, 0.65, 0.35, 0.15]) {
    const expectedArea = anchors.length * fraction / targetCount;
    const free = mask.cells.slice();
    const placements: PlacedPhoto[] = [];

    const findPlacement = (
      photo: LibraryImage, anchorFraction: number, sum: Uint32Array, minimumArea: number,
    ) => {
      const anchorIndex = Math.floor(((anchorFraction + variation * 0.217) % 1) * anchors.length);
      const weight = photo.id === preferredPhoto ? 1.8 : 1;
      const block = fitOpenBlock(mask, sum, photo.w / photo.h * unitH / unitW,
        expectedArea * weight, anchors[anchorIndex]);
      if (!block) return false;
      const bounds = { x: area.x + block.x * unitW, y: area.y + block.y * unitH,
        w: block.w * unitW, h: block.h * unitH };
      const scale = Math.min(bounds.w / photo.w, bounds.h / photo.h);
      const frame = centreRect(bounds, photo.w * scale, photo.h * scale);
      if (frame.w * frame.h < minimumArea * unitW * unitH) return false;
      placements.push({ photo, frame });
      const left = Math.max(0, block.x - gapX);
      const right = Math.min(mask.columns, block.x + block.w + gapX);
      const bottom = Math.min(mask.rows, block.y + block.h + gapY);
      for (let y = Math.max(0, block.y - gapY); y < bottom; y++) {
        free.fill(0, y * mask.columns + left, y * mask.columns + right);
      }
      return true;
    };

    const originalsPlaced = photos.every((photo, index) =>
      findPlacement(photo, (index + 0.5) / photos.length, blockedPrefixSum(mask, free), 0));
    if (!originalsPlaced) continue;
    if (repeat) {
      while (placements.length < limit) {
        const offset = placements.length;
        const sum = blockedPrefixSum(mask, free);
        const added = photos.some((_, index) => findPlacement(
          photos[(offset + index) % photos.length], offset * 0.618, sum, minRepeatArea,
        ));
        if (!added) break;
      }
    }
    return placements;
  }
  return null;
}
