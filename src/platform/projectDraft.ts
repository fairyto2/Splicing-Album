import type { ProjectContents, ProjectDocumentCodec, ProjectManifest, ProjectSnapshot } from '@/data/project';
import { parseProjectManifest, restoreProject } from '@/data/project';

const DATABASE = 'splicing-album-project';
const DRAFTS = 'drafts';
const PHOTOS = 'photos';
const CURRENT = 'current';

interface DraftRecord<T> {
  manifest: ProjectManifest<T>;
  savedAt: number;
}

export interface ProjectDraft<T> {
  contents: ProjectContents<T>;
  savedAt: number;
}

export function openProjectDraftDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DRAFTS);
      request.result.createObjectStore(PHOTOS);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export function readProjectDraft<T>(
  database: IDBDatabase,
  codec: ProjectDocumentCodec<T>,
): Promise<ProjectDraft<T> | null> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([DRAFTS, PHOTOS], 'readonly');
    const request = transaction.objectStore(DRAFTS).get(CURRENT);
    const originals = transaction.objectStore(PHOTOS);
    const photos = new Map<string, Blob>();
    let draft: DraftRecord<T> | undefined;

    request.onsuccess = () => {
      const record = request.result as DraftRecord<unknown> | undefined;
      if (!record) return;
      try {
        const manifest = parseProjectManifest(record.manifest, codec);
        draft = { manifest, savedAt: record.savedAt };
        for (const { id } of manifest.assets) {
          const photo = originals.get(id);
          photo.onsuccess = () => {
            if (photo.result instanceof Blob) photos.set(id, photo.result);
          };
        }
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };

    transaction.onabort = () => reject(transaction.error ?? new Error('Reading the project draft was interrupted'));
    transaction.oncomplete = () => {
      if (!draft) {
        resolve(null);
        return;
      }
      try {
        resolve({ contents: restoreProject(draft.manifest, photos, codec, true), savedAt: draft.savedAt });
      } catch (error) {
        reject(error);
      }
    };
  });
}

export function writeProjectDraft<T>(
  database: IDBDatabase,
  { manifest, photos }: ProjectSnapshot<T>,
): Promise<number> {
  return new Promise((resolve, reject) => {
    // 项目和原始照片在同一事务中写入，完成后才更新时间。
    const transaction = database.transaction([DRAFTS, PHOTOS], 'readwrite', { durability: 'strict' });
    const drafts = transaction.objectStore(DRAFTS);
    const originals = transaction.objectStore(PHOTOS);
    const previous = drafts.get(CURRENT);
    let savedAt: number;

    previous.onsuccess = () => {
      const last = previous.result as DraftRecord<unknown> | undefined;
      const oldIds = new Set(last?.manifest.assets.map(({ id }) => id));
      for (const [id, file] of photos) {
        if (!oldIds.delete(id)) originals.put(file, id);
      }
      for (const id of oldIds) originals.delete(id);
      savedAt = Date.now();
      drafts.put({ manifest, savedAt }, CURRENT);
    };

    transaction.onabort = () => reject(transaction.error ?? new Error('Saving the project draft was interrupted'));
    transaction.oncomplete = () => resolve(savedAt);
  });
}
