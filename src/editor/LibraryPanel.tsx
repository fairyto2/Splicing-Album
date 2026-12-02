import { useMemo, useRef, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import { filterLibrary, indexPhotoUses, type PhotoUsageFilter } from '@/data/photoUsage';
import type { LibraryImage } from '@/data/types';
import { fileToImageInfo } from './imageUtils';

interface Props {
  onChoosePhoto?(image: LibraryImage): void;
  onLocate?(): void;
}

export function LibraryPanel({ onChoosePhoto, onLocate }: Props) {
  const library = useEditorStore((s) => s.library);
  const album = useEditorStore((s) => s.album);
  const selectSpread = useEditorStore((s) => s.selectSpread);
  const addToLibrary = useEditorStore((s) => s.addToLibrary);
  const removeFromLibrary = useEditorStore((s) => s.removeFromLibrary);
  const clearLibrary = useEditorStore((s) => s.clearLibrary);
  const inputRef = useRef<HTMLInputElement>(null);
  const { t } = useT();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PhotoUsageFilter>('all');
  const usage = useMemo(() => indexPhotoUses(album), [album]);
  const visible = filterLibrary(library, usage, query, filter);

  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    const items = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const photo = await fileToImageInfo(file);
      items.push({ id: uuid(), ...photo });
    }
    if (items.length) addToLibrary(items);
  };

  return (
    <aside className="library">
      <div className="library-head">
        <h2>{t(onChoosePhoto ? 'canvas.choosePhoto' : 'library.title')}</h2>
        <button onClick={() => clearLibrary()} disabled={!library.length} title={t('library.clearTitle')}>
          {t('common.clear')}
        </button>
      </div>

      <button className="primary block" onClick={() => inputRef.current?.click()}>
        {t('library.import')}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          void importFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {library.length > 0 && (
        <div className="library-filter">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            aria-label={t('library.search')} placeholder={t('library.search')} />
          <select value={filter} onChange={(e) => setFilter(e.target.value as PhotoUsageFilter)}
            aria-label={t('library.filter')}>
            <option value="all">{t('library.all')}</option>
            <option value="used">{t('library.used')}</option>
            <option value="unused">{t('library.unused')}</option>
          </select>
        </div>
      )}
      {library.length === 0 ? (
        <p className="muted">{t(onChoosePhoto ? 'library.emptyPicker' : 'library.empty')}</p>
      ) : visible.length === 0 ? (
        <p className="muted">{t('library.noMatches')}</p>
      ) : (
        <div className="library-grid">
          {visible.map((item) => {
            const uses = usage.get(item.src) ?? [];
            const name = item.name || t('library.unnamed');
            return (
              <div key={item.id} className="library-entry">
                <div
                  className="library-item"
                  draggable={!onChoosePhoto}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-library-id', item.id);
                    e.dataTransfer.setData('text/plain', item.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  title={onChoosePhoto ? undefined : t('library.dragHint', { w: item.w, h: item.h })}
                >
                  {onChoosePhoto ? (
                    <button type="button" className="library-thumbnail" aria-label={t('library.pickPhoto', { name })}
                      onClick={() => onChoosePhoto(item)}>
                      <img src={item.src} alt="" draggable={false} loading="lazy" />
                    </button>
                  ) : <img src={item.src} alt="" draggable={false} loading="lazy" />}
                  <button
                    className="remove"
                    title={t('library.remove')}
                    aria-label={t('library.removePhoto', { name })}
                    onClick={() => removeFromLibrary(item.id)}
                  >
                    ✕
                  </button>
                </div>
                <span className="library-filename" title={name}>{name}</span>
                {uses.length > 0 ? (
                  <details className="library-uses">
                    <summary>{t('library.useCount', { count: uses.length })}</summary>
                    {uses.map(({ spreadId, layerId, layerName, pageNumbers }) => (
                      <button key={`${spreadId}:${layerId}`} onClick={() => {
                        selectSpread(spreadId, layerId);
                        onLocate?.();
                      }}>
                        {t('library.location', { pages: pageNumbers.join(', '), name: layerName })}
                      </button>
                    ))}
                  </details>
                ) : <span className="muted">{t('library.unused')}</span>}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
