import 'server-only';
import { buildCdnImageUrl } from '@/lib/images/urls';
import {
  readLocalXray,
  readRemoteXray,
} from './persistence/image-files.repository';

export async function getXrayImage(
  imageId: string,
  options: { pixels?: boolean } = {}
): Promise<
  | { kind: 'redirect'; url: string }
  | { kind: 'file'; data: Uint8Array<ArrayBuffer> }
  | null
> {
  const cdnBase =
    process.env.IMAGE_CDN_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_IMAGE_CDN_BASE_URL?.trim();
  if (cdnBase) {
    const url = buildCdnImageUrl(cdnBase, imageId);
    if (!options.pixels) return { kind: 'redirect', url };
    const data = await readRemoteXray(url);
    return data ? { kind: 'file', data } : null;
  }
  const data = await readLocalXray(imageId);
  return data ? { kind: 'file', data } : null;
}
