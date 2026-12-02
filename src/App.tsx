import { useState } from 'react';
import type { ReactNode } from 'react';
import { AlbumPages } from './editor/AlbumPages';
import { AutomaticLayoutPreviews, AutomaticLayoutTools } from './editor/AutomaticLayoutTools';
import { Toolbar } from './editor/Toolbar';
import { CanvasStage } from './editor/CanvasStage';
import { LayerPanel } from './editor/LayerPanel';
import { LibraryPanel } from './editor/LibraryPanel';
import { useIsMobile } from './lib/useMediaQuery';
import { useT } from './i18n';
import { useProjectDraft } from './state/useProjectDraft';
import type { LibraryImage } from './data/types';
import { selectActiveSpread, useEditorStore } from './state/editorStore';
import { useAutomaticLayout } from './editor/useAutomaticLayout';

interface PhotoTarget {
  spreadId: string;
  layerId: string;
}

type Drawer = { panel: 'library'; target?: PhotoTarget } | { panel: 'layers' } | null;

export function App() {
  const isMobile = useIsMobile();
  const { t, lang } = useT();
  const draft = useProjectDraft();
  if (draft.loading) return <div className="project-status" role="status">{t('project.restoring')}</div>;

  const savedAt = draft.savedAt === null ? null : new Date(draft.savedAt);
  const timeFormat = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en', { dateStyle: 'short', timeStyle: 'medium' });
  const projectStatus = (savedAt || draft.saving || draft.error) && (
    <div className="project-status" role="status">
      {savedAt && <time dateTime={savedAt.toISOString()}>{t('project.savedAt', { time: timeFormat.format(savedAt) })}</time>}
      {draft.saving && <span>{t('project.saving')}</span>}
      {draft.error && <span className="project-status-error">{t('project.draftFailed', { msg: draft.error })}</span>}
    </div>
  );

  return <Editor projectStatus={projectStatus} isMobile={isMobile} />;
}

function Editor({ projectStatus, isMobile }: { projectStatus: ReactNode; isMobile: boolean }) {
  const { t } = useT();
  const [drawer, setDrawer] = useState<Drawer>(null);
  const layout = useAutomaticLayout();
  const layoutOpen = layout.draft !== null;
  const preview = layoutOpen ? layout.previews[layout.index]?.spread ?? null : undefined;

  const openLibrary = (layerId: string | null = useEditorStore.getState().selectedLayerId) => {
    const spread = selectActiveSpread(useEditorStore.getState());
    const target = !layoutOpen && layerId && spread.document.frameLocked && spread.document.layers.some((layer) => layer.id === layerId && !layer.text)
      ? { spreadId: spread.id, layerId }
      : undefined;
    setDrawer({ panel: 'library', target });
  };

  const placeLibraryPhoto = (image: LibraryImage) => {
    if (layoutOpen) {
      layout.addPhoto(image);
      setDrawer(null);
      return;
    }
    if (drawer?.panel !== 'library' || !drawer.target) return;
    const { spreadId, layerId } = drawer.target;
    const state = useEditorStore.getState();
    const spread = selectActiveSpread(state);
    const layer = spread.document.layers.find(({ id }) => id === layerId);
    if (layer && !layer.text && spread.id === spreadId && spread.document.frameLocked) {
      if (layer.imageSrc !== image.src) state.fillSlot(layer.id, image.src, image.w, image.h);
      state.selectLayer(layer.id);
    }
    setDrawer(null);
  };

  return (
    <div className={isMobile ? 'app mobile' : 'app'}>
      <Toolbar isMobile={isMobile} onToggleLayout={() => {
        setDrawer(null);
        layout.toggle();
      }} layoutTools={layoutOpen ? <AutomaticLayoutTools layout={layout} isMobile={isMobile} /> : undefined} />
      {projectStatus}
      <div className="workspace">
        {!isMobile && <LibraryPanel />}
        <CanvasStage layoutPreview={preview} onDropPhoto={layoutOpen ? layout.addPhoto : undefined}
          onChoosePhoto={isMobile ? openLibrary : undefined} />
        {!isMobile && !layoutOpen && <LayerPanel />}
      </div>
      {layoutOpen ? <AutomaticLayoutPreviews layout={layout} /> : <AlbumPages />}

      {isMobile && <nav className="mobile-tabs">
        <button
          className={drawer?.panel === 'library' ? 'active' : ''}
          onClick={() => drawer?.panel === 'library' ? setDrawer(null) : openLibrary()}
        >
          {t('library.title')}
        </button>
        <button
          className={drawer?.panel === 'layers' ? 'active' : ''}
          disabled={layoutOpen}
          onClick={() => setDrawer(drawer?.panel === 'layers' ? null : { panel: 'layers' })}
        >
          {t('layers.title')}
        </button>
      </nav>}

      {isMobile && drawer && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawer(null)} />
          <aside className={`drawer ${drawer.panel === 'library' ? 'left' : 'right'}`}>
            {drawer.panel === 'library'
              ? <LibraryPanel onChoosePhoto={layoutOpen || drawer.target ? placeLibraryPhoto : undefined}
                  onLocate={() => setDrawer(null)} />
              : <LayerPanel />}
          </aside>
        </>
      )}
    </div>
  );
}
