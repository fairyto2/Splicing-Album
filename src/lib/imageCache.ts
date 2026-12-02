import { useEffect, useMemo, useReducer } from 'react';

/**
 * Global cache of decoded HTMLImageElements keyed by source (object URL / data
 * URL). Shared by the editor (for display) and the export pipeline (which needs
 * real image elements to composite). Keeping it outside React state avoids
 * re-decoding and keeps photo identity stable across renders.
 */

const cache = new Map<string, HTMLImageElement>();
const listeners = new Map<string, Set<() => void>>();

function load(src: string): HTMLImageElement {
  const cached = cache.get(src);
  if (cached) return cached;
  const img = new Image();
  img.decoding = 'async';
  const notify = () => {
    listeners.get(src)?.forEach((fn) => fn());
  };
  img.onload = notify;
  img.onerror = notify;
  img.src = src;
  cache.set(src, img);
  return img;
}

export async function decodeImage(src: string): Promise<HTMLImageElement> {
  const img = load(src);
  await img.decode();
  return img;
}

export function getCachedImage(src: string): HTMLImageElement | undefined {
  const img = cache.get(src);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return undefined;
}

export function discardCachedImage(src: string): void {
  cache.delete(src);
}

export function useUnreadableImage(src: string): boolean {
  useImage(src);
  const img = cache.get(src);
  return Boolean(img?.complete && img.naturalWidth === 0);
}

/** React hook: returns the decoded image for `src`, or undefined until loaded. */
export function useImage(src: string): HTMLImageElement | undefined {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => src ? subscribeImage(src, force) : undefined, [src, force]);
  return getCachedImage(src);
}

function subscribeImage(src: string, onChange: () => void): () => void {
  const set = listeners.get(src) ?? new Set<() => void>();
  set.add(onChange);
  listeners.set(src, set);
  load(src);
  return () => {
    set.delete(onChange);
    if (!set.size && listeners.get(src) === set) listeners.delete(src);
  };
}

export function useImages(sources: readonly string[]): ReadonlyMap<string, HTMLImageElement> {
  const [revision, update] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const stop = sources.map((src) => subscribeImage(src, update));
    // Include any image that finished loading between rendering and subscribing.
    if (sources.some(getCachedImage)) update();
    return () => stop.forEach((unsubscribe) => unsubscribe());
  }, [sources, update]);
  return useMemo(() => {
    const decoded = new Map<string, HTMLImageElement>();
    for (const src of sources) {
      const image = getCachedImage(src);
      if (image) decoded.set(src, image);
    }
    return decoded;
  }, [sources, revision]);
}

/** Snapshot of all currently-decoded images, keyed by source. */
export function getLoadedImagesBySrc(): Map<string, HTMLImageElement> {
  const out = new Map<string, HTMLImageElement>();
  for (const [src, img] of cache) {
    if (img.complete && img.naturalWidth > 0) out.set(src, img);
  }
  return out;
}
