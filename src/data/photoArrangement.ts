import { v4 as uuid } from 'uuid';
import { createSpread } from './album';
import type { PlannedPage } from './automaticLayout';
import { createDocument } from './document';
import { fitPlacement, mmToPx } from './geometry';
import { printGuideGeometry, validPrintMargins } from './printGeometry';
import { packShapePhotos, type PlacedPhoto, type ShapeMask } from './shapePacking';
import type { CanvasSpec, LibraryImage, Rect } from './types';

export type RectangleOrder = 'automatic' | 'ordered' | 'singleColumn' | 'singleRow';
export type ArrangementRegion =
  | { kind: 'rectangle'; order: RectangleOrder; uniformity: number }
  | { kind: 'shape'; mask: ShapeMask; repeat: boolean };

interface PhotoArrangementOptions {
  canvas: CanvasSpec;
  maximumPerPage: number;
  gapMM: number;
  region: ArrangementRegion;
  preferredPhoto?: string;
  variation?: number;
}

const preferredScale = 1.35;

export function photoArrangementArea(canvas: CanvasSpec): Rect | null {
  if (![canvas.widthMM, canvas.heightMM, canvas.dpi].every((n) => Number.isFinite(n) && n > 0)
      || !validPrintMargins(canvas, 1)) return null;
  const { safety, trim } = printGuideGeometry(canvas, 1);
  const area = safety[0] ?? trim;
  return area.w > 0 && area.h > 0 && Number.isFinite(area.w) && Number.isFinite(area.h) ? area : null;
}

interface RowPhoto {
  photo: LibraryImage;
  ratio: number;
  weight: number;
}

function* rowEnds(photos: readonly RowPhoto[], singleBand: boolean): Generator<number[]> {
  const count = photos.length;
  if (singleBand) {
    yield [count];
    return;
  }
  if (count <= 10) {
    for (let split = 0; split < 2 ** (count - 1); split++) {
      const ends: number[] = [];
      for (let i = 1; i < count; i++) {
        if (split & (1 << (i - 1))) ends.push(i);
      }
      yield [...ends, count];
    }
    return;
  }
  // For larger pages, try bands balanced by photo count or by their combined widths.
  const widths = [0];
  for (const { ratio, weight } of photos) widths.push(widths[widths.length - 1] + ratio * weight);
  for (let bands = 1; bands <= count; bands++) {
    yield Array.from({ length: bands }, (_, i) => Math.round((i + 1) * count / bands));
    const ends: number[] = [];
    let end = 0;
    for (let band = 1; band < bands; band++) {
      const target = widths[count] * band / bands;
      const lastPossible = count - (bands - band);
      end++;
      while (end < lastPossible && Math.abs(widths[end + 1] - target) < Math.abs(widths[end] - target)) end++;
      ends.push(end);
    }
    yield [...ends, count];
  }
}

function placeRows(
  photos: readonly RowPhoto[], ends: readonly number[], area: Rect, gap: number, columns: boolean,
): PlacedPhoto[] {
  const width = columns ? area.h : area.w;
  const height = columns ? area.w : area.h;
  const availableHeight = height - (ends.length - 1) * gap;
  if (availableHeight <= 0) return [];

  let start = 0;
  const rows = ends.map((end) => {
    const rowPhotos = photos.slice(start, end);
    start = end;
    const weights = rowPhotos.reduce((sum, { ratio, weight }) => sum + ratio * weight, 0);
    const contentWidth = width - (rowPhotos.length - 1) * gap;
    const baseHeight = contentWidth / weights;
    const rowHeight = baseHeight * rowPhotos.reduce((largest, { weight }) => Math.max(largest, weight), 1);
    return { rowPhotos, baseHeight, rowHeight, contentWidth };
  });
  if (rows.some(({ rowHeight }) => !Number.isFinite(rowHeight) || rowHeight <= 0)) return [];
  const totalHeight = rows.reduce((sum, { rowHeight }) => sum + rowHeight, 0);
  const scale = Math.min(1, availableHeight / totalHeight);
  let y = (availableHeight - totalHeight * scale) / 2;
  const output: PlacedPhoto[] = [];
  for (const { rowPhotos, baseHeight, rowHeight, contentWidth } of rows) {
    let x = contentWidth * (1 - scale) / 2;
    for (const { photo, ratio, weight } of rowPhotos) {
      const h = baseHeight * weight * scale;
      const w = h * ratio;
      const top = y + (rowHeight * scale - h) / 2;
      const frame = columns
        ? { x: area.x + top, y: area.y + x, w: h, h: w }
        : { x: area.x + x, y: area.y + top, w, h };
      output.push({ photo, frame });
      x += w + gap;
    }
    y += rowHeight * scale + gap;
  }
  return output;
}

function rectanglePhotos(
  photos: readonly LibraryImage[], area: Rect, gap: number,
  region: Extract<ArrangementRegion, { kind: 'rectangle' }>,
  preferredPhoto: string | undefined, variation: number,
): PlacedPhoto[] | null {
  const { order, uniformity } = region;
  const orientations = order === 'automatic' ? [false, true] : [order === 'singleColumn'];
  const orders = order === 'automatic'
    ? [photos, [...photos].sort((a, b) => b.w / b.h - a.w / a.h)]
    : [photos];
  const candidates: { photos: PlacedPhoto[]; score: number; signature: string }[] = [];
  const limit = 6;
  for (const columns of orientations) {
    for (const sequence of orders) {
      const rowPhotos = sequence.map((photo) => ({
        photo, ratio: columns ? photo.h / photo.w : photo.w / photo.h,
        weight: photo.id === preferredPhoto ? preferredScale : 1,
      }));
      for (const ends of rowEnds(rowPhotos, order === 'singleRow' || order === 'singleColumn')) {
        const placements = placeRows(rowPhotos, ends, area, gap, columns);
        if (!placements.length) continue;
        let covered = 0;
        let targetArea = 0;
        let targetSide = 0;
        for (const { photo, frame } of placements) {
          const surface = frame.w * frame.h;
          const target = photo.id === preferredPhoto ? surface / preferredScale ** 2 : surface;
          covered += surface;
          targetArea += target;
          targetSide += Math.sqrt(target);
        }
        const balance = targetSide ** 2 / (placements.length * targetArea);
        const score = covered / (area.w * area.h) * (1 - uniformity * (1 - balance) / 2);
        if (candidates.length === limit && score <= candidates[limit - 1].score) continue;
        const signature = placements.map(({ photo, frame }) =>
          [photo.id, ...Object.values(frame).map((value) => value.toFixed(3))].join(',')).join(';');
        if (candidates.some((candidate) => candidate.signature === signature)) continue;
        candidates.push({ photos: placements, score, signature });
        candidates.sort((a, b) => b.score - a.score);
        if (candidates.length > limit) candidates.pop();
      }
    }
  }
  return candidates.length ? candidates[variation % candidates.length].photos : null;
}

export function planPhotoArrangement(
  photos: readonly LibraryImage[], options: PhotoArrangementOptions,
): PlannedPage[] | null {
  const { canvas, maximumPerPage, gapMM, region, preferredPhoto, variation = 0 } = options;
  const area = photoArrangementArea(canvas);
  if (!area || !Number.isSafeInteger(maximumPerPage) || maximumPerPage < 1
      || !Number.isFinite(gapMM) || gapMM < 0 || !Number.isSafeInteger(variation) || variation < 0
      || photos.some(({ w, h }) => !Number.isFinite(w / h) || w <= 0 || h <= 0 || w / h <= 0)) return null;
  const gap = mmToPx(gapMM, canvas.dpi);
  if (!Number.isFinite(gap)) return null;
  const pages: PlannedPage[] = [];
  for (let index = 0; index < photos.length; index += maximumPerPage) {
    const pagePhotos = photos.slice(index, index + maximumPerPage);
    const placements = region.kind === 'rectangle'
      ? rectanglePhotos(pagePhotos, area, gap, region, preferredPhoto, variation)
      : packShapePhotos(pagePhotos, region.mask, {
        area, gap, preferredPhoto, variation, repeat: region.repeat, limit: maximumPerPage,
      });
    if (!placements) return null;
    const doc = createDocument({ ...canvas });
    doc.layers = placements.map(({ photo, frame }, index) => ({
      id: uuid(),
      name: photo.name ?? `Photo ${index + 1}`,
      frame,
      imageSrc: photo.src,
      imageW: photo.w,
      imageH: photo.h,
      fit: 'contain',
      rotation: 0,
      placement: fitPlacement(photo.w, photo.h, frame.w, frame.h, 'contain'),
      opacity: 1,
      zIndex: index + 1,
    }));
    pages.push({ spread: createSpread(doc), photos: placements.map(({ photo }) => photo) });
  }
  return pages;
}
