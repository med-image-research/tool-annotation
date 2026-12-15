import 'server-only';
import { buildCdnImageUrl } from '@/lib/images/urls';
import { readLocalXray } from './persistence/image-files.repository';

export async function getXrayImage(
  imageId: string
): Promise<
  | { kind: 'redirect'; url: string }
  | { kind: 'file'; data: Uint8Array<ArrayBuffer> }
  | null
> {
  const cdnBase = process.env.IMAGE_CDN_BASE_URL?.trim();
  if (cdnBase)
    return { kind: 'redirect', url: buildCdnImageUrl(cdnBase, imageId) };
  const data = await readLocalXray(imageId);
  return data ? { kind: 'file', data } : null;
}
