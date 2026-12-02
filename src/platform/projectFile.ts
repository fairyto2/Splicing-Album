import { strFromU8, strToU8, unzip, zip } from 'fflate';
import type { Unzipped, Zippable } from 'fflate';
import type { ProjectContents, ProjectDocumentCodec } from '@/data/project';
import { isAssetId, parseProjectManifest, restoreProject, snapshotProject } from '@/data/project';

export const PROJECT_FILE_NAME = 'album.splicing-album';
export const PROJECT_FILE_TYPES = '.splicing-album,.json,application/zip,application/json';

const MANIFEST_FILE = 'project.json';
const PHOTO_DIRECTORY = 'photos/';

export async function encodeProjectFile<T>(
  contents: ProjectContents<T>,
  codec: ProjectDocumentCodec<T>,
): Promise<Uint8Array> {
  const { manifest, photos } = snapshotProject(contents, codec);
  const files: Zippable = { [MANIFEST_FILE]: strToU8(JSON.stringify(manifest)) };
  for (const [id, file] of photos) {
    files[PHOTO_DIRECTORY + id] = new Uint8Array(await file.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    zip(files, { level: 0 }, (error, bytes) => error ? reject(error) : resolve(bytes));
  });
}

export async function decodeProjectFile<T>(
  file: File,
  codec: ProjectDocumentCodec<T>,
): Promise<ProjectContents<T>> {
  if (file.name.toLowerCase().endsWith('.json')) {
    const document = codec.parse(JSON.parse(await file.text()));
    return { document, library: [] };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const files = await new Promise<Unzipped>((resolve, reject) => {
    unzip(bytes, {
      filter: ({ name, originalSize, size }) => originalSize === size && (
        name === MANIFEST_FILE || (name.startsWith(PHOTO_DIRECTORY) && isAssetId(name.slice(PHOTO_DIRECTORY.length)))
      ),
    }, (error, unpacked) => error ? reject(error) : resolve(unpacked));
  });
  if (!files[MANIFEST_FILE]) throw new Error('Missing project manifest');

  const manifest = parseProjectManifest(JSON.parse(strFromU8(files[MANIFEST_FILE])), codec);
  const photos = new Map<string, Blob>();
  for (const { id, type, size } of manifest.assets) {
    const original = files[PHOTO_DIRECTORY + id];
    if (!original || original.byteLength !== size) throw new Error(`Missing or incomplete project asset: ${id}`);
    photos.set(id, new Blob([new Uint8Array(original)], { type }));
  }
  return restoreProject(manifest, photos, codec, false);
}
