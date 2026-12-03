#!/usr/bin/env node
/*
 * 生成 assets/css/critical-{home,list,single}.css —— 按页面类型拆分的首屏关键样式。
 *
 * 做法：起一个本地静态服务器托管构建产物，用无头 Chromium 逐页测量
 * 「哪些 CSS 规则命中了视口内的元素」，把命中的规则按源顺序拼成一份 CSS。
 * 它会被内联进 <head>（layouts/partials/custom_head.html 按 .Kind 选文件），
 * 完整样式表仍然异步加载。
 *
 * 用法：
 *   hugo --minify -d public          # 先构建
 *   node scripts/gen-critical-css.mjs
 *
 * 分桶：
 * - home   ：首页。
 * - list   ：archive / weekly / categories / tags / posts 等列表页。
 * - single ：文章与内容页（about / tools / run 等 .Kind=page）。
 * 每桶内在 1280、768、390 三个宽度以及明暗两种主题下取样，取并集。
 * 这样每个页面只内联自己类型需要的首屏规则，而不是全站并集。
 *
 * 浏览器优先用 CHROME_BIN；否则在 macOS 常见路径里找 Chrome / Chromium / Helium / Edge。
 * 生成的 CSS 只保证「首屏」一致，完整样式加载后页面会补齐其余部分。
 * - @media print 的规则一律不内联（与首次绘制无关）。
 * - 改过 assets/css/*.css 或新增首屏组件之后要重跑，否则新样式会在首屏闪一下。
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_DIR = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'public');

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

const sleep = ms => new Promise(r => setTimeout(r, ms));

function fail(msg) {
  console.error('\n✗ ' + msg);
  process.exit(1);
}

if (!fs.existsSync(path.join(SITE_DIR, 'index.html'))) {
  fail(`没有找到构建产物：${SITE_DIR}\n  先跑 hugo --minify -d public`);
}

// ── 1. 分桶选页面 ────────────────────────────────────────────
function firstDir(parent, filter = () => true) {
  if (!fs.existsSync(parent)) return null;
  const hit = fs.readdirSync(parent).filter(d => filter(path.join(parent, d))).sort()[0];
  return hit ? path.join(parent, hit) : null;
}

// 文章页是 /posts/YYYY/MM/DD/slug/index.html，要递归找
function findPost(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (!fs.statSync(full).isDirectory()) continue;
    if (fs.existsSync(path.join(full, 'index.html'))) return full;
    const deeper = findPost(full);
    if (deeper) return deeper;
  }
  return null;
}

function existing(paths) {
  return paths.filter(p => fs.existsSync(path.join(SITE_DIR, p)));
}

const tag = firstDir(path.join(SITE_DIR, 'tags'), d => fs.existsSync(path.join(d, 'index.html')));
const post = findPost(path.join(SITE_DIR, 'posts'));

const BUCKETS = [
  { name: 'home', pages: existing(['/index.html']) },
  {
    name: 'list',
    pages: existing([
      '/archive/index.html',
      '/weekly/index.html',
      '/categories/index.html',
      '/posts/index.html',
      tag ? '/' + path.relative(SITE_DIR, tag).split(path.sep).join('/') + '/index.html' : null,
    ].filter(Boolean)),
  },
  { name: 'single', pages: post ? existing(['/' + path.relative(SITE_DIR, post).split(path.sep).join('/') + '/index.html']) : [] },
].map(b => ({ ...b, pages: b.pages.map(p => p.startsWith('/') ? p : '/' + p) }));

const usableBuckets = BUCKETS.filter(b => b.pages.length > 0);
if (usableBuckets.length < 2) fail('构建产物里找不到足够的页面样本');

// ── 2. 静态服务器 ────────────────────────────────────────────
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(SITE_DIR, url);
  if (url.endsWith('/')) file = path.join(file, 'index.html');
  if (!file.startsWith(SITE_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ── 3. 启动浏览器 ────────────────────────────────────────────
const CANDIDATES = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Helium.app/Contents/MacOS/Helium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const bin = CANDIDATES.find(p => fs.existsSync(p));
if (!bin) fail('找不到 Chromium 内核浏览器，可用 CHROME_BIN=/path/to/chrome 指定');

const profile = fs.mkdtempSync(path.join('/tmp', 'hl-critical-'));
const port = 9333 + Math.floor(Math.random() * 400);
const chrome = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

let cdp;
for (let i = 0; i < 60; i++) {
  try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) { cdp = `http://127.0.0.1:${port}`; break; } } catch {}
  await sleep(250);
}
if (!cdp) { chrome.kill(); fail('浏览器没能在 15 秒内起来'); }

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0; const pending = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    ws.onerror = () => reject(new Error('CDP 连接失败'));
    ws.onopen = () => resolve({
      send: (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); }),
      close: () => ws.close(),
    });
  });
}

// ── 5. 逐桶取样并输出 ────────────────────────────────────────
async function measureBucket(bucket) {
  const union = new Set();
  let flatRef = null;
  let totalRules = 0;

  for (const p of bucket.pages) {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    // Chrome 偶尔会因为站点的 speculation rules 把一次导航报成 ERR_ABORTED；重试，并确认真的换页了
    for (let attempt = 0; attempt < 3; attempt++) {
      const nav = await page.send('Page.navigate', { url: BASE + p + '?cb=' + Date.now() + '&a=' + attempt });
      await sleep(1200);
      const here = await ev('location.pathname');
      if (!nav.result?.errorText && here === p) break;
      if (attempt === 2) console.warn(`  ⚠ ${p} 导航不稳定（停在 ${here}），本次取样可能不准`);
    }
    if (process.env.DEBUG_CRITICAL) console.log('   NAV', p, 'at', await ev('location.pathname'));

    // 完整样式表是异步加载的：先确认它已就位，否则量到的是空表
    await ev(`(() => { const l = document.querySelector('link[rel="preload"][as="style"]'); if (l) { l.rel = 'stylesheet'; } })()`);
    for (let i = 0; i < 40; i++) {
      const ok = await ev(`[...document.styleSheets].some(s => s.href && /main\\.min\\./.test(s.href) && s.cssRules.length > 100)`);
      if (ok) break;
      await sleep(150);
    }
    await sleep(300);

    totalRules = await ev(SETUP);
    const marks = [...await ev('window.__mark()')];
    if (process.env.DEBUG_CRITICAL) {
      console.log('   DEBUG', await ev(`({path:location.pathname, archive:!!document.querySelector('.archive-browse'), marked:window.__flat.filter((r,i)=>window.__hit.has(i)).map(r=>r.sel).filter(s=>s.includes('archive'))})`));
    }

    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await sleep(350);
    marks.push(...await ev('window.__mark()'));

    await page.send('Emulation.setDeviceMetricsOverride', { width: 768, height: 1024, deviceScaleFactor: 1, mobile: true });
    await sleep(350);
    marks.push(...await ev('window.__mark()'));

    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(250);
    marks.push(...await ev(`document.documentElement.setAttribute('data-theme','dark'); window.__mark()`));
    await ev(`document.documentElement.setAttribute('data-theme','light')`);

    flatRef = await ev('window.__flat');
    for (const i of marks) {
      const r = flatRef[i];
      if (r) union.add(r.media + '||' + r.sel + '||' + r.text);
    }
    console.log(`  [${bucket.name}] ${p.replace('/index.html', '/')}  命中 ${new Set(marks).size} 条`);
  }

  if (!flatRef || !flatRef.length) fail(`桶 ${bucket.name} 没取到任何规则，检查构建产物里的 CSS 是否正常`);

  const picked = flatRef.filter(r =>
    union.has(r.media + '||' + r.sel + '||' + r.text) &&
    !/print/i.test(r.media)   // 打印样式与首次绘制无关，不进内联
  );
  const parts = [];
  let cur = null;
  for (const p of picked) {
    if (p.media !== cur) { if (cur) parts.push('}'); if (p.media) parts.push('@media ' + p.media + '{'); cur = p.media; }
    parts.push(p.text);
  }
  if (cur) parts.push('}');

  const header = `/* 首屏关键样式 · ${bucket.name} 桶（自动生成，不要手改）
 *
 * 用途：${bucket.name} 类页面的 <head> 内联，让首次绘制不再等 css/main.min.*.css 的往返。
 * custom_head.html 按 .Kind 选择 home / list / single 之一，每个页面只内联自己类型的规则。
 * 完整样式表仍会异步加载，本文件只覆盖首屏可见元素。
 *
 * 生成：hugo --minify -d public && node scripts/gen-critical-css.mjs
 * 什么时候要重跑：改了 theme.css / custom.css / upgrade.css，或新增了首屏组件。
 * 忘了重跑不会报错，只会让新样式在首屏闪一下（FOUC），完整样式加载后自动补上。
 */
`;
  const css = header + parts.join('\n');
  const out = path.join(ROOT, 'assets/css/critical-' + bucket.name + '.css');
  fs.writeFileSync(out, css);
  console.log(`✓ ${path.relative(ROOT, out)}  ${picked.length}/${totalRules} 条规则  ${(Buffer.byteLength(css) / 1024).toFixed(1)} KB`);
}

// ── 4. CDP 探针（供 measureBucket 在页面上下文里执行） ────────
const SETUP = `(() => {
  const sheets = [...document.styleSheets].filter(s => s.href && /main\\.min\\./.test(s.href));
  window.__flat = [];
  function walk(rules, media) {
    for (const r of rules) {
      if (r.type === 4) walk(r.cssRules, media ? media + ' and ' + r.conditionText : r.conditionText);
      else if (r.type === 12 || r.type === 5) walk(r.cssRules, media);
      else if (r.type === 1) window.__flat.push({ media: media || '', sel: r.selectorText, text: r.cssText });
    }
  }
  for (const s of sheets) { try { walk(s.cssRules, ''); } catch (e) {} }
  window.__hit = new Set();
  window.__mark = function () {
    for (let i = 0; i < window.__flat.length; i++) {
      let sel = window.__flat[i].sel
        .replace(/::[a-zA-Z-]+(\\([^)]*\\))?/g, '')
        .replace(/:(hover|focus-visible|focus-within|focus|active|visited|target|checked)\\b/g, '');
      if (!sel.trim()) continue;
      try {
        for (const el of document.querySelectorAll(sel)) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight) { window.__hit.add(i); break; }
          if (r.width === 0 && r.height === 0 && el.parentElement) {
            const pr = el.parentElement.getBoundingClientRect();
            if (pr.height > 0 && pr.bottom > 0 && pr.top < innerHeight) { window.__hit.add(i); break; }
          }
        }
      } catch (e) {}
    }
    return [...window.__hit];
  };
  return window.__flat.length;
})()`;

const tab = await (await fetch(`${cdp}/json/new?about:blank`, { method: 'PUT' })).json();
const page = await connect(tab.webSocketDebuggerUrl);
await page.send('Page.enable');
await page.send('Runtime.enable');
await page.send('Network.enable');
await page.send('Network.setCacheDisabled', { cacheDisabled: true });
const ev = async expression => (await page.send('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;


// ── 5. 执行：逐桶取样并输出 ─────────────────────────────────
for (const bucket of usableBuckets) {
  await measureBucket(bucket);
}

page.close();
chrome.kill();
server.close();
await fetch(`${cdp}/json/close/${tab.id}`).catch(() => {});
process.exit(0);
