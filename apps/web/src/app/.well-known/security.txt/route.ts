import { webEnv } from '../../../config/env';

export async function GET(): Promise<Response> {
  const siteUrl = webEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  const contactEmail = webEnv.SECURITY_CONTACT_EMAIL;

  // RFC 9116 security.txt
  // Note: Policy line deferred until M7b adds /security-policy
  // Policy: ${siteUrl}/security-policy
  const content = `Contact: mailto:${contactEmail}
Expires: 2027-10-11T00:00:00.000Z
Preferred-Languages: en
Canonical: ${siteUrl}/.well-known/security.txt
`;

  return new Response(content, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
