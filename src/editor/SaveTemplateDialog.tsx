import { useEffect, useState } from 'react';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import { templateFromSpreadView } from '@/data/album';
import { canvasDesignSize } from '@/data/geometry';

interface Props {
  open: boolean;
  onClose: () => void;
}

/** Save the current layout (its frames) as a reusable, persisted template. */
export function SaveTemplateDialog({ open, onClose }: Props) {
  const spread = useEditorStore(selectActiveSpread);
  const view = useEditorStore((s) => s.spreadView);
  const addUserTemplate = useEditorStore((s) => s.addUserTemplate);
  const [name, setName] = useState('');
  const { t } = useT();

  useEffect(() => {
    if (open) setName('');
  }, [open]);

  if (!open) return null;

  const template = templateFromSpreadView(spread, view, name.trim() || t('saveTpl.placeholder'));
  const slotCount = template.slots.length + (template.textSlots?.length ?? 0);
  const save = () => {
    if (slotCount === 0) return;
    addUserTemplate(template);
    onClose();
  };

  const { w, h } = canvasDesignSize(template.canvas);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{t('saveTpl.title')}</h2>
        <label>
          {t('saveTpl.name')}
          <input
            autoFocus
            value={name}
            placeholder={t('saveTpl.placeholder')}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save();
            }}
          />
        </label>
        <p className="muted">
          {t('saveTpl.summary', {
            count: slotCount,
            wmm: template.canvas.widthMM,
            hmm: template.canvas.heightMM,
            dpi: template.canvas.dpi,
            wpx: w,
            hpx: h,
          })}
          <br />
          <small>{t('saveTpl.note')}</small>
        </p>
        <div className="modal-actions">
          <button onClick={onClose}>{t('common.cancel')}</button>
          <button className="primary" onClick={save} disabled={slotCount === 0}>
            {t('common.save')}
          </button>
        </div>
        {slotCount === 0 && <p className="muted">{t('saveTpl.addSlotFirst')}</p>}
      </div>
    </div>
  );
}
