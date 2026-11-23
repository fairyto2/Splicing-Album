import { v4 as uuid } from 'uuid';
import { createDocument, maxZIndex, readDocument } from './document';
import { canvasDesignSize, mmToPx } from './geometry';
import { templateFromDocument } from './template';
import type { Document, Layer, Rect, Template } from './types';

const ALBUM_VERSION = 1;

export type PageCount = 1 | 2;
export type SpreadView = 'spread' | 'left' | 'right';

export interface AlbumSpread {
  id: string;
  pageCount: PageCount;
  document: Document;
}

export interface Album {
  version: typeof ALBUM_VERSION;
  spreads: AlbumSpread[];
}

export interface AlbumPage {
  number: number;
  spread: AlbumSpread;
  side: 'single' | 'left' | 'right';
  offsetMM: number;
  widthMM: number;
}

export function createSpread(document: Document, pageCount: PageCount = 1): AlbumSpread {
  return { id: uuid(), document, pageCount };
}

export function createAlbum(document: Document = createDocument()): Album {
  return { version: ALBUM_VERSION, spreads: [createSpread(document)] };
}

export function serializeAlbum(album: Album): string {
  return JSON.stringify(album, null, 2);
}

export function parseAlbum(json: string): Album {
  return readAlbum(JSON.parse(json));
}

export function readAlbum(value: unknown): Album {
  if (!value || typeof value !== 'object' || !('spreads' in value)) {
    return createAlbum(readDocument(value));
  }
  if (!('version' in value) || value.version !== ALBUM_VERSION ||
      !Array.isArray(value.spreads) || value.spreads.length === 0) {
    throw new Error('Invalid album version or page list');
  }

  const spreadIds = new Set<string>();
  const spreads = value.spreads.map((item: unknown): AlbumSpread => {
    if (!item || typeof item !== 'object' || !('id' in item) || typeof item.id !== 'string' ||
        !item.id || spreadIds.has(item.id) || !('document' in item) ||
        !('pageCount' in item) || (item.pageCount !== 1 && item.pageCount !== 2)) {
      throw new Error('Invalid album spread');
    }
    spreadIds.add(item.id);
    const document = readDocument(item.document);
    const { widthMM, heightMM, dpi, bleedMM } = document.canvas;
    if (![widthMM, heightMM, dpi].every((n) => Number.isFinite(n) && n > 0) ||
        !Number.isFinite(bleedMM) || bleedMM < 0) {
      throw new Error('Invalid album page dimensions');
    }
    return { id: item.id, pageCount: item.pageCount, document };
  });
  return { version: ALBUM_VERSION, spreads };
}

export function albumPages(album: Album): AlbumPage[] {
  const pages: AlbumPage[] = [];
  for (const spread of album.spreads) {
    const widthMM = spread.document.canvas.widthMM / spread.pageCount;
    pages.push({
      number: pages.length + 1, spread, side: spread.pageCount === 2 ? 'left' : 'single',
      offsetMM: 0, widthMM,
    });
    if (spread.pageCount === 2) {
      pages.push({ number: pages.length + 1, spread, side: 'right', offsetMM: widthMM, widthMM });
    }
  }
  return pages;
}

export function pagesForLayer(pages: AlbumPage[], layer: Layer, includeBleed = false): number[] {
  const { dpi, bleedMM } = pages[0].spread.document.canvas;
  const bleed = includeBleed ? bleedMM : 0;
  const { x, w, h } = layer.frame;
  const angle = layer.rotation * Math.PI / 180;
  const center = x + w / 2;
  const halfWidth = (Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle))) / 2;
  const hits = pages.filter((page) =>
    center + halfWidth > mmToPx(page.offsetMM - bleed, dpi) &&
    center - halfWidth < mmToPx(page.offsetMM + page.widthMM + bleed, dpi));
  if (hits.length) return hits.map(({ number }) => number);
  const last = pages[pages.length - 1];
  return [center >= mmToPx(last.offsetMM, dpi) ? last.number : pages[0].number];
}

export function spreadViewBounds(spread: AlbumSpread, view: SpreadView): Rect {
  const { canvas } = spread.document;
  const width = mmToPx(canvas.widthMM, canvas.dpi);
  const height = mmToPx(canvas.heightMM, canvas.dpi);
  if (spread.pageCount === 1 || view === 'spread') {
    return { x: 0, y: 0, w: width, h: height };
  }
  return { x: view === 'right' ? width / 2 : 0, y: 0, w: width / 2, h: height };
}

function layerOnSide(layer: Layer, seam: number, side: 'left' | 'right'): boolean {
  const { x, w, h } = layer.frame;
  const angle = layer.rotation * Math.PI / 180;
  const halfWidth = (Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle))) / 2;
  const center = x + w / 2;
  return side === 'left' ? center + halfWidth <= seam : center - halfWidth >= seam;
}

export function layersOutsideView(spread: AlbumSpread, view: SpreadView): Layer[] {
  if (spread.pageCount === 1 || view === 'spread') return [];
  const seam = spreadViewBounds(spread, 'right').x;
  return spread.document.layers.filter((layer) => !layerOnSide(layer, seam, view));
}

export function layoutFromTemplate(spread: AlbumSpread, view: SpreadView, template: Template): Document {
  const doc = spread.document;
  const retained = layersOutsideView(spread, view);
  const maximumZ = maxZIndex(retained);
  const bounds = spreadViewBounds(spread, view);
  const templateSize = canvasDesignSize(template.canvas);
  const scale = spread.pageCount === 1 ? 1 : Math.min(bounds.w / templateSize.w, bounds.h / templateSize.h);
  const x = spread.pageCount === 1 ? 0 : bounds.x + (bounds.w - templateSize.w * scale) / 2;
  const y = spread.pageCount === 1 ? 0 : (bounds.h - templateSize.h * scale) / 2;
  const placeFrame = (frame: Rect): Rect => ({
    x: x + frame.x * scale, y: y + frame.y * scale, w: frame.w * scale, h: frame.h * scale,
  });
  const slots = template.slots.map((frame, index): Layer => ({
    id: uuid(),
    name: `Slot ${index + 1}`,
    imageSrc: '',
    imageW: 0,
    imageH: 0,
    frame: placeFrame(frame),
    rotation: 0,
    placement: { x: 0, y: 0, scale: 1 },
    opacity: 1,
    zIndex: 0,
    fit: 'cover',
  }));
  const textSlots = [...(template.textSlots ?? [])].sort((a, b) => a.order - b.order);
  const fontScale = spread.pageCount === 1 ? 1 : scale * template.canvas.dpi / doc.canvas.dpi;
  for (const { frame, order, rotation, opacity, style } of textSlots) {
    slots.splice(order, 0, {
      id: uuid(), name: style.role === 'title' ? 'Title' : 'Caption',
      imageSrc: '', imageW: 0, imageH: 0, fit: 'cover',
      placement: { x: 0, y: 0, scale: 1 },
      frame: placeFrame(frame), rotation, opacity, zIndex: 0,
      text: { ...style, fontSizePt: style.fontSizePt * fontScale, value: '' },
    });
  }
  return {
    ...doc,
    canvas: spread.pageCount === 1 ? { ...template.canvas } : doc.canvas,
    layers: [...retained, ...slots.map((layer, index) => ({ ...layer, zIndex: maximumZ + index + 1 }))],
    frameLocked: true,
  };
}

export function templateFromSpreadView(spread: AlbumSpread, view: SpreadView, name: string): Template {
  const bounds = spreadViewBounds(spread, view);
  const retained = new Set(layersOutsideView(spread, view));
  const { canvas, layers } = spread.document;
  return templateFromDocument({
    ...spread.document,
    canvas: {
      ...canvas,
      widthMM: view === 'spread' || spread.pageCount === 1 ? canvas.widthMM : canvas.widthMM / 2,
    },
    layers: layers.filter((layer) => !retained.has(layer))
      .map((layer) => ({ ...layer, frame: { ...layer.frame, x: layer.frame.x - bounds.x } })),
  }, name);
}
