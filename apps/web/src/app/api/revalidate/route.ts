import crypto from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { z, ErrorCodes } from '@site/shared';
import { webEnv } from '../../../config/env';

const revalidateBodySchema = z.strictObject({
  paths: z.array(z.string()).min(1).max(10),
});

function unauthorizedResponse(): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: ErrorCodes.UNAUTHENTICATED,
        message: 'Unauthorized',
      },
    }),
    {
      status: 401,
      headers: {
        'content-type': 'application/json',
      },
    }
  );
}

function validationErrorResponse(): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Invalid request',
      },
    }),
    {
      status: 400,
      headers: {
        'content-type': 'application/json',
      },
    }
  );
}

function payloadTooLargeResponse(): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: ErrorCodes.PAYLOAD_TOO_LARGE,
        message: 'Payload too large',
      },
    }),
    {
      status: 413,
      headers: {
        'content-type': 'application/json',
      },
    }
  );
}

function isValidPath(path: string): boolean {
  if (
    path === '/' ||
    path === '/services' ||
    path === '/company' ||
    path === '/contact' ||
    path === '/downloads' ||
    path === '/blog' ||
    path === '/newsroom' ||
    path === '/testimonials' ||
    path === '/gallery' ||
    path === '/sitemap.xml'
  ) {
    return true;
  }
  return /^\/(?:services|blog)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path);
}

export async function POST(req: Request): Promise<Response> {
  // 1 & 2: Read headers
  const signature = req.headers.get('x-signature');
  const timestamp = req.headers.get('x-timestamp');

  if (!signature || !timestamp) {
    return unauthorizedResponse();
  }

  // 3: Validate timestamp format & freshness window [-300s, +60s]
  if (!/^\d{1,12}$/.test(timestamp)) {
    return unauthorizedResponse();
  }
  const ts = parseInt(timestamp, 10);
  const now = Math.floor(Date.now() / 1000);
  if (now - ts > 300 || ts - now > 60) {
    return unauthorizedResponse();
  }

  // 4: Read raw body with hard cap of 4096 bytes
  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, 'utf8') > 4096) {
    return payloadTooLargeResponse();
  }

  // 5: Verify signature with HMAC-SHA256 and timingSafeEqual
  if (!/^[0-9a-f]{64}$/.test(signature)) {
    return unauthorizedResponse();
  }

  const secret = webEnv.REVALIDATE_SECRET;

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return unauthorizedResponse();
  }

  // 6: Parse JSON and validate schema strictly
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return validationErrorResponse();
  }

  const result = revalidateBodySchema.safeParse(parsed);
  if (!result.success) {
    return validationErrorResponse();
  }

  // 7: Check path allowlist. If ANY path is invalid, revalidate NOTHING and return 400.
  if (!result.data.paths.every(isValidPath)) {
    return validationErrorResponse();
  }

  // Collapse duplicates
  const uniquePaths = Array.from(new Set(result.data.paths));

  // 8: Revalidate paths and tags from FIXED map
  const tagsToRevalidate = new Set<string>();

  for (const p of uniquePaths) {
    revalidatePath(p);

    if (p === '/') {
      tagsToRevalidate.add('public-settings');
      tagsToRevalidate.add('public-services');
      tagsToRevalidate.add('public-groups');
      tagsToRevalidate.add('public-faqs');
      tagsToRevalidate.add('public-downloads');
      tagsToRevalidate.add('public-blog');
      tagsToRevalidate.add('public-newsroom');
      tagsToRevalidate.add('public-testimonials');
      tagsToRevalidate.add('public-gallery');
    } else if (p === '/services' || p.startsWith('/services/')) {
      tagsToRevalidate.add('public-services');
      tagsToRevalidate.add('public-groups');
      tagsToRevalidate.add('public-settings');
    } else if (p === '/company') {
      tagsToRevalidate.add('public-settings');
      tagsToRevalidate.add('public-team');
      tagsToRevalidate.add('public-faqs');
    } else if (p === '/contact') {
      tagsToRevalidate.add('public-settings');
      tagsToRevalidate.add('public-faqs');
    } else if (p === '/downloads') {
      tagsToRevalidate.add('public-downloads');
    } else if (p === '/blog' || p.startsWith('/blog/')) {
      tagsToRevalidate.add('public-blog');
    } else if (p === '/newsroom') {
      tagsToRevalidate.add('public-newsroom');
    } else if (p === '/testimonials') {
      tagsToRevalidate.add('public-testimonials');
    } else if (p === '/gallery') {
      tagsToRevalidate.add('public-gallery');
    }
  }

  for (const tag of tagsToRevalidate) {
    revalidateTag(tag, 'max');
  }

  // 9: Return 200 without echoing input
  return new Response(
    JSON.stringify({
      data: {
        revalidated: true,
      },
    }),
    {
      status: 200,
      headers: {
        'content-type': 'application/json',
      },
    }
  );
}
