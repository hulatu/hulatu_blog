// 预览构建：用 hugo --buildDrafts --buildFuture 把整站构建到 admin/.preview，
// 再由后台服务以 /p/ 前缀静态托管，iframe 里看到的就是真实站点渲染结果。

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ADMIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PREVIEW_DIR = path.join(ADMIN_DIR, '.preview');
const ROOT = path.resolve(ADMIN_DIR, '..');

let buildChain = Promise.resolve();

export function findHugo() {
  if (process.env.HUGO_BIN && fs.existsSync(process.env.HUGO_BIN)) return process.env.HUGO_BIN;
  const candidates = ['/opt/homebrew/bin/hugo', '/usr/local/bin/hugo', '/usr/bin/hugo'];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'hugo';
}

function runHugo(args, { timeoutMs = 90000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(findHugo(), args, { cwd: ROOT, env: { ...process.env } });
    let output = '';
    const onData = (chunk) => {
      output += chunk.toString();
      if (output.length > 200000) output = output.slice(-200000);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    const timer = setTimeout(() => {
      output += '\n[admin] 预览构建超时，已终止';
      child.kill('SIGKILL');
    }, timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, output: `${output}\n${err.message}` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, output });
    });
  });
}

// 串行构建，避免连续点预览时多个 hugo 同时写同一个输出目录。
export function buildPreview({ port }) {
  const run = async () => {
    const baseURL = `http://127.0.0.1:${port}/p/`;
    const args = [
      '--buildDrafts',
      '--buildFuture',
      '--destination',
      PREVIEW_DIR,
      '--baseURL',
      baseURL,
      '--cleanDestinationDir',
      '--logLevel',
      'error',
    ];
    const { code, output } = await runHugo(args);
    if (code !== 0) {
      const lines = output.trim().split(/\r?\n/).slice(-12).join('\n');
      return { ok: false, error: lines || `hugo 退出码 ${code}` };
    }
    return { ok: true, baseURL };
  };
  buildChain = buildChain.then(run, run);
  return buildChain;
}

// 构建完成后定位文章在预览目录里的地址：优先按 permalink 规则算，
// 找不到再退回 index.json 里按 slug 匹配。
export async function resolvePreviewUrl({ sitePath, slug }) {
  const base = '/p';
  if (sitePath) {
    const rel = sitePath.replace(/^\//, '');
    const file = path.join(PREVIEW_DIR, rel, 'index.html');
    if (fs.existsSync(file)) return `${base}${sitePath}`;
  }
  try {
    const raw = await fsp.readFile(path.join(PREVIEW_DIR, 'index.json'), 'utf8');
    const items = JSON.parse(raw);
    if (Array.isArray(items) && slug) {
      const hit = items.find((item) => typeof item?.u === 'string' && item.u.replace(/\/$/, '').endsWith(`/${slug}`));
      if (hit) {
        const url = hit.u.startsWith(base) ? hit.u : `${base}${hit.u}`;
        return url.endsWith('/') ? url : `${url}/`;
      }
    }
  } catch {
    // index.json 不可用时忽略
  }
  return '';
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

export function contentTypeFor(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

async function tryFile(filePath) {
  try {
    const stat = await fsp.stat(filePath);
    return stat.isFile() ? filePath : null;
  } catch {
    return null;
  }
}

export async function servePreview(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname.slice('/p'.length));
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  const rootWithSep = PREVIEW_DIR + path.sep;
  const candidates = [];
  const normalized = path.posix.normalize(rel);
  const base = path.resolve(PREVIEW_DIR, `.${normalized.startsWith('/') ? normalized : `/${normalized}`}`);
  if (!base.startsWith(rootWithSep) && base !== PREVIEW_DIR) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  candidates.push(base);
  if (rel.endsWith('/')) candidates.push(path.join(base, 'index.html'));
  else if (!path.extname(base)) {
    candidates.push(path.join(base, 'index.html'));
    candidates.push(`${base}.html`);
  }

  let found = null;
  for (const candidate of candidates) {
    found = await tryFile(candidate);
    if (found) break;
  }
  if (!found) {
    const notFound = await tryFile(path.join(PREVIEW_DIR, '404.html'));
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    if (notFound) res.end(await fsp.readFile(notFound));
    else res.end('预览文件不存在，请回到后台重新点击预览');
    return;
  }
  const body = await fsp.readFile(found);
  res.writeHead(200, {
    'Content-Type': contentTypeFor(found),
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}
