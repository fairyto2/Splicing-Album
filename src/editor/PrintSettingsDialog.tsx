import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { validPrintMargins } from '@/data/printGeometry';
import type { CanvasSpec } from '@/data/types';
import { useT } from '@/i18n';

interface Props {
  canvas: CanvasSpec;
  pageCount: 1 | 2;
  onClose(): void;
  onSave(patch: Partial<CanvasSpec>): void;
}

export function PrintSettingsDialog({ canvas, pageCount, onClose, onSave }: Props) {
  const { t } = useT();
  const title = useId();
  const [invalid, setInvalid] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const bindingEdge = fields.get('bindingEdge') === 'right' ? 'right' : 'left';
    const patch = {
      bleedMM: Number(fields.get('bleedMM')),
      safeMarginMM: Number(fields.get('safeMarginMM')),
      bindingMarginMM: Number(fields.get('bindingMarginMM')),
      bindingEdge: pageCount === 1 ? bindingEdge : canvas.bindingEdge,
    } as const;
    if (!validPrintMargins({ ...canvas, ...patch }, pageCount)) {
      setInvalid(true);
      return;
    }
    onSave(patch);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal print-settings" role="dialog" aria-modal="true" aria-labelledby={title}
        onSubmit={submit} onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
        <h2 id={title}>{t('print.settings')}</h2>
        <label>
          {t('toolbar.bleed')}
          <input name="bleedMM" type="number" min={0} step="any" required defaultValue={canvas.bleedMM} autoFocus />
        </label>
        <label>
          {t('print.safeMargin')}
          <input name="safeMarginMM" type="number" min={0} step="any" required defaultValue={canvas.safeMarginMM ?? 0} />
        </label>
        <label>
          {t('print.bindingMargin')}
          <input name="bindingMarginMM" type="number" min={0} step="any" required defaultValue={canvas.bindingMarginMM ?? 0} />
        </label>
        {pageCount === 1 && (
          <label>
            {t('print.bindingEdge')}
            <select name="bindingEdge" defaultValue={canvas.bindingEdge ?? 'left'}>
              <option value="left">{t('print.left')}</option>
              <option value="right">{t('print.right')}</option>
            </select>
          </label>
        )}
        {invalid && <p role="alert">{t('print.marginsTooLarge')}</p>}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="primary">{t('common.save')}</button>
        </div>
      </form>
    </div>
  );
}
