import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';

export async function readRemoteXray(
  url: string
): Promise<Uint8Array<ArrayBuffer> | null> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(15000),
    cache: 'no-store',
  });
  if (response.status === 404) return null;
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) {
    throw new Error('Image source request failed');
  }
  return new Uint8Array(await response.arrayBuffer());
}

export async function readLocalXray(
  imageId: string
): Promise<Uint8Array<ArrayBuffer> | null> {
  const localDir =
    process.env.LOCAL_IMAGES_DIR?.trim() ||
    path.resolve(process.cwd(), '..', '..', 'images');
  const candidates = [
    path.join(process.cwd(), 'public', 'xrays', `${imageId}.jpg`),
    path.join(localDir, `${imageId}.jpg`),
  ];
  for (const filename of candidates) {
    try {
      return await fs.readFile(/*turbopackIgnore: true*/ filename);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
    }
  }
  return null;
}
