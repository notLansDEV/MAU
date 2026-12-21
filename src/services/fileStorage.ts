import * as FileSystem from "expo-file-system/legacy";

const PHOTO_DIR = `${FileSystem.documentDirectory ?? ""}mau-photos/`;

async function ensurePhotoDir() {
  if (!FileSystem.documentDirectory) return;
  const info = await FileSystem.getInfoAsync(PHOTO_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(PHOTO_DIR, { intermediates: true });
  }
}

function extFromUri(uri: string) {
  const clean = uri.split("?")[0] ?? uri;
  const match = clean.match(/\.([a-zA-Z0-9]+)$/);
  return (match?.[1] ?? "jpg").toLowerCase();
}

/**
 * Copies a picked image into app-owned local storage and returns a persistent URI.
 * Use this for dish/stock cover photos so they remain available offline.
 */
export async function persistImage(uri: string) {
  if (!uri) return uri;
  if (!FileSystem.documentDirectory) return uri; // web/unsupported fallback
  if (uri.startsWith(PHOTO_DIR)) return uri;

  await ensurePhotoDir();
  const name = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extFromUri(uri)}`;
  const dest = `${PHOTO_DIR}${name}`;
  await FileSystem.copyAsync({ from: uri, to: dest });
  return dest;
}

export async function deletePersistedImage(uri: string) {
  if (!uri || !uri.startsWith(PHOTO_DIR)) return;
  const info = await FileSystem.getInfoAsync(uri);
  if (info.exists) {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  }
}
