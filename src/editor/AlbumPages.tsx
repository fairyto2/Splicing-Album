import { useState } from 'react';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import type { SpreadView } from '@/data/album';
import { useT } from '@/i18n';
import { SpreadThumbnail } from './SpreadThumbnail';
import { AutomaticLayoutDialog } from './AutomaticLayoutDialog';

const SPREAD_DRAG_TYPE = 'application/x-splicing-album-spread';

export function AlbumPages() {
  const spreads = useEditorStore((s) => s.album.spreads);
  const active = useEditorStore(selectActiveSpread);
  const view = useEditorStore((s) => s.spreadView);
  const addSpread = useEditorStore((s) => s.addSpread);
  const selectSpread = useEditorStore((s) => s.selectSpread);
  const setView = useEditorStore((s) => s.setSpreadView);
  const duplicateSpread = useEditorStore((s) => s.duplicateSpread);
  const removeSpread = useEditorStore((s) => s.removeSpread);
  const moveSpread = useEditorStore((s) => s.moveSpread);
  const hasPhotos = useEditorStore((s) => s.library.length > 0);
  const [showLayout, setShowLayout] = useState(false);
  const { t } = useT();
  const selectedIndex = spreads.indexOf(active);
  let number = 0;

  return (
    <section className="album-pages" aria-label={t('pages.title')}>
      <div className="album-page-actions">
        <button onClick={() => addSpread(1)}>{t('pages.addPage')}</button>
        <button onClick={() => addSpread(2)}>{t('pages.addSpread')}</button>
        <button onClick={() => setShowLayout(true)} disabled={!hasPhotos}>{t('auto.title')}</button>
        <button onClick={() => duplicateSpread(active.id)}>{t('pages.duplicate')}</button>
        <button onClick={() => removeSpread(active.id)} disabled={spreads.length === 1}>{t('common.delete')}</button>
        <button onClick={() => moveSpread(active.id, selectedIndex - 1)} disabled={selectedIndex === 0}
          aria-label={t('pages.earlier')} title={t('pages.earlier')}>←</button>
        <button onClick={() => moveSpread(active.id, selectedIndex + 1)} disabled={selectedIndex === spreads.length - 1}
          aria-label={t('pages.later')} title={t('pages.later')}>→</button>
        {active.pageCount === 2 && (
          <select value={view} aria-label={t('pages.view')} onChange={(e) => setView(e.target.value as SpreadView)}>
            <option value="spread">{t('pages.both')}</option>
            <option value="left">{t('pages.left')}</option>
            <option value="right">{t('pages.right')}</option>
          </select>
        )}
      </div>
      <div className="album-page-strip">
        {spreads.map((spread, index) => {
          const first = number + 1;
          number += spread.pageCount;
          const label = spread.pageCount === 1 ? t('pages.page', { first }) : t('pages.range', { first, last: number });
          return (
            <button
              key={spread.id}
              className="album-page"
              aria-current={spread.id === active.id ? 'page' : undefined}
              aria-label={label}
              title={label}
              onClick={() => selectSpread(spread.id)}
              draggable={spreads.length > 1}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData(SPREAD_DRAG_TYPE, spread.id);
              }}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(SPREAD_DRAG_TYPE)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(e) => {
                const id = e.dataTransfer.getData(SPREAD_DRAG_TYPE);
                if (!id) return;
                e.preventDefault();
                moveSpread(id, index);
              }}
            >
              <SpreadThumbnail doc={spread.document} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
      {showLayout && <AutomaticLayoutDialog onClose={() => setShowLayout(false)} />}
    </section>
  );
}
