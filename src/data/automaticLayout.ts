import { createSpread, layoutFromTemplate, type AlbumSpread } from './album';
import { createDocument } from './document';
import { fitPlacement } from './geometry';
import type { LibraryImage, Template } from './types';

export interface PlannedPage {
  spread: AlbumSpread;
  photos: LibraryImage[];
}

interface LayoutChoice {
  template: Template;
  count: number;
  pages: number;
  emptySlots: number;
}

export function planAlbumLayout(
  photos: LibraryImage[],
  templates: Template[],
  maximumPerPage: number,
): PlannedPage[] {
  if (!Number.isInteger(maximumPerPage) || maximumPerPage < 1) {
    throw new RangeError('Maximum photos per page must be a positive integer');
  }
  if (new Set(photos.map((photo) => photo.id)).size !== photos.length) {
    throw new Error('The selected photos must be unique');
  }
  const eligible = templates.filter(({ slots }) => slots.length > 0 && slots.length <= maximumPerPage)
    .sort((a, b) => b.slots.length - a.slots.length);
  if (photos.length === 0 || eligible.length === 0) return [];

  const choices: LayoutChoice[] = [];
  for (let remaining = 1; remaining <= photos.length; remaining++) {
    let best: LayoutChoice | undefined;
    for (const template of eligible) {
      const count = Math.min(remaining, template.slots.length);
      const follow = choices[remaining - count - 1];
      const candidate = {
        template,
        count,
        pages: 1 + (follow?.pages ?? 0),
        emptySlots: template.slots.length - count + (follow?.emptySlots ?? 0),
      };
      if (!best || candidate.pages < best.pages ||
          (candidate.pages === best.pages && candidate.emptySlots < best.emptySlots)) best = candidate;
    }
    if (!best) throw new Error('No layout covers the selected photos');
    choices.push(best);
  }

  const plan: PlannedPage[] = [];
  let index = 0;
  while (index < photos.length) {
    const { template, count } = choices[photos.length - index - 1];
    const pagePhotos = photos.slice(index, index + count);
    const spread = createSpread(createDocument(template.canvas));
    const document = layoutFromTemplate(spread, 'spread', template);
    let photoIndex = 0;
    document.layers = document.layers.map((layer) => {
      if (layer.text) return layer;
      const photo = pagePhotos[photoIndex++];
      if (!photo) return layer;
      return {
        ...layer,
        name: photo.name ?? layer.name,
        imageSrc: photo.src,
        imageW: photo.w,
        imageH: photo.h,
        placement: fitPlacement(photo.w, photo.h, layer.frame.w, layer.frame.h, 'cover'),
      };
    });
    plan.push({ spread: { ...spread, document }, photos: pagePhotos });
    index += count;
  }
  return plan;
}
