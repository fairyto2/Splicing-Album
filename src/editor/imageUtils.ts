import { registerProjectPhoto, releaseProjectPhoto } from '@/lib/projectPhotos';

export async function fileToImageInfo(
  file: File,
): Promise<{ src: string; w: number; h: number; name: string }> {
  if (!file.type.startsWith('image/')) throw new Error('Select an image file');
  // Materialize content-provider files while the picker grants access to their bytes.
  const original = new Blob([await file.arrayBuffer()], { type: file.type });
  const src = registerProjectPhoto(original);
  try {
    const { w, h } = await naturalSize(src);
    return { src, w, h, name: file.name };
  } catch (e) {
    releaseProjectPhoto(src);
    throw e;
  }
}

export function naturalSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('Failed to read image dimensions'));
    img.src = src;
  });
}
