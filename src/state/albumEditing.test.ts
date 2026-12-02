import { beforeEach, describe, expect, it } from 'vitest';
import { albumPages, createSpread, parseAlbum, serializeAlbum, spreadViewBounds } from '@/data/album';
import { createDocument, serializeDocument } from '@/data/document';
import { builtInTemplates } from '@/data/template';
import { selectActiveSpread, selectDocument, undo, redo, useEditorStore } from './editorStore';

const editor = useEditorStore.getState;
const album = () => editor().album;
const active = () => selectActiveSpread(editor());
const doc = () => selectDocument(editor());

beforeEach(() => {
  editor().loadDocument(createDocument({ widthMM: 200, heightMM: 200, dpi: 254, bleedMM: 3 }));
  useEditorStore.temporal.getState().clear();
});

describe('album editing', () => {
  it('retains a background-only page when appending generated pages', () => {
    editor().loadDocument({ ...doc(), background: { kind: 'transparent' } });
    const first = active();
    const generated = createSpread(createDocument());
    editor().appendSpreads([generated], true);
    expect(album().spreads).toEqual([first, generated]);
    undo();
    expect(album().spreads).toEqual([first]);
  });

  it('adds, duplicates, moves and deletes pages as separate undoable edits', () => {
    const first = active().id;
    editor().addSpread(1);
    const second = active().id;
    editor().addSlot();
    editor().duplicateSpread(second);
    const copy = active().id;
    expect(doc().layers[0].id).not.toBe(album().spreads[1].document.layers[0].id);
    editor().moveSpread(copy, 0);
    expect(album().spreads.map(({ id }) => id)).toEqual([copy, first, second]);
    expect(parseAlbum(serializeAlbum(album()))).toEqual(album());
    editor().removeSpread(first);
    expect(album().spreads.map(({ id }) => id)).toEqual([copy, second]);
    undo();
    expect(album().spreads.map(({ id }) => id)).toEqual([copy, first, second]);
    undo();
    expect(album().spreads.map(({ id }) => id)).toEqual([first, second, copy]);
    undo();
    expect(album().spreads.map(({ id }) => id)).toEqual([first, second]);
    redo();
    expect(album().spreads.map(({ id }) => id)).toEqual([first, second, copy]);
  });

  it('keeps one frame across two neighboring pages and reorders them together', () => {
    const single = active().id;
    editor().addSpread(2);
    const pair = active().id;
    editor().addSlot();
    const [frame] = doc().layers;
    expect(frame.frame.x).toBeLessThan(2000);
    expect(frame.frame.x + frame.frame.w).toBeGreaterThan(2000);
    expect(albumPages(album()).map(({ number, side, offsetMM }) => [number, side, offsetMM]))
      .toEqual([[1, 'single', 0], [2, 'left', 0], [3, 'right', 200]]);
    editor().setSpreadView('right');
    expect(spreadViewBounds(active(), editor().spreadView)).toEqual({ x: 2000, y: 0, w: 2000, h: 2000 });
    editor().moveSpread(pair, 0);
    expect(albumPages(album()).map(({ spread }) => spread.id)).toEqual([pair, pair, single]);
    expect(active().document.layers).toEqual([frame]);
  });

  it('migrates single-page files and applies a template to only the active page', () => {
    const legacy = serializeDocument(doc());
    const old = parseAlbum(legacy);
    expect(old.spreads[0].pageCount).toBe(1);
    expect(old.spreads[0].document).toEqual(doc());
    editor().addSlot();
    const first = active();
    editor().addSpread(1);
    editor().applyTemplate(builtInTemplates()[1]);
    expect(album().spreads[0]).toBe(first);
    expect(doc().layers).toHaveLength(2);
  });

  it('preserves the other half and shared frames when templating one side', () => {
    editor().addSpread(2);
    editor().addSlot();
    const shared = doc().layers[0];
    editor().setSpreadView('left');
    editor().addSlot();
    const left = doc().layers[1];
    editor().setSpreadView('right');
    editor().addSlot();
    const right = doc().layers[2];
    editor().applyTemplate(builtInTemplates()[0]);
    expect(doc().layers).toHaveLength(3);
    expect(doc().layers).toContain(shared);
    expect(doc().layers).toContain(left);
    expect(doc().layers).not.toContain(right);
    expect(doc().layers[2].frame.x).toBeGreaterThan(2000);
  });

  it('navigates through thumbnails and views without consuming undo steps', () => {
    const first = active().id;
    editor().addSpread(2);
    const pair = active().id;
    editor().setSpreadView('right');
    editor().selectSpread(first);
    editor().selectSpread(pair);
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(1);
    undo();
    expect(active().id).toBe(first);
  });
});
