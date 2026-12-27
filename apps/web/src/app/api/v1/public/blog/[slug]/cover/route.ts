import { type NextRequest, NextResponse } from 'next/server';
import { PostSlugSchema, ErrorCodes, CoverImageMimeMap } from '@site/shared';
import { webEnv } from '../../../../../../../config/env';

export const dynamic = 'force-dynamic';

function resolveCoverMimeType(rawContentType: string | null): string {
  if (rawContentType) {
    const cleanType = rawContentType.split(';')[0]?.trim().toLowerCase();
    const match = Object.values(CoverImageMimeMap).find(
      (m) => m.split(';')[0]?.trim().toLowerCase() === cleanType,
    );
    if (match) return match;
  }
  return 'image/png';
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await context.params;
  const parsedSlug = PostSlugSchema.safeParse(slug);
  if (!parsedSlug.success) {
    return NextResponse.json(
      { error: { code: ErrorCodes.NOT_FOUND, message: 'Blog post not found' } },
      { status: 404 },
    );
  }

  const targetUrl = `${webEnv.API_INTERNAL_URL}/api/v1/public/blog/${encodeURIComponent(parsedSlug.data)}/cover`;

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        'Accept': 'image/*',
        'Accept-Encoding': 'identity',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    if (!upstreamRes.ok) {
      const is404 = upstreamRes.status === 404;
      return NextResponse.json(
        {
          error: {
            code: is404 ? ErrorCodes.NOT_FOUND : 'BAD_GATEWAY',
            message: is404 ? 'Cover image not found' : 'Upstream blog cover service error',
          },
        },
        { status: is404 ? 404 : 502 },
      );
    }

    const buffer = await upstreamRes.arrayBuffer();
    const byteCount = buffer.byteLength;
    const rawContentType = upstreamRes.headers.get('content-type');
    const mimeType = resolveCoverMimeType(rawContentType);

    const headers = new Headers();
    headers.set('Content-Type', mimeType);
    headers.set('Content-Length', String(byteCount));
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');

    return new Response(buffer, {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: { code: 'BAD_GATEWAY', message: 'Failed to retrieve blog cover image' } },
      { status: 502 },
    );
  }
}
