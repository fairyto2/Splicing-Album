import { v4 as uuid } from 'uuid';
import { discardCachedImage } from './imageCache';

interface ProjectPhoto {
  id: string;
  file: Blob;
}

const originals = new Map<string, ProjectPhoto>();

export function registerProjectPhoto(file: Blob, id = uuid()): string {
  const src = URL.createObjectURL(file);
  originals.set(src, { id, file });
  return src;
}

export function getProjectPhoto(src: string): ProjectPhoto | undefined {
  return originals.get(src);
}

export function releaseProjectPhoto(src: string): void {
  if (!originals.delete(src)) return;
  discardCachedImage(src);
  URL.revokeObjectURL(src);
}

export function isMissingProjectPhoto(src: string): boolean {
  return Boolean(src && !src.startsWith('data:') && !originals.has(src));
}
