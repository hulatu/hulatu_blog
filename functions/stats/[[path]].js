
const SCRIPT_URL = 'https://gc.zgo.at/count.js';
const COUNT_URL = 'https://hulatu.goatcounter.com/count';

export async function onRequest(context) {
  const { request, params } = context;

  const method = request.method;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD, POST' },
    });
  }

  const path = (params.path || []).join('/');

  if (path === 'count.js') {
    const upstream = await fetch(SCRIPT_URL, {
      cf: { cacheEverything: true, cacheTtl: 86400 },
    });
    if (!upstream.ok) {
      return new Response('', { status: 502 });
    }
    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  }

  if (path === 'views') {
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    }

    const pagePath = new URL(request.url).searchParams.get('path') || '';
    if (!/^\/posts\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/$/.test(pagePath)) {
      return new Response(JSON.stringify({ error: 'invalid path' }), {
        status: 400,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }

    const target = `https://hulatu.goatcounter.com/counter${pagePath}.json`;

    /* 上游 404（无记录）或请求失败都返回 0，保证阅读数始终有值。 */
    let count = { count: '0', count_unique: '0' };
    try {
      const upstream = await fetch(target, {
        headers: { Accept: 'application/json' },
      });
      if (upstream.ok || upstream.status === 404) {
        const data = JSON.parse(await upstream.text());
        if (data && data.count !== undefined) count = data;
      }
    } catch (err) {
      /* 保持 0 */
    }

    return new Response(JSON.stringify(count), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60, s-maxage=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (path === 'count') {
    const target = new URL(COUNT_URL);
    target.search = new URL(request.url).search;

    const upstream = await fetch(target.toString(), {
      method,
      headers: {
        Referer: request.headers.get('Referer') || '',
        'User-Agent': request.headers.get('User-Agent') || '',
        'Content-Type': request.headers.get('Content-Type') || 'text/plain;charset=UTF-8',
      },
      body: method === 'POST' ? request.body : undefined,
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('Content-Type') || 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  return new Response('Not Found', { status: 404 });
}
