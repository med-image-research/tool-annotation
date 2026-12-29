import { ApiError } from './http';

/** Same-origin bytes allow histogram reads even when the CDN does not enable CORS. */
export async function fetchXrayForPixels(
  imageId: string,
  signal: AbortSignal
): Promise<Blob> {
  const response = await fetch(
    `/api/images/${encodeURIComponent(imageId)}?pixels=1`,
    { signal }
  );
  if (!response.ok) {
    throw new ApiError(
      'Không thể đọc ảnh để tự cân sáng. Vui lòng thử lại.',
      response.status
    );
  }
  return response.blob();
}
