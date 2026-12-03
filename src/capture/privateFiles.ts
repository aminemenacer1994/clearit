import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { CaptureError } from '@/capture/types';

const TEMP_DIRECTORY = 'capture-temp';

function captureTempDirectory(): Directory {
  const directory = new Directory(Paths.cache, TEMP_DIRECTORY);
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  return directory;
}

export async function readLocalBytes(uri: string): Promise<Uint8Array> {
  try {
    return await new File(uri).bytes();
  } catch {
    throw new CaptureError('This file could not be read.', 'unreadable');
  }
}

export async function writeTempBytes(bytes: Uint8Array, extension: string): Promise<string> {
  const file = new File(captureTempDirectory(), `${createFileId()}.${extension}`);
  file.create({ intermediates: true, overwrite: true });
  await file.write(bytes);
  return file.uri;
}

/** Re-encode so orientation is baked in and camera metadata is dropped. */
export async function prepareImageFile(uri: string, rotation: number): Promise<string> {
  try {
    const context = ImageManipulator.manipulate(uri, { maxWidth: 2048, maxHeight: 2048 });
    if (rotation !== 0) {
      context.rotate(rotation);
    }
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
    return saved.uri;
  } catch (error) {
    if (error instanceof CaptureError) {
      throw error;
    }
    throw new CaptureError('This image could not be read.', 'unreadable');
  }
}

export async function deleteUri(uri: string): Promise<void> {
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Already removed, or the URI is not a file this app can delete.
  }
}

export function deleteCaptureTemp(): void {
  try {
    const directory = new Directory(Paths.cache, TEMP_DIRECTORY);
    if (directory.exists) {
      directory.delete();
    }
  } catch {
    // The cache directory may already be gone.
  }
}

function createFileId(): string {
  const bytes = new Uint8Array(12);
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
