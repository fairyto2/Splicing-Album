import { useState } from 'react';
import { AlbumPages } from './editor/AlbumPages';
import { Toolbar } from './editor/Toolbar';
import { CanvasStage } from './editor/CanvasStage';
import { LayerPanel } from './editor/LayerPanel';
import { LibraryPanel } from './editor/LibraryPanel';
import { useIsMobile } from './lib/useMediaQuery';
import { useT } from './i18n';
import type { LibraryImage } from './data/types';
import { selectActiveSpread, useEditorStore } from './state/editorStore';

interface PhotoTarget {
  spreadId: string;
  layerId: string;
}

type Drawer = { panel: 'library'; target?: PhotoTarget } | { panel: 'layers' } | null;

export function App() {
  const isMobile = useIsMobile();

  if (!isMobile) {
    return (
      <div className="app">
        <Toolbar />
        <div className="workspace">
          <LibraryPanel />
          <CanvasStage />
          <LayerPanel />
        </div>
        <AlbumPages />
      </div>
    );
  }

  return <MobileApp />;
}

/** Mobile: canvas fills the screen; Library/Layers open as slide-in drawers. */
function MobileApp() {
  const { t } = useT();
  const [drawer, setDrawer] = useState<Drawer>(null);

  const openLibrary = (layerId: string | null = useEditorStore.getState().selectedLayerId) => {
    const spread = selectActiveSpread(useEditorStore.getState());
    const target = layerId && spread.document.frameLocked && spread.document.layers.some(({ id }) => id === layerId)
      ? { spreadId: spread.id, layerId }
      : undefined;
    setDrawer({ panel: 'library', target });
  };

  const placeLibraryPhoto = (image: LibraryImage) => {
    if (drawer?.panel !== 'library' || !drawer.target) return;
    const { spreadId, layerId } = drawer.target;
    const state = useEditorStore.getState();
    const spread = selectActiveSpread(state);
    const layer = spread.document.layers.find(({ id }) => id === layerId);
    if (layer && spread.id === spreadId && spread.document.frameLocked) {
      if (layer.imageSrc !== image.src) state.fillSlot(layer.id, image.src, image.w, image.h);
      state.selectLayer(layer.id);
    }
    setDrawer(null);
  };

  return (
    <div className="app mobile">
      <Toolbar />
      <div className="workspace mobile">
        <CanvasStage onChoosePhoto={openLibrary} />
      </div>
      <AlbumPages />

      <nav className="mobile-tabs">
        <button
          className={drawer?.panel === 'library' ? 'active' : ''}
          onClick={() => drawer?.panel === 'library' ? setDrawer(null) : openLibrary()}
        >
          {t('library.title')}
        </button>
        <button
          className={drawer?.panel === 'layers' ? 'active' : ''}
          onClick={() => setDrawer(drawer?.panel === 'layers' ? null : { panel: 'layers' })}
        >
          {t('layers.title')}
        </button>
      </nav>

      {drawer && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawer(null)} />
          <aside className={`drawer ${drawer.panel === 'library' ? 'left' : 'right'}`}>
            {drawer.panel === 'library'
              ? <LibraryPanel onChoosePhoto={drawer.target ? placeLibraryPhoto : undefined} />
              : <LayerPanel />}
          </aside>
        </>
      )}
    </div>
  );
}
