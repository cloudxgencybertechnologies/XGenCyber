import { type NextRequest, NextResponse } from 'next/server';
import { SlugSchema, ErrorCodes, DownloadMimeMap, type AllowedDownloadExtension } from '@site/shared';
import { webEnv } from '../../../../../../../config/env';

export const dynamic = 'force-dynamic';

function resolveFixedMimeType(disposition: string | null, rawContentType: string | null): string {
  if (disposition) {
    const filenameMatch = disposition.match(/filename="([^"]+)"/i);
    if (filenameMatch && filenameMatch[1]) {
      const extMatch = filenameMatch[1].match(/\.[a-zA-Z0-9]+$/);
      if (extMatch && extMatch[0]) {
        const ext = extMatch[0].toLowerCase() as AllowedDownloadExtension;
        if (ext in DownloadMimeMap) {
          return DownloadMimeMap[ext];
        }
      }
    }
  }

  if (rawContentType) {
    const cleanType = rawContentType.split(';')[0]?.trim().toLowerCase();
    const match = Object.values(DownloadMimeMap).find(
      (m) => m.split(';')[0]?.trim().toLowerCase() === cleanType,
    );
    if (match) return match;
  }

  return 'application/octet-stream';
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await context.params;
  const parsedSlug = SlugSchema.safeParse(slug);
  if (!parsedSlug.success) {
    return NextResponse.json(
      { error: { code: ErrorCodes.NOT_FOUND, message: 'Download not found' } },
      { status: 404 },
    );
  }

  const targetUrl = `${webEnv.API_INTERNAL_URL}/api/v1/public/downloads/${encodeURIComponent(parsedSlug.data)}/file`;

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        'Accept': '*/*',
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
            message: is404 ? 'Download not found' : 'Upstream download service error',
          },
        },
        { status: is404 ? 404 : 502 },
      );
    }

    const buffer = await upstreamRes.arrayBuffer();
    const byteCount = buffer.byteLength;

    const rawDisposition = upstreamRes.headers.get('content-disposition');
    const rawContentType = upstreamRes.headers.get('content-type');
    const mimeType = resolveFixedMimeType(rawDisposition, rawContentType);

    const headers = new Headers();
    headers.set('Content-Type', mimeType);

    if (rawDisposition && /^attachment;\s*filename="[a-zA-Z0-9._-]+"/i.test(rawDisposition)) {
      headers.set('Content-Disposition', rawDisposition);
    }

    headers.set('Content-Length', String(byteCount));
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');

    return new Response(buffer, {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: { code: 'BAD_GATEWAY', message: 'Failed to retrieve download file' } },
      { status: 502 },
    );
  }
}
