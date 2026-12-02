import { describe, expect, it } from 'vitest';
import { createAlbum, createSpread, layoutFromTemplate } from '@/data/album';
import { createDocument } from '@/data/document';
import { fitPlacement } from '@/data/geometry';
import { defaultTextContent } from '@/data/text';
import { TEMPLATE_VERSION } from '@/data/types';
import { effectivePhotoPpi, preflightAlbum } from './preflight';

const canvas = { widthMM: 304.8, heightMM: 152.4, dpi: 300, bleedMM: 0 };
const spread = createSpread(createDocument(canvas), 2);
const slot = { x: 0, y: 100, w: 1800, h: 1200 };
const doc = layoutFromTemplate(spread, 'spread', {
  version: TEMPLATE_VERSION,
  name: 'Two pages',
  canvas,
  slots: [slot, { ...slot, x: 1800 }, { ...slot, x: 1200 }],
});

describe('print preflight', () => {
  it('measures cropped source pixels against the physical photo size', () => {
    const layer = {
      ...doc.layers[0],
      frame: slot,
      imageW: 1600,
      imageH: 800,
      placement: fitPlacement(1600, 800, slot.w, slot.h, 'cover'),
    };
    expect(layer.imageW).toBeGreaterThan(slot.w / layer.placement.scale);
    expect(slot.w / layer.placement.scale).toBe(1200);
    expect(effectivePhotoPpi(canvas, layer)).toBe(200);
    expect(effectivePhotoPpi(canvas, {
      ...layer, placement: { ...layer.placement, scale: layer.placement.scale * 2 },
    })).toBe(100);
  });

  it('attributes left, right and crossing frames to the correct physical pages', async () => {
    const single = createAlbum();
    const double = { ...spread, document: doc };
    const album = { ...single, spreads: [...single.spreads, double] };
    const result = await preflightAlbum(album, { minimumPpi: 300, spreadId: spread.id });
    expect(result.findings.map(({ kind, pageNumbers }) => [kind, pageNumbers]))
      .toEqual([['empty', [2]], ['empty', [3]], ['empty', [2, 3]]]);
    expect([...result.imagesBySpread.keys()]).toEqual([spread.id]);
  });

  it('accepts a deliberately blank page with no photo frames', async () => {
    const result = await preflightAlbum(createAlbum(), { minimumPpi: 300 });
    expect(result.findings).toEqual([]);
  });

  it('reports an unreadable page background on both pages of its spread', async () => {
    const double = createSpread({
      ...createDocument(canvas),
      background: { kind: 'image', imageSrc: 'data:image/png,invalid', blurMM: 3, name: 'background.png' },
    }, 2);
    const result = await preflightAlbum({ ...createAlbum(), spreads: [double] }, { minimumPpi: 300 });
    expect(result.findings).toEqual([{
      kind: 'missing', spreadId: double.id, pageNumbers: [1, 2], layerName: 'background.png',
    }]);
    expect(result.backgroundsBySpread.has(double.id)).toBe(false);
  });

  it('treats editable title slots as text during print checks', async () => {
    const album = createAlbum({
      ...doc,
      layers: [{ ...doc.layers[0], text: defaultTextContent('title') }],
    });
    const result = await preflightAlbum(album, { minimumPpi: 300 });
    expect(result.findings).toEqual([]);
  });
});
