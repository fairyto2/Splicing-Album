import { useEffect, useState } from 'react';
import { albumPages } from '@/data/album';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import { exportDocument } from '@/export/ExportService';
import type { PrintPdfOptions } from '@/export/PrintPdfService';
import { preflightAlbum, type PrintFinding, type PrintPreflight } from '@/export/preflight';
import { saveBytes } from '@/platform';
import { canvasExportSize } from '@/data/geometry';
import { PreflightReview } from './PreflightReview';
import { LcmsWasmConverter } from '@/export/lcms';
import { CmykProfilePicker, type CmykProfileSelection } from './CmykProfilePicker';

interface Props {
  open: boolean;
  onClose: () => void;
}

type ExportFormat = 'cmykTiff' | 'rgbPng' | 'cmykPdf' | 'rgbPdf';

export function ExportDialog({ open, onClose }: Props) {
  const spread = useEditorStore(selectActiveSpread);
  const album = useEditorStore((s) => s.album);
  const doc = spread.document;
  const [dpi, setDpi] = useState(doc.canvas.dpi);
  const [format, setFormat] = useState<ExportFormat>('cmykTiff');
  const [selection, setSelection] = useState<CmykProfileSelection>({ status: 'matrix' });
  const [busy, setBusy] = useState(false);
  const [minimumPpi, setMinimumPpi] = useState(300);
  const [review, setReview] = useState<PrintPreflight>();
  const [allowEmpty, setAllowEmpty] = useState(false);
  const { t } = useT();

  useEffect(() => {
    setReview(undefined);
    setAllowEmpty(false);
  }, [open, album, spread.id, minimumPpi, format]);

  if (!open) return null;

  const isPdf = format === 'cmykPdf' || format === 'rgbPdf';
  const colorMode = format === 'cmykTiff' || format === 'cmykPdf' ? 'cmyk' : 'rgb';
  const requiresIcc = format === 'cmykPdf';
  const badProfile = colorMode === 'cmyk' && (selection.status === 'loading' || selection.status === 'error');
  const blocked = badProfile || (requiresIcc && selection.status !== 'ready') ||
    review?.findings.some((finding) => finding.kind === 'missing') ||
    (!allowEmpty && review?.findings.some((finding) => finding.kind === 'empty'));
  const validResolution = Number.isFinite(dpi) && dpi > 0 && Number.isFinite(minimumPpi) && minimumPpi > 0;
  const size = canvasExportSize(doc.canvas, dpi);

  const run = async () => {
    if (busy || blocked || !validResolution) return;
    setBusy(true);
    try {
      const checked = review ?? await preflightAlbum(album, { minimumPpi, spreadId: isPdf ? undefined : spread.id });
      if (checked.findings.some((finding) => finding.kind === 'missing') ||
          (!review && checked.findings.length > 0) ||
          (!allowEmpty && checked.findings.some((finding) => finding.kind === 'empty'))) {
        setReview(checked);
        return;
      }
      const profile = colorMode === 'cmyk' && selection.status === 'ready' ? selection.profile : undefined;
      const converter = profile ? await LcmsWasmConverter.create(profile) : undefined;
      if (isPdf) {
        const { exportAlbumPdf } = await import('@/export/PrintPdfService');
        const common = { dpi, acceptWarnings: Boolean(review) };
        let options: PrintPdfOptions = { ...common, colorMode: 'rgb' };
        if (requiresIcc) {
          if (!profile || !converter) throw new Error(t('export.iccRequired'));
          options = { ...common, colorMode: 'cmyk', converter, profileName: profile.name };
        }
        const bytes = await exportAlbumPdf(album, checked, options);
        await saveBytes('splicing-album.pdf', bytes, 'application/pdf');
      } else {
        const images = checked.imagesBySpread.get(spread.id) ?? {};
        const result = await exportDocument(doc, images, {
          dpi, colorMode, converter, backgroundImage: checked.backgroundsBySpread.get(spread.id),
        });
        const name = `splicing-album-${doc.canvas.widthMM}x${doc.canvas.heightMM}.${result.ext}`;
        await saveBytes(name, result.bytes, result.mime);
      }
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
  return (
    <div className="modal-overlay" onClick={() => { if (!busy) onClose(); }}>
      <div className="modal export-dialog" role="dialog" aria-modal="true" aria-label={t('export.title')}
        onClick={(e) => e.stopPropagation()}>
        <h2>{t('export.title')}</h2>

        <label>
          {t('export.format')}
          <select value={format} disabled={busy} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
            <option value="cmykTiff">{t('export.cmyk')}</option>
            <option value="rgbPng">{t('export.rgb')}</option>
            <option value="rgbPdf">{t('export.pdfRgb')}</option>
            <option value="cmykPdf">{t('export.pdfCmyk')}</option>
          </select>
        </label>

        {colorMode === 'cmyk' && (
          <CmykProfilePicker selection={selection} onChange={setSelection} disabled={busy} required={requiresIcc} />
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
        <label>
          {t('preflight.minimumPpi')}
          <input type="number" min={1} value={minimumPpi} disabled={busy}
            onChange={(e) => setMinimumPpi(Number(e.target.value))} />
        </label>

        {isPdf ? (
          <p className="muted">{t('export.pdfPages', { count: albumPages(album).length })}</p>
        ) : (
          <p className="muted">
            {t('export.output')} <strong>{size.w} × {size.h}px</strong> ({t('export.inclBleed', { bleed: doc.canvas.bleedMM })})
          </p>
        )}

        {review && (
          <PreflightReview findings={review.findings} allowEmpty={allowEmpty} disabled={busy}
            onAllowEmptyChange={setAllowEmpty} onLocate={locate} />
        )}
        <div className="modal-actions">
          <button onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button className="primary" onClick={run}
            disabled={busy || blocked || !validResolution}>
            {busy ? t('export.exporting') : review ? t('preflight.continue') : t('export.title')}
          </button>
        </div>
      </div>
    </div>
  );
}
