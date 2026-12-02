import { describe, expect, it } from 'vitest';
import { planAlbumLayout } from './automaticLayout';
import { createDocument } from './document';
import { builtInTemplates } from './template';
import { selectDocument, undo, useEditorStore } from '@/state/editorStore';

const resources = [
  ['drawable-land-mdpi', 480, 320],
  ['drawable-port-mdpi', 320, 480],
  ['drawable-land-hdpi', 800, 480],
  ['drawable-port-hdpi', 480, 800],
  ['drawable-land-xhdpi', 1280, 720],
  ['drawable-port-xhdpi', 720, 1280],
  ['drawable-land-xxhdpi', 1600, 960],
] as const;
const photos = resources.map(([folder, w, h]) => ({
  id: folder, src: `/android/app/src/main/res/${folder}/splash.png`, w, h, name: 'splash.png',
}));
const templates = builtInTemplates();

describe('automatic album layout', () => {
  it('lays seven selected images in order into pages of three, three and one', () => {
    const chosen = [...photos].reverse();
    const plan = planAlbumLayout(chosen, [templates[0], templates[2]], 3);
    expect(plan.map((page) => page.photos.length)).toEqual([3, 3, 1]);
    expect(plan.flatMap((page) => page.photos)).toEqual(chosen);
    expect(plan.flatMap((page) => page.spread.document.layers.map((layer) => layer.imageSrc)))
      .toEqual(chosen.map((photo) => photo.src));
  });

  it('chooses fewer empty slots when the page count is the same', () => {
    const plan = planAlbumLayout(photos.slice(0, 6), [templates[2], templates[3]], 4);
    expect(plan.map((page) => page.spread.document.layers.length)).toEqual([3, 3]);
  });

  it('fills the photo frames and preserves editable title slots from custom templates', () => {
    const template = {
      ...templates[0],
      textSlots: [{
        frame: { x: 50, y: 75, w: 250, h: 100 },
        order: 0, rotation: 0, opacity: 1,
        style: { role: 'title' as const, color: '#141414', fontSizePt: 24 },
      }],
    };
    const [page] = planAlbumLayout(photos.slice(0, 1), [template], 1);
    const [title, image] = page.spread.document.layers;
    expect(title.text?.role).toBe('title');
    expect(title.imageSrc).toBe('');
    expect(image.imageSrc).toBe(photos[0].src);
  });

  it('keeps generated pages editable and appends them as a single undoable action', () => {
    const editor = useEditorStore.getState;
    editor().loadDocument(createDocument());
    editor().addPhoto(photos[0].src, photos[0].w, photos[0].h);
    const existing = editor().album;
    const plan = planAlbumLayout(photos, [templates[0], templates[2]], 3);
    editor().appendSpreads(plan.map((page) => page.spread), true);
    expect(editor().album.spreads[0]).toBe(existing.spreads[0]);
    expect(editor().album.spreads).toHaveLength(4);
    const layerId = selectDocument(editor()).layers[0].id;
    const replaced = photos[6];
    editor().fillSlot(layerId, replaced.src, replaced.w, replaced.h);
    expect(selectDocument(editor()).layers[0].imageSrc).toBe(replaced.src);
    undo();
    undo();
    expect(editor().album).toBe(existing);

    editor().loadDocument(createDocument());
    editor().appendSpreads(plan.map((page) => page.spread), true);
    expect(editor().album.spreads).toHaveLength(3);
    undo();
    expect(editor().album.spreads).toHaveLength(1);
  });
});
