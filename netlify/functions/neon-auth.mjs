// Same-site path to Neon Auth. A plain Netlify proxy redirect does not work:
// Neon Auth rejects requests that carry X-Forwarded-Host.
import { AUTH_URL } from '../lib/neon.mjs';

const REQUEST = ['accept', 'authorization', 'content-type', 'cookie', 'origin', 'referer', 'user-agent'];
const RESPONSE = ['content-type', 'cache-control', 'location', 'set-auth-jwt', 'set-auth-token'];

export default async (request) => {
  const url = new URL(request.url);
  const headers = new Headers();
  for (const name of REQUEST) if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  const upstream = await fetch(AUTH_URL + url.pathname.slice('/neon-auth'.length) + url.search, {
    method: request.method,
    headers,
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
    redirect: 'manual',
  });
  const out = new Headers();
  for (const name of RESPONSE) if (upstream.headers.has(name)) out.set(name, upstream.headers.get(name));
  for (const cookie of upstream.headers.getSetCookie()) out.append('set-cookie', cookie);
  return new Response(upstream.body, { status: upstream.status, headers: out });
};

export const config = { path: '/neon-auth/*' };
