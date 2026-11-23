import { useState } from 'react';
import type { ReactNode } from 'react';
import { AlbumPages } from './editor/AlbumPages';
import { Toolbar } from './editor/Toolbar';
import { CanvasStage } from './editor/CanvasStage';
import { LayerPanel } from './editor/LayerPanel';
import { LibraryPanel } from './editor/LibraryPanel';
import { useIsMobile } from './lib/useMediaQuery';
import { useT } from './i18n';
import { useProjectDraft } from './state/useProjectDraft';

type Drawer = 'library' | 'layers' | null;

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

  if (!isMobile) {
    return (
      <div className="app">
        <Toolbar />
        {projectStatus}
        <div className="workspace">
          <LibraryPanel />
          <CanvasStage />
          <LayerPanel />
        </div>
        <AlbumPages />
      </div>
    );
  }

  return <MobileApp projectStatus={projectStatus} />;
}

/** Mobile: canvas fills the screen; Library/Layers open as slide-in drawers. */
function MobileApp({ projectStatus }: { projectStatus: ReactNode }) {
  const { t } = useT();
  const [drawer, setDrawer] = useState<Drawer>(null);
  const toggle = (which: Exclude<Drawer, null>) => () =>
    setDrawer((d) => (d === which ? null : which));

  return (
    <div className="app mobile">
      <Toolbar />
      {projectStatus}
      <div className="workspace mobile">
        <CanvasStage />
      </div>
      <AlbumPages />

      <nav className="mobile-tabs">
        <button
          className={drawer === 'library' ? 'active' : ''}
          onClick={toggle('library')}
        >
          {t('library.title')}
        </button>
        <button
          className={drawer === 'layers' ? 'active' : ''}
          onClick={toggle('layers')}
        >
          {t('layers.title')}
        </button>
      </nav>

      {drawer && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawer(null)} />
          <aside className={`drawer ${drawer === 'library' ? 'left' : 'right'}`}>
            {drawer === 'library' ? <LibraryPanel onLocate={() => setDrawer(null)} /> : <LayerPanel />}
          </aside>
        </>
      )}
    </div>
  );
}
