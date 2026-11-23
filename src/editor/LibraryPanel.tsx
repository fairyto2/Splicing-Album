import { useRef } from 'react';
import { v4 as uuid } from 'uuid';
import { useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import type { LibraryImage } from '@/data/types';
import { fileToImageInfo } from './imageUtils';

interface Props {
  onChoosePhoto?(image: LibraryImage): void;
}

/**
 * 待选图库 — a working palette of images. Import images here first, then drag
 * any thumbnail onto a canvas frame (template slot) to fill it. The library is
 * session-local and lives outside the document.
 */
export function LibraryPanel({ onChoosePhoto }: Props) {
  const library = useEditorStore((s) => s.library);
  const addToLibrary = useEditorStore((s) => s.addToLibrary);
  const removeFromLibrary = useEditorStore((s) => s.removeFromLibrary);
  const clearLibrary = useEditorStore((s) => s.clearLibrary);
  const inputRef = useRef<HTMLInputElement>(null);
  const { t } = useT();

  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    const items = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const { src, w, h } = await fileToImageInfo(file);
      items.push({ id: uuid(), src, w, h });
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

      {library.length === 0 ? (
        <p className="muted">{t(onChoosePhoto ? 'library.emptyPicker' : 'library.empty')}</p>
      ) : (
        <div className="library-grid">
          {library.map((item, index) => (
            <div
              key={item.id}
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
                <button type="button" className="library-thumbnail"
                  aria-label={t('library.pickPhoto', { number: index + 1, w: item.w, h: item.h })}
                  onClick={() => onChoosePhoto(item)}>
                  <img src={item.src} alt="" draggable={false} />
                </button>
              ) : <img src={item.src} alt="" draggable={false} />}
              <button
                className="remove"
                title={t('library.remove')}
                onClick={() => removeFromLibrary(item.id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
