const APEX_HOST = 'hulatu.com';
const WWW_HOST = 'www.hulatu.com';

export async function onRequest(context) {
  const { request, next } = context;

  const url = new URL(request.url);

  if (url.hostname === WWW_HOST && (request.method === 'GET' || request.method === 'HEAD')) {
    const target = new URL(request.url);
    target.hostname = APEX_HOST;
    return Response.redirect(target.toString(), 301);
  }

  return next();
}
