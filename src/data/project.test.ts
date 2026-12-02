// @vitest-environment node

import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { getProjectPhoto, isMissingProjectPhoto, registerProjectPhoto, releaseProjectPhoto } from '@/lib/projectPhotos';
import { decodeProjectFile, encodeProjectFile, PROJECT_FILE_NAME } from '@/platform/projectFile';
import { createAlbum, createSpread } from './album';
import { createDocument, serializeDocument } from './document';
import { albumProjectCodec, documentProjectCodec, snapshotProject } from './project';
import type { Layer } from './types';

function photoLayer(src: string): Layer {
  return {
    id: 'cover', name: 'Cover', imageSrc: src, imageW: 72, imageH: 72,
    frame: { x: 15, y: 30, w: 100, h: 140 }, rotation: 30,
    placement: { x: -30, y: -10, scale: 4 }, opacity: 0.75, zIndex: 1, fit: 'cover',
  };
}

describe('portable project files', () => {
  it('round-trips actual image bytes once per asset and preserves crop and library filename', async () => {
    const appIcon = new File(
      [await readFile(new URL('../../android/app/src/main/res/mipmap-hdpi/ic_launcher.png', import.meta.url))],
      'ic_launcher.png', { type: 'image/png' },
    );
    const splash = new File(
      [await readFile(new URL('../../android/app/src/main/res/drawable-port-hdpi/splash.png', import.meta.url))],
      'splash.png', { type: 'image/png' },
    );
    const coverSource = registerProjectPhoto(appIcon);
    const unusedSource = registerProjectPhoto(splash);
    const cover = photoLayer(coverSource);
    const document = { ...createDocument(), layers: [cover] };
    const library = [
      { id: 'cover-original', src: coverSource, w: 72, h: 72, name: appIcon.name },
      { id: 'remaining', src: unusedSource, w: 480, h: 800, name: splash.name },
    ];

    const archive = await encodeProjectFile({ document, library }, documentProjectCodec);
    releaseProjectPhoto(coverSource);
    releaseProjectPhoto(unusedSource);
    const restored = await decodeProjectFile(new File([new Uint8Array(archive)], PROJECT_FILE_NAME), documentProjectCodec);
    const [restoredCover, restoredUnused] = restored.library;
    expect(restoredCover.src).not.toBe(coverSource);
    expect(restored.document.layers).toEqual([{ ...cover, imageSrc: restoredCover.src }]);
    expect(restoredUnused.name).toBe(splash.name);
    expect(await getProjectPhoto(restoredCover.src)?.file.arrayBuffer()).toEqual(await appIcon.arrayBuffer());
    expect(await getProjectPhoto(restoredUnused.src)?.file.arrayBuffer()).toEqual(await splash.arrayBuffer());
    releaseProjectPhoto(restoredCover.src);
    releaseProjectPhoto(restoredUnused.src);
  });

  it('keeps the frame and crop of a legacy document with an expired photo URL', async () => {
    const photo = new Blob([await readFile(new URL('../../android/app/src/main/res/mipmap-hdpi/ic_launcher.png', import.meta.url))], {
      type: 'image/png',
    });
    const source = registerProjectPhoto(photo);
    const layer = photoLayer(source);
    const file = new File([serializeDocument({ ...createDocument(), layers: [layer] })], 'album.json', { type: 'application/json' });
    releaseProjectPhoto(source);

    const restored = await decodeProjectFile(file, documentProjectCodec);
    expect(restored.document.layers).toEqual([layer]);
    expect(restored.library).toEqual([]);
    expect(isMissingProjectPhoto(source)).toBe(true);
  });

  it('stores a background image once across pages and restores its bytes and page background settings', async () => {
    const data = await readFile(new URL('../../android/app/src/main/res/drawable-port-hdpi/splash.png', import.meta.url));
    const src = registerProjectPhoto(new Blob([data], { type: 'image/png' }));
    const background = { kind: 'image', imageSrc: src, blurMM: 7.5, name: 'splash.png' } as const;
    const first = { ...createDocument(), background };
    const album = createAlbum(first);
    album.spreads.push(createSpread({ ...first }), createSpread({
      ...createDocument(), background: { kind: 'transparent' },
    }), createSpread({
      ...createDocument(), layers: [photoLayer(src)], background: { kind: 'photo-fill', blurMM: 5 },
    }));
    const project = { document: album, library: [] };
    expect(snapshotProject(project, albumProjectCodec).manifest.assets).toHaveLength(1);

    const archive = await encodeProjectFile(project, albumProjectCodec);
    releaseProjectPhoto(src);
    const restored = await decodeProjectFile(new File([new Uint8Array(archive)], PROJECT_FILE_NAME), albumProjectCodec);
    const [cover, second, clear, filled] = restored.document.spreads;
    const reloaded = cover.document.background;
    if (reloaded?.kind !== 'image') throw new Error('The page background was not restored');
    expect(reloaded).toEqual({ ...background, imageSrc: reloaded.imageSrc });
    expect(reloaded.imageSrc).not.toBe(src);
    expect(second.document.background).toEqual(reloaded);
    expect(clear.document.background).toEqual({ kind: 'transparent' });
    expect(filled.document.background).toEqual({ kind: 'photo-fill', blurMM: 5 });
    expect(filled.document.layers[0].imageSrc).toBe(reloaded.imageSrc);
    expect(new Uint8Array(await getProjectPhoto(reloaded.imageSrc)!.file.arrayBuffer())).toEqual(new Uint8Array(data));
    releaseProjectPhoto(reloaded.imageSrc);
  });
});
