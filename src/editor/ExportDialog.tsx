import { useEffect, useState } from 'react';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import { exportDocument } from '@/export/ExportService';
import { preflightAlbum, type PrintFinding, type PrintPreflight } from '@/export/preflight';
import { saveBytes } from '@/platform';
import { canvasExportSize } from '@/data/geometry';
import { PreflightReview } from './PreflightReview';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ExportDialog({ open, onClose }: Props) {
  const spread = useEditorStore(selectActiveSpread);
  const album = useEditorStore((s) => s.album);
  const doc = spread.document;
  const [dpi, setDpi] = useState(doc.canvas.dpi);
  const [colorMode, setColorMode] = useState<'cmyk' | 'rgb'>('cmyk');
  const [busy, setBusy] = useState(false);
  const [minimumPpi, setMinimumPpi] = useState(300);
  const [review, setReview] = useState<PrintPreflight>();
  const [allowEmpty, setAllowEmpty] = useState(false);
  const { t } = useT();

  useEffect(() => {
    setReview(undefined);
    setAllowEmpty(false);
  }, [open, album, spread.id, minimumPpi]);

  if (!open) return null;

  const size = canvasExportSize(doc.canvas, dpi);

  const run = async () => {
    setBusy(true);
    try {
      const checked = review ?? await preflightAlbum(album, { minimumPpi, spreadId: spread.id });
      if (checked.findings.some((finding) => finding.kind === 'missing') ||
          (!review && checked.findings.length > 0) ||
          (!allowEmpty && checked.findings.some((finding) => finding.kind === 'empty'))) {
        setReview(checked);
        return;
      }
      const images = checked.imagesBySpread.get(spread.id) ?? {};
      const result = await exportDocument(doc, images, { dpi, colorMode });
      const name = `splicing-album-${doc.canvas.widthMM}x${doc.canvas.heightMM}.${result.ext}`;
      await saveBytes(name, result.bytes, result.mime);
      onClose();
    } catch (e) {
      alert(t('export.failed', { msg: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  const locate = (finding: PrintFinding) => {
    useEditorStore.getState().selectSpread(finding.spreadId, finding.layerId);
    onClose();
  };
  const blocked = review?.findings.some((finding) => finding.kind === 'missing') ||
    (!allowEmpty && review?.findings.some((finding) => finding.kind === 'empty'));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{t('export.title')}</h2>

        <label>
          {t('export.colorMode')}
          <select value={colorMode} onChange={(e) => setColorMode(e.target.value as 'cmyk' | 'rgb')}>
            <option value="cmyk">{t('export.cmyk')}</option>
            <option value="rgb">{t('export.rgb')}</option>
          </select>
        </label>

        <label>
          {t('export.resolution')}
          <input
            type="number"
            min={72}
            max={600}
            value={dpi}
            onChange={(e) => setDpi(Number(e.target.value))}
          />
        </label>
        <label>
          {t('preflight.minimumPpi')}
          <input type="number" min={1} value={minimumPpi} disabled={busy}
            onChange={(e) => setMinimumPpi(Number(e.target.value))} />
        </label>

        <p className="muted">
          {t('export.output')} <strong>{size.w} × {size.h}px</strong> ({t('export.inclBleed', { bleed: doc.canvas.bleedMM })})
          {colorMode === 'cmyk' && (
            <>
              <br />
              <small>{t('export.cmykNote')}</small>
            </>
          )}
        </p>

        {review && (
          <PreflightReview findings={review.findings} allowEmpty={allowEmpty}
            onAllowEmptyChange={setAllowEmpty} onLocate={locate} />
        )}
        <div className="modal-actions">
          <button onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button className="primary" onClick={run}
            disabled={busy || blocked || !Number.isFinite(dpi) || dpi <= 0 || minimumPpi <= 0}>
            {busy ? t('export.exporting') : review ? t('preflight.continue') : t('export.title')}
          </button>
        </div>
      </div>
    </div>
  );
}
