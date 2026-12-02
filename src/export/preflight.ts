import { albumPages, pagesForLayer, type Album } from '@/data/album';
import type { CanvasSpec, Layer } from '@/data/types';
import { decodeImage } from '@/lib/imageCache';
import type { LoadedImages } from './render';

interface FindingLocation {
  spreadId: string;
  pageNumbers: number[];
  layerId?: string;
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
  backgroundsBySpread: Map<string, HTMLImageElement>;
}

interface PreflightOptions {
  minimumPpi: number;
  spreadId?: string;
}

export function effectivePhotoPpi(canvas: CanvasSpec, layer: Layer): number {
  // 同一个比例用于裁切框内的任意一段。有效分辨率只取决于原图的缩放比例和设计尺寸。
  return canvas.dpi / layer.placement.scale;
}

export async function preflightAlbum(album: Album, options: PreflightOptions): Promise<PrintPreflight> {
  if (!Number.isFinite(options.minimumPpi) || options.minimumPpi <= 0) {
    throw new RangeError('Minimum photo resolution must be positive');
  }
  const pages = albumPages(album);
  const findings: PrintFinding[] = [];
  const imagesBySpread = new Map<string, LoadedImages>();
  const backgroundsBySpread = new Map<string, HTMLImageElement>();

  for (const spread of album.spreads) {
    if (options.spreadId && spread.id !== options.spreadId) continue;
    const spreadPages = pages.filter((page) => page.spread === spread);
    const { canvas, background } = spread.document;
    const layers = spread.document.layers.filter((layer) => !layer.text);
    const [backgroundResult, ...loaded] = await Promise.allSettled([
      background?.kind === 'image' ? decodeImage(background.imageSrc) : Promise.resolve(null),
      ...layers.map((layer) => layer.imageSrc ? decodeImage(layer.imageSrc) : Promise.resolve(null)),
    ]);
    if (background?.kind === 'image') {
      if (backgroundResult.status === 'fulfilled' && backgroundResult.value) {
        backgroundsBySpread.set(spread.id, backgroundResult.value);
      } else {
        findings.push({
          kind: 'missing',
          spreadId: spread.id,
          pageNumbers: spreadPages.map(({ number }) => number),
          layerName: background.name ?? '',
        });
      }
    }
    const images: LoadedImages = {};
    imagesBySpread.set(spread.id, images);
    for (const [index, layer] of layers.entries()) {
      const location = {
        spreadId: spread.id,
        pageNumbers: pagesForLayer(spreadPages, layer, true),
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

  return { findings, imagesBySpread, backgroundsBySpread };
}
