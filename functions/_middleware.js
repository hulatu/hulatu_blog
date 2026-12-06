/**
 * Cloudflare Pages Functions 中间件 —— 只保留 www → 根域的兜底（2026-12-06）
 *
 * 2026-12-06 起，订阅源不再做内容协商：
 *   · 机器入口：/index.xml、/weekly/index.xml —— 永远纯 XML
 *   · 人看入口：/feed/、/feed/weekly/ —— 静态说明页，所有「订阅」按钮指向它
 * 原因：Pages 的边缘缓存按 URL 存、不认 Accept，同一地址会随机吐 XML 或 HTML。
 *
 * static/_routes.json 现在只把 /stats/* 交给 Functions，所以这里的 www 兜底
 * 实际只在 www.hulatu.com/stats/* 上生效；其余 www 路径由 Cloudflare 后台的
 * Redirect Rule 负责（见 MAINTENANCE.md「部署清单」）。
 */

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
