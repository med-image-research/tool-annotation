import type { NextRequest } from 'next/server';
import { getXrayImage } from '@/server/images/images.service';

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<'/api/images/[imageId]'>
) {
  const { imageId } = await ctx.params;
  if (!/^[A-Za-z0-9_-]+$/.test(imageId)) {
    return Response.json({ error: 'Invalid image ID' }, { status: 400 });
  }
  try {
    const image = await getXrayImage(imageId);
    if (!image)
      return Response.json(
        { error: `Image ${imageId}.jpg not found` },
        { status: 404 }
      );
    if (image.kind === 'redirect') return Response.redirect(image.url, 307);
    return new Response(image.data, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    console.error('Failed to read X-ray image:', error);
    return Response.json(
      { error: 'Không thể tải ảnh. Vui lòng thử lại.' },
      { status: 500 }
    );
  }
}
