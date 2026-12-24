import type { Config, Context } from '@netlify/functions';
import { handleApiRequest } from '../../server/apiHandler';
import type { ApiRequestContext } from '../../server/types';

function normalizeApiPath(rawPathname: string): string {
  let p = rawPathname || '/';
  const fnPrefix = '/.netlify/functions/api';
  if (p.startsWith(fnPrefix)) {
    p = p.slice(fnPrefix.length) || '/';
  }
  if (!p.startsWith('/api')) {
    p = p.startsWith('/') ? `/api${p}` : `/api/${p}`;
  }
  return p.split('?')[0] || '/api';
}

export const config: Config = {
  path: ['/api', '/api/*'],
};

export default async (req: Request, context: Context): Promise<Response> => {
  try {
    const url = new URL(req.url);
    const headers: Record<string, string | undefined> = {};
    req.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    const query: Record<string, string | undefined> = {};
    url.searchParams.forEach((value, key) => {
      if (query[key] === undefined) {
        query[key] = value;
      }
    });

    const proto = (headers['x-forwarded-proto'] || url.protocol.replace(':', '') || 'https')
      .split(',')[0]!
      .trim();
    const host = (headers['x-forwarded-host'] || headers.host || url.host || '')
      .split(',')[0]!
      .trim();
    const clientIp = (
      context.ip ||
      headers['x-nf-client-connection-ip'] ||
      headers['x-forwarded-for'] ||
      'unknown'
    )
      .split(',')[0]!
      .trim();

    const method = (req.method || 'GET').toUpperCase();
    const rawBody =
      method === 'GET' || method === 'HEAD'
        ? Buffer.alloc(0)
        : Buffer.from(await req.arrayBuffer());

    const apiCtx: ApiRequestContext = {
      method,
      path: normalizeApiPath(url.pathname),
      query,
      headers,
      rawBody,
      clientIp,
      isSecure: proto === 'https',
      host,
    };

    const result = await handleApiRequest(apiCtx);
    const resHeaders = new Headers();
    resHeaders.set('X-Content-Type-Options', 'nosniff');
    resHeaders.set('Cache-Control', 'no-store');
    for (const [k, v] of Object.entries(result.headers ?? {})) {
      resHeaders.set(k, v);
    }
    if (result.setCookies && result.setCookies.length > 0) {
      for (const cookie of result.setCookies) {
        resHeaders.append('Set-Cookie', cookie);
      }
    }

    const bodyInit = Buffer.isBuffer(result.body)
      ? new Uint8Array(result.body)
      : result.body;

    return new Response(bodyInit, {
      status: result.status,
      headers: resHeaders,
    });
  } catch (err) {
    console.error('Netlify function fatal error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error.' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
};
