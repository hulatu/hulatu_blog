#!/usr/bin/env node
// 胡拉图说 · 本地后台管理服务
// 零依赖，只用 Node 内置模块。默认监听 127.0.0.1:8788，直接读写仓库里的 content/。

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as store from './lib/store.mjs';
import { HttpError } from './lib/store.mjs';
import {
  initAuth,
  savePassword,
  SessionStore,
  LoginLimiter,
  parseCookies,
  SESSION_TTL_SECONDS,
} from './lib/auth.mjs';
import { buildPreview, resolvePreviewUrl, servePreview, contentTypeFor, PREVIEW_DIR } from './lib/preview.mjs';
import { startDeploy, deployStatus, gitSummary } from './lib/deploy.mjs';

const ADMIN_DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ADMIN_DIR, 'public');
const ROOT = path.resolve(ADMIN_DIR, '..');

const PORT = Number(process.env.ADMIN_PORT || 8788);
const HOST = process.env.ADMIN_HOST || '127.0.0.1';
const COOKIE_NAME = 'admin_session';
const MAX_BODY = 4 * 1024 * 1024;

// ---------- 命令行参数 ----------

const argv = process.argv.slice(2);
if (argv[0] === '--help' || argv[0] === '-h') {
  console.log(`用法：node admin/server.mjs [--set-password <新密码>] [--port 8788]

环境变量：
  ADMIN_PORT       监听端口（默认 8788）
  ADMIN_HOST       监听地址（默认 127.0.0.1，仅本机可访问）
  ADMIN_PASSWORD   直接指定登录密码（优先于 admin/.auth.json）
  HUGO_BIN         hugo 可执行文件路径（默认自动查找）`);
  process.exit(0);
}
if (argv[0] === '--set-password') {
  const pwd = argv[1];
  if (!pwd) {
    console.error('用法：node admin/server.mjs --set-password <新密码>（至少 6 位）');
    process.exit(1);
  }
  try {
    const file = savePassword(pwd);
    console.log(`已更新登录密码：${path.relative(ROOT, file)}`);
    process.exit(0);
  } catch (err) {
    console.error(`设置密码失败：${err.message}`);
    process.exit(1);
  }
}

// ---------- 运行态 ----------

const auth = initAuth();
const sessions = new SessionStore();
const limiter = new LoginLimiter();
let boundPort = PORT;

// ---------- 小工具 ----------

function securityHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'SAMEORIGIN',
    ...extra,
  };
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, securityHeaders({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  }));
  res.end(body);
}

function sendError(res, status, message, extra = {}) {
  sendJson(res, status, { error: message, ...extra });
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, '请求内容过大');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed;
  } catch {
    throw new HttpError(400, '请求体不是合法的 JSON 对象');
  }
}

function getSessionToken(req) {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[COOKIE_NAME] || '';
}

function isAuthed(req) {
  return sessions.valid(getSessionToken(req));
}

function sessionCookie(token) {
  return `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_SECONDS}`;
}

function clearCookie() {
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
}

function clientIp(req) {
  return req.socket.remoteAddress || 'unknown';
}

// ---------- 静态资源（后台前端） ----------

async function serveAdminStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  let rel = pathname === '/' ? '/index.html' : pathname;
  try {
    rel = decodeURIComponent(rel);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  const file = path.resolve(PUBLIC_DIR, `.${rel}`);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let body;
  try {
    const stat = await fsp.stat(file);
    if (!stat.isFile()) throw new Error('not file');
    body = await fsp.readFile(file);
  } catch {
    res.writeHead(404, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }));
    res.end('Not Found');
    return;
  }
  const headers = securityHeaders({
    'Content-Type': contentTypeFor(file),
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
  });
  if (path.extname(file) === '.html') {
    headers['Content-Security-Policy'] =
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://img.hulatu.com; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'";
  }
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

// ---------- API ----------

async function handleLogin(req, res) {
  const ip = clientIp(req);
  const limit = limiter.check(ip);
  if (limit.blocked) {
    sendError(res, 429, `尝试次数过多，请 ${limit.retryAfter} 秒后再试`, { retryAfter: limit.retryAfter });
    return;
  }
  const body = await readJsonBody(req);
  const password = String(body.password ?? '');
  if (!password || !auth.verify(password)) {
    limiter.fail(ip);
    sendError(res, 401, '密码不正确');
    return;
  }
  limiter.reset(ip);
  const token = sessions.create();
  sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(token) });
}

function requireAuth(req) {
  if (!isAuthed(req)) throw new HttpError(401, '未登录或登录已过期，请重新登录');
}

function checkOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return;
  try {
    const host = new URL(origin).host;
    if (host !== req.headers.host) throw new Error('origin mismatch');
  } catch {
    throw new HttpError(403, '请求来源不被允许');
  }
}

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  // 所有写请求（包括登录 / 退出）都要求同源 + 自定义头，防 CSRF。
  if (method !== 'GET' && method !== 'HEAD') {
    checkOrigin(req);
    if (req.headers['x-admin-request'] !== '1') {
      throw new HttpError(403, '缺少必要的请求头');
    }
  }
  const segs = url.pathname
    .split('/')
    .filter(Boolean)
    .slice(1)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        throw new HttpError(400, 'URL 编码不合法');
      }
    });
  const resource = segs[0] || '';

  // 登录、退出、会话探测不需要已登录态
  if (resource === 'login' && segs.length === 1) {
    if (method !== 'POST') throw new HttpError(405, '方法不允许');
    return handleLogin(req, res);
  }
  if (resource === 'session' && segs.length === 1) {
    if (method !== 'GET') throw new HttpError(405, '方法不允许');
    return sendJson(res, 200, { authenticated: isAuthed(req) });
  }
  if (resource === 'logout' && segs.length === 1) {
    if (method !== 'POST') throw new HttpError(405, '方法不允许');
    sessions.destroy(getSessionToken(req));
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearCookie() });
  }

  // 之后所有接口都要登录
  requireAuth(req);

  if (resource === 'overview' && segs.length === 1) {
    if (method !== 'GET') throw new HttpError(405, '方法不允许');
    const [stats, git] = await Promise.all([store.overview(), gitSummary()]);
    return sendJson(res, 200, { ...stats, git, previewReady: fs.existsSync(PREVIEW_DIR) });
  }

  // ----- 文章 -----
  if (resource === 'posts') {
    if (segs.length === 1) {
      if (method === 'GET') return sendJson(res, 200, { posts: await store.listPosts() });
      if (method === 'POST') {
        const body = await readJsonBody(req);
        const post = await store.createPost(body);
        return sendJson(res, 201, { post });
      }
      throw new HttpError(405, '方法不允许');
    }

    const last = segs[segs.length - 1];
    const isAction = segs.length >= 3 && ['publish', 'unpublish', 'preview'].includes(last);
    const id = (isAction ? segs.slice(1, -1) : segs.slice(1)).join('/');

    if (isAction) {
      if (method !== 'POST') throw new HttpError(405, '方法不允许');
      if (last === 'publish') {
        const post = await store.setDraft(id, false);
        return sendJson(res, 200, { post });
      }
      if (last === 'unpublish') {
        const post = await store.setDraft(id, true);
        return sendJson(res, 200, { post });
      }
      if (last === 'preview') {
        const post = await store.getPost(id);
        const built = await buildPreview({ port: boundPort });
        if (!built.ok) throw new HttpError(500, `预览构建失败：${built.error}`);
        const url = await resolvePreviewUrl({ sitePath: post.url, slug: post.slug });
        if (!url) throw new HttpError(422, '预览构建完成，但没找到这篇文章的页面，请检查 slug 与日期');
        return sendJson(res, 200, { url, title: post.title });
      }
    }

    if (method === 'GET') return sendJson(res, 200, { post: await store.getPost(id) });
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const post = await store.updatePost(id, body);
      return sendJson(res, 200, { post });
    }
    if (method === 'DELETE') {
      const result = await store.deletePost(id);
      return sendJson(res, 200, { ok: true, ...result });
    }
    throw new HttpError(405, '方法不允许');
  }

  // ----- 分类 -----
  if (resource === 'categories') {
    if (segs.length === 1) {
      if (method === 'GET') return sendJson(res, 200, { categories: await store.listCategories() });
      if (method === 'POST') {
        const body = await readJsonBody(req);
        const categories = await store.createCategory(body);
        return sendJson(res, 201, { categories });
      }
      throw new HttpError(405, '方法不允许');
    }
    if (segs.length === 2) {
      const name = segs[1];
      if (method === 'PUT') {
        const body = await readJsonBody(req);
        const categories = await store.updateCategory(name, body);
        return sendJson(res, 200, { categories });
      }
      if (method === 'DELETE') {
        const categories = await store.deleteCategory(name);
        return sendJson(res, 200, { categories });
      }
      throw new HttpError(405, '方法不允许');
    }
  }

  // ----- 标签 -----
  if (resource === 'tags') {
    if (segs.length === 1 && method === 'GET') {
      return sendJson(res, 200, { tags: await store.listTags() });
    }
    if (segs.length === 2 && segs[1] === 'rename' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = await store.renameTag(body.from, body.to);
      return sendJson(res, 200, { ...result, tags: await store.listTags() });
    }
    if (segs.length === 2 && segs[1] === 'delete' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = await store.deleteTag(body.name);
      return sendJson(res, 200, { ...result, tags: await store.listTags() });
    }
    throw new HttpError(404, '接口不存在');
  }

  // ----- 回收站 -----
  if (resource === 'trash') {
    if (segs.length === 1 && method === 'GET') {
      return sendJson(res, 200, { items: await store.listTrash() });
    }
    if (segs.length === 2 && segs[1] === 'restore' && method === 'POST') {
      const body = await readJsonBody(req);
      const post = await store.restoreTrash(body.name);
      return sendJson(res, 200, { post });
    }
    throw new HttpError(404, '接口不存在');
  }

  // ----- 推送上线 -----
  if (resource === 'deploy') {
    if (segs.length === 1 && method === 'POST') {
      const body = await readJsonBody(req);
      try {
        const job = startDeploy(body.message);
        return sendJson(res, 202, { jobId: job.id, status: deployStatus() });
      } catch (err) {
        if (err.status === 409) throw new HttpError(409, err.message);
        throw err;
      }
    }
    if (segs.length === 2 && segs[1] === 'status' && method === 'GET') {
      return sendJson(res, 200, deployStatus());
    }
    throw new HttpError(404, '接口不存在');
  }

  throw new HttpError(404, '接口不存在');
}

// ---------- 服务入口 ----------

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || `127.0.0.1:${boundPort}`;
    const url = new URL(req.url || '/', `http://${host}`);
    const pathname = url.pathname;

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    if (pathname === '/p' || pathname.startsWith('/p/')) {
      await servePreview(req, res, pathname);
      return;
    }
    await serveAdminStatic(req, res, pathname);
  } catch (err) {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (err instanceof HttpError) {
      sendError(res, err.status, err.message, err.extra);
      return;
    }
    console.error('[admin] 未处理的错误：', err);
    sendError(res, 500, '服务器内部错误，请查看终端日志');
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用。换一个端口：ADMIN_PORT=8799 node admin/server.mjs`);
  } else {
    console.error(`服务启动失败：${err.message}`);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const address = server.address();
  boundPort = typeof address === 'object' && address ? address.port : PORT;
  const shownHost = HOST === '0.0.0.0' ? '127.0.0.1' : HOST;
  console.log('');
  console.log('  胡拉图说 · 后台管理已启动');
  console.log(`  地址：http://${shownHost}:${boundPort}/`);
  if (auth.source === 'env') {
    console.log('  登录密码：来自环境变量 ADMIN_PASSWORD');
  } else if (auth.generated) {
    console.log(`  首次启动，已生成登录密码：${auth.generated}`);
    console.log('  （已写入 admin/.auth.json，可用 node admin/server.mjs --set-password 修改）');
  } else {
    console.log('  登录密码：admin/.auth.json 中保存的密码');
  }
  console.log(`  仓库：${ROOT}`);
  console.log('  按 Ctrl+C 退出');
  console.log('');
});

// 退出时清理预览产物（下次预览会重新构建）
function shutdown() {
  try {
    fs.rmSync(PREVIEW_DIR, { recursive: true, force: true });
  } catch {
    // 忽略清理失败
  }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
