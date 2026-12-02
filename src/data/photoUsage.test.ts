import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import { filterLibrary, indexPhotoUses } from './photoUsage';
import { selectDocument, undo, useEditorStore } from '@/state/editorStore';

const library = [
  { id: 'left', name: 'splash.png', src: '/android/app/src/main/res/drawable-land-mdpi/splash.png', w: 480, h: 320 },
  { id: 'right', name: 'splash.png', src: '/android/app/src/main/res/drawable-port-mdpi/splash.png', w: 320, h: 480 },
];

describe('photo usage in an album', () => {
  it('counts by source, navigates to frames, and follows replacement and page history', () => {
    const editor = useEditorStore.getState;
    editor().loadDocument(createDocument());
    useEditorStore.temporal.getState().clear();
    const currentUsage = () => indexPhotoUses(editor().album);

    editor().addPhoto(library[0].src, library[0].w, library[0].h);
    const first = editor().activeSpreadId;
    editor().addSpread(2);
    const double = editor().activeSpreadId;
    editor().addPhoto(library[0].src, library[0].w, library[0].h);
    const crossingLayer = selectDocument(editor()).layers[0];
    expect(currentUsage().get(library[0].src)?.map((use) => use.pageNumbers)).toEqual([[1], [2, 3]]);
    expect(filterLibrary(library, currentUsage(), 'SPLASH', 'used')).toEqual([library[0]]);
    expect(filterLibrary(library, currentUsage(), 'splash', 'unused')).toEqual([library[1]]);

    editor().selectSpread(double, crossingLayer.id);
    expect(editor().activeSpreadId).toBe(double);
    expect(editor().selectedLayerId).toBe(crossingLayer.id);
    editor().fillSlot(crossingLayer.id, library[1].src, library[1].w, library[1].h);
    expect(currentUsage().get(library[0].src)).toHaveLength(1);
    expect(currentUsage().get(library[1].src)).toHaveLength(1);
    editor().removeSpread(first);
    expect(currentUsage().has(library[0].src)).toBe(false);
    expect(currentUsage().get(library[1].src)?.[0].pageNumbers).toEqual([1, 2]);
    undo();
    undo();
    expect(currentUsage().get(library[0].src)).toHaveLength(2);
    expect(currentUsage().has(library[1].src)).toBe(false);
  });
});
