import { useEffect, useRef } from 'react';
import type { Document } from '@/data/types';
import { decodeImage } from '@/lib/imageCache';
import { renderDocumentToCanvas, type LoadedImages } from '@/export/render';

export function SpreadThumbnail({ doc, large = false }: { doc: Document; large?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { widthMM, heightMM } = doc.canvas;
  const aspect = widthMM / heightMM;
  const resolution = large ? 380 : 160;

  useEffect(() => {
    const target = ref.current;
    if (!target || !Number.isFinite(aspect) || aspect <= 0) return;
    let active = true;

    const prepare = async () => {
      const photos = doc.layers.filter((layer) => layer.imageSrc);
      const [background, ...loaded] = await Promise.allSettled([
        doc.background?.kind === 'image' ? decodeImage(doc.background.imageSrc) : Promise.resolve(undefined),
        ...photos.map((layer) => decodeImage(layer.imageSrc)),
      ]);
      if (!active) return;

      const images: LoadedImages = {};
      for (const [index, image] of loaded.entries()) {
        if (image.status === 'fulfilled') images[photos[index].id] = image.value;
      }
      const dpi = (25.4 * resolution) / Math.max(widthMM, heightMM);
      const thumbnail = renderDocumentToCanvas(doc, images, dpi, {
        preview: true, includeBleed: false,
        backgroundImage: background.status === 'fulfilled' ? background.value : undefined,
      });
      target.width = thumbnail.width;
      target.height = thumbnail.height;
      target.getContext('2d')?.drawImage(thumbnail, 0, 0);
    };

    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void prepare();
    });
    observer.observe(target);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [doc, aspect, widthMM, heightMM, resolution]);

  const width = Math.min(large ? 224 : 88, (large ? 140 : 43) * aspect);
  const height = width / aspect;
  return (
    <canvas ref={ref} className="spread-thumbnail" style={{ width, height }}
      data-transparent={doc.background?.kind === 'transparent' ? '' : undefined} aria-hidden="true" />
  );
}
