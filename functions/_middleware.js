
const APEX_HOST = 'hulatu.com';
const WWW_HOST = 'www.hulatu.com';

const FEED_VIEWS = new Map([
  ['/index.xml', '/feed/'],
  ['/weekly/index.xml', '/feed/weekly/'],
]);

export async function onRequest(context) {
  const { request, env, next } = context;

  const url = new URL(request.url);

  if (url.hostname === WWW_HOST && (request.method === 'GET' || request.method === 'HEAD')) {
    const target = new URL(request.url);
    target.hostname = APEX_HOST;
    return Response.redirect(target.toString(), 301);
  }

  const view = FEED_VIEWS.get(url.pathname);
  if (!view) return next();

  if (request.method !== 'GET') return next();

  if (!isBrowserNavigation(request)) return next();

  const asset = await env.ASSETS.fetch(
    new Request(new URL(`${view}index.html`, url.origin).href, {
      headers: { Accept: 'text/html' },
    })
  );
  if (!asset.ok) return next();

  return new Response(asset.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      Vary: 'Accept, Sec-Fetch-Dest',
      'X-Robots-Tag': 'noindex, follow',
    },
  });
}

function isBrowserNavigation(request) {
  const dest = request.headers.get('Sec-Fetch-Dest');
  if (dest !== null) return dest === 'document';

  const accept = (request.headers.get('Accept') || '').trim().toLowerCase();
  return accept.startsWith('text/html');
}
