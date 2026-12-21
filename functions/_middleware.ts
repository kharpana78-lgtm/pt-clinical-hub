// Cloudflare Pages Functions middleware: applies the same header set to dynamic responses
// that public/_headers applies to static assets. Keep both in sync via security/csp.mjs.
import { SECURITY_HEADERS } from '../security/csp.mjs';

export const onRequest = async (context: any) => {
  const response: Response = await context.next();
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  // Dynamic responses are never cacheable user data.
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
