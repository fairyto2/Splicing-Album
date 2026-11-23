import { useState } from 'react';
import { useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import { exportDocument } from '@/export/ExportService';
import type { LoadedImages } from '@/export/render';
import { getLoadedImagesBySrc } from '@/lib/imageCache';
import { saveBytes } from '@/platform';
import { canvasExportSize } from '@/data/geometry';
import { LcmsWasmConverter } from '@/export/lcms';
import { CmykProfilePicker, type CmykProfileSelection } from './CmykProfilePicker';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ExportDialog({ open, onClose }: Props) {
  const doc = useEditorStore((s) => s.document);
  const [dpi, setDpi] = useState(doc.canvas.dpi);
  const [colorMode, setColorMode] = useState<'cmyk' | 'rgb'>('cmyk');
  const [selection, setSelection] = useState<CmykProfileSelection>({ status: 'matrix' });
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  if (!open) return null;

  const size = canvasExportSize(doc.canvas, dpi);
  const checkingIcc = colorMode === 'cmyk' && (selection.status === 'loading' || selection.status === 'error');

  const run = async () => {
    if (busy || checkingIcc) return;
    setBusy(true);
    try {
      const bySrc = getLoadedImagesBySrc();
      const images: LoadedImages = {};
      for (const layer of doc.layers) {
        if (layer.imageSrc) {
          const el = bySrc.get(layer.imageSrc);
          if (el) images[layer.id] = el;
        }
      }
      const converter = colorMode === 'cmyk' && selection.status === 'ready'
        ? await LcmsWasmConverter.create(selection.profile)
        : undefined;
      const result = await exportDocument(doc, images, { dpi, colorMode, converter });
      const name = `splicing-album-${doc.canvas.widthMM}x${doc.canvas.heightMM}.${result.ext}`;
      await saveBytes(name, result.bytes, result.mime);
      onClose();
    } catch (e) {
      alert(t('export.failed', { msg: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => { if (!busy) onClose(); }}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{t('export.title')}</h2>

        <label>
          {t('export.colorMode')}
          <select value={colorMode} disabled={busy} onChange={(e) => setColorMode(e.target.value as 'cmyk' | 'rgb')}>
            <option value="cmyk">{t('export.cmyk')}</option>
            <option value="rgb">{t('export.rgb')}</option>
          </select>
        </label>

        {colorMode === 'cmyk' && (
          <CmykProfilePicker selection={selection} onChange={setSelection} disabled={busy} />
        )}

        <label>
          {t('export.resolution')}
          <input
            type="number"
            min={72}
            max={600}
            value={dpi}
            disabled={busy}
            onChange={(e) => setDpi(Number(e.target.value))}
          />
        </label>

        <p className="muted">
          {t('export.output')} <strong>{size.w} × {size.h}px</strong> ({t('export.inclBleed', { bleed: doc.canvas.bleedMM })})
        </p>

        <div className="modal-actions">
          <button onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button className="primary" onClick={run} disabled={busy || checkingIcc}>
            {busy ? t('export.exporting') : t('export.title')}
          </button>
        </div>
      </div>
    </div>
  );
}
