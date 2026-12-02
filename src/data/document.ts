import type { CanvasSpec, Document, Layer } from './types';
import { DOCUMENT_VERSION } from './types';
import { isTextContent } from './text';

/** Default physical canvas: A4 landscape @ 300 DPI with a 3 mm bleed. */
export const DEFAULT_CANVAS: CanvasSpec = {
  widthMM: 297,
  heightMM: 210,
  dpi: 300,
  bleedMM: 3,
};

export function defaultCanvas(overrides: Partial<CanvasSpec> = {}): CanvasSpec {
  return { ...DEFAULT_CANVAS, ...overrides };
}

export function createDocument(canvas: CanvasSpec = defaultCanvas()): Document {
  return { version: DOCUMENT_VERSION, canvas: { ...canvas }, layers: [], frameLocked: false };
}

export function serializeDocument(doc: Document): string {
  return JSON.stringify(doc, null, 2);
}

export function parseDocument(json: string): Document {
  return readDocument(JSON.parse(json));
}

export function readDocument(value: unknown): Document {
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== DOCUMENT_VERSION) {
    const version = value && typeof value === 'object' && 'version' in value ? value.version : undefined;
    throw new Error(`Unsupported document version: ${version}`);
  }
  if (!('canvas' in value) || !value.canvas || !('layers' in value) || !Array.isArray(value.layers)) {
    throw new Error('Invalid document: missing canvas or layers');
  }
  for (const layer of value.layers) {
    if (!layer || typeof layer.imageSrc !== 'string') throw new Error('Invalid document: missing layer image source');
    if (layer.text !== undefined && (!isTextContent(layer.text) || layer.imageSrc !== '')) {
      throw new Error('Invalid text layer');
    }
  }
  return {
    ...value,
    layers: value.layers.map((layer) => ({ ...layer, rotation: Number.isFinite(layer.rotation) ? layer.rotation : 0 })),
    frameLocked: 'frameLocked' in value && value.frameLocked === true,
  } as Document;
}

/** Highest zIndex currently in use (0 for an empty document). */
export function maxZIndex(layers: Layer[]): number {
  return layers.reduce((max, layer) => Math.max(max, layer.zIndex), 0);
}
