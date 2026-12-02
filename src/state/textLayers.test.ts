import { beforeEach, describe, expect, it } from 'vitest';
import { createAlbum, layoutFromTemplate, parseAlbum, serializeAlbum, templateFromSpreadView } from '@/data/album';
import { parseTemplate, serializeTemplate } from '@/data/template';
import { selectActiveSpread, selectDocument, undo, useEditorStore } from './editorStore';

const editor = () => useEditorStore.getState();

beforeEach(() => {
  editor().loadAlbum(createAlbum());
  useEditorStore.temporal.getState().clear();
});

describe('editable photo book text', () => {
  it('keeps a title and independent captions editable across album saves', () => {
    editor().addText('title');
    const titleId = editor().selectedLayerId!;
    editor().setLayerText(titleId, { value: '成都旅行 Travel', color: '#123456', fontSizePt: 28 });
    editor().addText('caption');
    const firstCaptionId = editor().selectedLayerId!;
    editor().setLayerText(firstCaptionId, { value: '青城山' });
    editor().addText('caption');
    const secondCaptionId = editor().selectedLayerId!;
    editor().setLayerText(secondCaptionId, { value: 'Dujiangyan' });
    const frame = { x: 130, y: 250, w: 500, h: 200 };
    editor().updateLayerFrame(firstCaptionId, frame);

    editor().loadAlbum(parseAlbum(serializeAlbum(editor().album)));
    const layers = selectDocument(editor()).layers;
    expect(layers.map((layer) => layer.text?.value)).toEqual(['成都旅行 Travel', '青城山', 'Dujiangyan']);
    expect(layers[1].frame).toEqual(frame);
    expect(layers[0].text).toEqual({ value: '成都旅行 Travel', role: 'title', color: '#123456', fontSizePt: 28 });

    editor().setLayerText(secondCaptionId, { value: '都江堰 Dujiangyan' });
    expect(selectDocument(editor()).layers[2].text?.value).toBe('都江堰 Dujiangyan');
    undo();
    expect(selectDocument(editor()).layers[2].text?.value).toBe('Dujiangyan');
  });

  it('retains the position and stacking of text fields among photo slots in reusable templates', () => {
    editor().addSlot();
    editor().addText('title');
    const titleId = editor().selectedLayerId!;
    editor().setLayerText(titleId, { value: '行程排版', color: '#8b2255', fontSizePt: 36 });
    editor().setLayerOpacity(titleId, 0.75);
    editor().setLayerRotation(titleId, -12);
    editor().addSlot();
    const spread = selectActiveSpread(editor());
    const saved = parseTemplate(serializeTemplate(templateFromSpreadView(spread, 'spread', 'Trip')));
    const reapplied = layoutFromTemplate(spread, 'spread', saved);

    expect(reapplied.layers.map((layer) => layer.zIndex)).toEqual([1, 2, 3]);
    expect(reapplied.layers.map((layer) => layer.frame)).toEqual(spread.document.layers.map((layer) => layer.frame));
    expect(reapplied.layers[1]).toMatchObject({
      rotation: -12, opacity: 0.75, text: { role: 'title', value: '', color: '#8b2255', fontSizePt: 36 },
    });
    expect(reapplied.layers[0].text).toBeUndefined();
    expect(reapplied.layers[2].text).toBeUndefined();

    editor().applyTemplate(saved);
    const text = selectDocument(editor()).layers[1];
    editor().setLayerText(text.id, { value: '下一次旅行' });
    expect(selectDocument(editor()).layers[1].text?.value).toBe('下一次旅行');
  });
});
