import { albumPages, type Album, type AlbumPage } from '@/data/album';
import { mmToPx } from '@/data/geometry';
import type { CanvasSpec, Layer } from '@/data/types';
import { decodeImage } from '@/lib/imageCache';
import type { LoadedImages } from './render';

interface FindingLocation {
  spreadId: string;
  pageNumbers: number[];
  layerId: string;
  layerName: string;
}

export type PrintFinding = FindingLocation & (
  | { kind: 'missing' }
  | { kind: 'empty' }
  | { kind: 'resolution'; ppi: number }
);

export interface PrintPreflight {
  findings: PrintFinding[];
  imagesBySpread: Map<string, LoadedImages>;
}

interface PreflightOptions {
  minimumPpi: number;
  spreadId?: string;
}

export function effectivePhotoPpi(canvas: CanvasSpec, layer: Layer): number {
  // 同一个比例用于裁切框内的任意一段。有效分辨率只取决于原图的缩放比例和设计尺寸。
  return canvas.dpi / layer.placement.scale;
}

function layerPageNumbers(pages: AlbumPage[], layer: Layer): number[] {
  const { dpi, bleedMM } = pages[0].spread.document.canvas;
  const { x, w, h } = layer.frame;
  const angle = layer.rotation * Math.PI / 180;
  const center = x + w / 2;
  const halfWidth = (Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle))) / 2;
  const affected = pages.filter((page) =>
    center + halfWidth > mmToPx(page.offsetMM - bleedMM, dpi) &&
    center - halfWidth < mmToPx(page.offsetMM + page.widthMM + bleedMM, dpi));
  return (affected.length ? affected : pages.slice(0, 1)).map((page) => page.number);
}

export async function preflightAlbum(album: Album, options: PreflightOptions): Promise<PrintPreflight> {
  if (!Number.isFinite(options.minimumPpi) || options.minimumPpi <= 0) {
    throw new RangeError('Minimum photo resolution must be positive');
  }
  const pages = albumPages(album);
  const findings: PrintFinding[] = [];
  const imagesBySpread = new Map<string, LoadedImages>();

  for (const spread of album.spreads) {
    if (options.spreadId && spread.id !== options.spreadId) continue;
    const spreadPages = pages.filter((page) => page.spread === spread);
    const { layers, canvas } = spread.document;
    const loaded = await Promise.allSettled(
      layers.map((layer) => layer.imageSrc ? decodeImage(layer.imageSrc) : Promise.resolve(null)),
    );
    const images: LoadedImages = {};
    imagesBySpread.set(spread.id, images);
    for (const [index, layer] of layers.entries()) {
      const location = {
        spreadId: spread.id,
        pageNumbers: layerPageNumbers(spreadPages, layer),
        layerId: layer.id,
        layerName: layer.name,
      };
      if (!layer.imageSrc) {
        findings.push({ ...location, kind: 'empty' });
        continue;
      }
      const image = loaded[index];
      const ppi = effectivePhotoPpi(canvas, layer);
      if (image.status !== 'fulfilled' || !image.value || layer.imageW <= 0 || layer.imageH <= 0 ||
          !Number.isFinite(ppi) || ppi <= 0) {
        findings.push({ ...location, kind: 'missing' });
        continue;
      }
      images[layer.id] = image.value;
      if (ppi < options.minimumPpi) findings.push({ ...location, kind: 'resolution', ppi });
    }
  }

  return { findings, imagesBySpread };
}
