import { albumPages, pagesForLayer, type Album, type AlbumPage } from './album';
import type { LibraryImage } from './types';

export interface PhotoUse {
  spreadId: string;
  layerId: string;
  layerName: string;
  pageNumbers: number[];
}

export type PhotoUsageFilter = 'all' | 'used' | 'unused';

export function indexPhotoUses(album: Album): Map<string, PhotoUse[]> {
  const result = new Map<string, PhotoUse[]>();
  const pagesBySpread = new Map<string, AlbumPage[]>();
  for (const page of albumPages(album)) {
    const pages = pagesBySpread.get(page.spread.id);
    if (pages) pages.push(page);
    else pagesBySpread.set(page.spread.id, [page]);
  }
  for (const spread of album.spreads) {
    const pages = pagesBySpread.get(spread.id)!;
    const layers = [...spread.document.layers].sort((a, b) => a.zIndex - b.zIndex);
    for (const layer of layers) {
      if (!layer.imageSrc) continue;
      const use = {
        spreadId: spread.id,
        layerId: layer.id,
        layerName: layer.name,
        pageNumbers: pagesForLayer(pages, layer),
      };
      const matches = result.get(layer.imageSrc);
      if (matches) matches.push(use);
      else result.set(layer.imageSrc, [use]);
    }
  }
  return result;
}

export function filterLibrary(
  library: LibraryImage[],
  usage: ReadonlyMap<string, PhotoUse[]>,
  query: string,
  filter: PhotoUsageFilter,
): LibraryImage[] {
  const search = query.trim().toLocaleLowerCase();
  return library.filter((photo) => {
    const hasUse = usage.has(photo.src);
    if ((filter === 'used' && !hasUse) || (filter === 'unused' && hasUse)) return false;
    return !search || Boolean(photo.name?.toLocaleLowerCase().includes(search));
  });
}
