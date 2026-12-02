import { useEffect, useState } from 'react';
import { albumProjectCodec, snapshotProject } from '@/data/project';
import type { ProjectSnapshot } from '@/data/project';
import type { Album } from '@/data/album';
import { openProjectDraftDatabase, readProjectDraft, writeProjectDraft } from '@/platform/projectDraft';
import { loadEditorProject, useEditorStore } from './editorStore';

interface DraftStatus {
  loading: boolean;
  saving: boolean;
  savedAt: number | null;
  error: string | null;
}

export function useProjectDraft(): DraftStatus {
  const [status, setStatus] = useState<DraftStatus>({ loading: true, saving: false, savedAt: null, error: null });

  useEffect(() => {
    let disposed = false;
    let database: IDBDatabase | undefined;
    let unsubscribe: (() => void) | undefined;

    const start = async () => {
      const connection = await openProjectDraftDatabase();
      database = connection;
      if (disposed) {
        connection.close();
        return;
      }
      const draft = await readProjectDraft(connection, albumProjectCodec);
      if (disposed) return;
      if (draft) loadEditorProject(draft.contents);
      let savedAt = draft?.savedAt ?? null;
      let pending: ProjectSnapshot<Album> | undefined;
      let writing = false;

      const flush = async () => {
        writing = true;
        while (pending && !disposed) {
          const snapshot = pending;
          pending = undefined;
          setStatus({ loading: false, saving: true, savedAt, error: null });
          try {
            savedAt = await writeProjectDraft(connection, snapshot);
            if (!disposed) setStatus({ loading: false, saving: false, savedAt, error: null });
          } catch (error) {
            if (!disposed) setStatus({ loading: false, saving: false, savedAt, error: String(error) });
          }
        }
        writing = false;
      };

      unsubscribe = useEditorStore.subscribe((next, previous) => {
        if (next.album === previous.album && next.library === previous.library) return;
        pending = snapshotProject({ document: next.album, library: next.library }, albumProjectCodec);
        if (!writing) void flush();
      });
      setStatus({ loading: false, saving: false, savedAt, error: null });
    };

    void start().catch((error: unknown) => {
      if (!disposed) setStatus({ loading: false, saving: false, savedAt: null, error: String(error) });
    });
    return () => {
      disposed = true;
      unsubscribe?.();
      database?.close();
    };
  }, []);

  return status;
}
