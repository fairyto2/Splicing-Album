import { getProjectPhoto, registerProjectPhoto } from '@/lib/projectPhotos';
import { readAlbum, type Album } from './album';
import { readDocument } from './document';
import type { Document, LibraryImage } from './types';

const PROJECT_FORMAT = 'splicing-album';
const PROJECT_VERSION = 1;
const ASSET_PREFIX = 'asset:';

export interface ProjectContents<T> {
  document: T;
  library: LibraryImage[];
}

export interface ProjectDocumentCodec<T> {
  parse(value: unknown): T;
  mapPhotoSources(document: T, map: (src: string) => string): T;
}

interface AssetEntry {
  id: string;
  type: string;
  size: number;
}

export interface ProjectManifest<T> extends ProjectContents<T> {
  format: typeof PROJECT_FORMAT;
  version: typeof PROJECT_VERSION;
  assets: AssetEntry[];
}

export interface ProjectSnapshot<T> {
  manifest: ProjectManifest<T>;
  photos: Map<string, Blob>;
}

export function mapDocumentPhotoSources(doc: Document, map: (src: string) => string): Document {
  const mapped = {
    ...doc,
    layers: doc.layers.map((layer) => ({ ...layer, imageSrc: map(layer.imageSrc) })),
  };
  if (doc.background?.kind === 'image') {
    mapped.background = { ...doc.background, imageSrc: map(doc.background.imageSrc) };
  }
  return mapped;
}

export const documentProjectCodec: ProjectDocumentCodec<Document> = {
  parse: readDocument,
  mapPhotoSources: mapDocumentPhotoSources,
};

export const albumProjectCodec: ProjectDocumentCodec<Album> = {
  parse: readAlbum,
  mapPhotoSources: (album, map) => ({
    ...album,
    spreads: album.spreads.map((spread) => ({
      ...spread,
      document: mapDocumentPhotoSources(spread.document, map),
    })),
  }),
};

export function snapshotProject<T>(
  project: ProjectContents<T>,
  codec: ProjectDocumentCodec<T>,
): ProjectSnapshot<T> {
  const photos = new Map<string, Blob>();
  const toReference = (src: string) => {
    const photo = getProjectPhoto(src);
    if (!photo) return src;
    photos.set(photo.id, photo.file);
    return ASSET_PREFIX + photo.id;
  };

  const document = codec.mapPhotoSources(project.document, toReference);
  const library = project.library.map((item) => ({ ...item, src: toReference(item.src) }));
  const assets = Array.from(photos, ([id, file]) => ({ id, type: file.type, size: file.size }));
  return { manifest: { format: PROJECT_FORMAT, version: PROJECT_VERSION, document, library, assets }, photos };
}

export function isAssetId(id: string): boolean {
  return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isAssetEntry(value: unknown): value is AssetEntry {
  return isObject(value) && typeof value.id === 'string' && isAssetId(value.id)
    && typeof value.type === 'string' && value.type.startsWith('image/')
    && typeof value.size === 'number' && Number.isSafeInteger(value.size) && value.size > 0;
}

function isLibraryImage(value: unknown): value is LibraryImage {
  return isObject(value) && typeof value.id === 'string' && typeof value.src === 'string'
    && (value.name === undefined || typeof value.name === 'string')
    && typeof value.w === 'number' && Number.isInteger(value.w) && value.w > 0
    && typeof value.h === 'number' && Number.isInteger(value.h) && value.h > 0;
}

export function parseProjectManifest<T>(value: unknown, codec: ProjectDocumentCodec<T>): ProjectManifest<T> {
  if (!isObject(value) || value.format !== PROJECT_FORMAT || value.version !== PROJECT_VERSION) {
    throw new Error('Unsupported project file version');
  }
  if (!Array.isArray(value.assets) || !value.assets.every(isAssetEntry)
    || new Set(value.assets.map((asset) => asset.id)).size !== value.assets.length) {
    throw new Error('Invalid project asset list');
  }
  if (!Array.isArray(value.library) || !value.library.every(isLibraryImage)) {
    throw new Error('Invalid project library');
  }
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    document: codec.parse(value.document),
    library: value.library,
    assets: value.assets,
  };
}

export function restoreProject<T>(
  manifest: ProjectManifest<T>,
  photos: Map<string, Blob>,
  codec: ProjectDocumentCodec<T>,
  keepAssetIds: boolean,
): ProjectContents<T> {
  const assets = new Map(manifest.assets.map((entry) => [entry.id, entry]));
  for (const { id, type, size } of assets.values()) {
    const file = photos.get(id);
    if (!file || file.size !== size || file.type !== type) {
      throw new Error(`Missing or incomplete project asset: ${id}`);
    }
  }

  const validateSource = (src: string) => {
    if (src.startsWith(ASSET_PREFIX) && !assets.has(src.slice(ASSET_PREFIX.length))) {
      throw new Error(`Undeclared project asset: ${src}`);
    }
    return src;
  };
  codec.mapPhotoSources(manifest.document, validateSource);
  manifest.library.forEach((item) => validateSource(item.src));

  const sources = new Map<string, string>();
  const fromReference = (src: string) => {
    if (!src.startsWith(ASSET_PREFIX)) return src;
    const id = src.slice(ASSET_PREFIX.length);
    const existing = sources.get(id);
    if (existing) return existing;
    const file = photos.get(id)!;
    const url = registerProjectPhoto(file, keepAssetIds ? id : undefined);
    sources.set(id, url);
    return url;
  };
  return {
    document: codec.mapPhotoSources(manifest.document, fromReference),
    library: manifest.library.map((item) => ({ ...item, src: fromReference(item.src) })),
  };
}
