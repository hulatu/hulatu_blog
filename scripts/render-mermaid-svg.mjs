#!/usr/bin/env node
/*
 * 把 Markdown 里的 mermaid 代码块预渲染成静态 SVG（明暗两份）。
 *
 * 背景：mermaid.min.js 约 3.6 MB。运行时按需加载的机制保留着（新写的
 * ```mermaid 代码块仍可用），但已定稿的演示图不值得让访问者背这个代价，
 * 所以在构建前离线渲染成 SVG，由 shortcode `mermaid-figure` 内联进页面，
 * 产出与运行时完全相同的 DOM（.mermaid-box > .mermaid-light/.mermaid-dark），
 * 复用 custom.css 里的既有样式，跟随深浅色切换。
 *
 * 用法：
 *   node scripts/render-mermaid-svg.mjs [文件...]
 *   支持两种输入：
 *   - .mmd 文件：一个文件一张图，文件名（去扩展名）即图名。推荐方式，
 *     源文件就放在 assets/images/mermaid/ 下与输出并列。
 *   - .md 文件：解析其中所有 ```mermaid 代码块，图名 = <slug>-<序号>。
 *     ⚠️ 序号按位置——在中间插图会顶位，记得同步改 .md 里的 shortcode 参数。
 *   不带参数时默认扫描 assets/images/mermaid/*.mmd。
 *
 * 输出：assets/images/mermaid/<slug>-<序号>-{light,dark}.svg
 *   slug 取文件名去扩展名；序号是该文件里第几个 mermaid 块。
 *   ⚠️ 名字按位置编号——在中间插图会把后续序号顶位，记得同步改 .md 里的
 *   shortcode 参数。渲染后重跑 hugo 让 shortcode 拿到新文件。
 *
 * 实现：起一个临时静态服务器托管 mermaid.min.js 和渲染页，
 * 用无头 Chromium 逐个加载并提取 SVG。不引入任何 npm 依赖。
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = path.join(ROOT, 'assets/js/vendor/mermaid.min.js');
const OUT_DIR = path.join(ROOT, 'assets/images/mermaid');
const MD_FILES = process.argv.slice(2).map(p => path.resolve(p));
const FILES = MD_FILES.length
  ? MD_FILES
  : fs.existsSync(path.join(ROOT, 'assets/images/mermaid'))
    ? fs.readdirSync(path.join(ROOT, 'assets/images/mermaid'))
        .filter(f => f.toLowerCase().endsWith('.mmd'))
        .map(f => path.join(ROOT, 'assets/images/mermaid', f))
    : [];

// 与站点 body 实际字体栈一致（custom.css 的 --font-primary 覆盖值）
const FONT_STACK = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Source Han Sans SC","Noto Sans CJK SC",sans-serif';

function fail(msg) {
  console.error('\n✗ ' + msg);
  process.exit(1);
}

if (!fs.existsSync(VENDOR)) fail(`找不到 ${path.relative(ROOT, VENDOR)}`);

// ── 1. 收集要渲染的图 ────────────────────────────────────────
const diagrams = [];
const mdFiles = [];
const mmdFiles = [];
for (const file of FILES) {
  if (/\.mmd$/i.test(file)) mmdFiles.push(file);
  else mdFiles.push(file);
}

// .mmd：一个文件一张图，文件名即图名
for (const file of mmdFiles) {
  const name = path.basename(file).replace(/\.mmd$/i, '');
  const src = fs.readFileSync(file, 'utf8').trim();
  if (src) diagrams.push({ name, src, file });
}

// .md：解析其中所有 ```mermaid 块，图名 = <slug>-<序号>
for (const file of mdFiles) {
  const md = fs.readFileSync(file, 'utf8');
  const slug = path.basename(file).replace(/\.(md|markdown)$/i, '');
  const blocks = [...md.matchAll(/^```mermaid\s*\n([\s\S]*?)^```\s*$/gm)];
  blocks.forEach((m, i) => {
    const src = m[1].trim();
    if (!src) return;
    diagrams.push({ name: `${slug}-${i + 1}`, src, file });
  });
}

if (!diagrams.length) {
  fail('没有找到可渲染的图。把 mermaid 源码存成 assets/images/mermaid/<图名>.mmd，或传入含 ```mermaid 块的 .md 文件。');
}
console.log(`解析到 ${diagrams.length} 个 mermaid 块：${diagrams.map(d => d.name).join(', ')}`);

// ── 2. 临时服务器：托管 mermaid 库 + 渲染页 ──────────────────
const RENDER_HTML = `<!doctype html><meta charset="utf-8">
<style>body{margin:0;font-family:${FONT_STACK}}</style>
<pre class="mermaid" id="hl-src"></pre>
<script src="/mermaid.min.js"><\/script>
<script>
window.__svg = null;
window.__err = null;
window.__stage = 'boot';
(async () => {
  try {
    const params = new URLSearchParams(location.search);
    const src = params.get('src') || '';
    for (let i = 0; i < 80; i++) { if (window.mermaid) break; await new Promise(r => setTimeout(r, 100)); }
    const m = window.mermaid;
    if (!m) throw new Error('mermaid 未加载');
    document.body.style.fontFamily = ${JSON.stringify(FONT_STACK)};
    const font = getComputedStyle(document.body).fontFamily;
    const cfg = theme => ({ startOnLoad: false, securityLevel: 'strict', theme, fontFamily: font });
    const withTimeout = (p, ms, label) => Promise.race([
      p,
      new Promise((_, rej) => setTimeout(() => rej(new Error(label + ' 超时(' + ms + 'ms)')), ms)),
    ]);
    window.__stage = 'parse';
    const ok = await m.parse(src, { suppressErrors: false });
    if (ok === false) throw new Error('语法解析失败');
    window.__stage = 'render-light';
    m.initialize(cfg('default'));
    const light = await withTimeout(m.render('mmd-light', src), 15000, 'light 渲染');
    window.__stage = 'render-dark';
    m.initialize(cfg('dark'));
    const dark = await withTimeout(m.render('mmd-dark', src), 15000, 'dark 渲染');
    document.getElementById('hl-src').outerHTML = light.svg;
    window.__stage = 'done';
    window.__svg = { light: light.svg, dark: dark.svg };
  } catch (e) {
    window.__err = '[' + window.__stage + '] ' + String(e && e.message || e);
  }
})();
</script>`;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/render.html') {
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    res.end(RENDER_HTML); return;
  }
  if (url === '/mermaid.min.js') {
    res.writeHead(200, { 'Content-Type': MIME['.js'] });
    fs.createReadStream(VENDOR).pipe(res); return;
  }
  res.writeHead(404); res.end('not found');
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ── 3. 无头 Chromium ─────────────────────────────────────────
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

const profile = fs.mkdtempSync(path.join('/tmp', 'hl-mermaid-'));
const port = 9700 + Math.floor(Math.random() * 400);
const chrome = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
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

const tab = await (await fetch(`${cdp}/json/new?about:blank`, { method: 'PUT' })).json();
const page = await connect(tab.webSocketDebuggerUrl);
await page.send('Page.enable');
await page.send('Runtime.enable');
const ev = async expression => (await page.send('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;

// 每次渲染开一个全新标签页：彻底隔离文档状态，避免读到上一个主题残留的变量
async function freshTab() {
  const t = await (await fetch(`${cdp}/json/new?about:blank`, { method: 'PUT' })).json();
  const p = await connect(t.webSocketDebuggerUrl);
  await p.send('Page.enable');
  await p.send('Runtime.enable');
  return { p, t };
}

// ── 4. 逐图渲染（明暗各一份） ────────────────────────────────
fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const d of diagrams) {
    const url = `${BASE}/render.html?src=${encodeURIComponent(d.src)}`;
    const { p, t } = await freshTab();
    const evaluate = async expression => (await p.send('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;
    await p.send('Page.navigate', { url });
    let svgPair = null;
    for (let i = 0; i < 80; i++) {
      await sleep(150);
      const state = await evaluate('({ s: window.__svg, e: window.__err, g: window.__stage })');
      if (state && state.e) { await fetch(`${cdp}/json/close/${t.id}`).catch(() => {}); fail(`渲染 ${d.name} 失败：${state.e}`); }
      if (state && state.s) { svgPair = state.s; break; }
    }
    await fetch(`${cdp}/json/close/${t.id}`).catch(() => {});
    if (!svgPair) fail(`渲染 ${d.name} 超时（stage 见上方错误或页面未响应）`);
    for (const theme of ['light', 'dark']) {
      const out = path.join(OUT_DIR, `${d.name}-${theme}.svg`);
      fs.writeFileSync(out, svgPair[theme]);
      console.log(`  ✓ ${path.relative(ROOT, out)}  ${(Buffer.byteLength(svgPair[theme]) / 1024).toFixed(1)} KB`);
    }
  }

console.log(`\n✓ 完成。下一步：重跑 hugo，shortcode mermaid-figure 会内联这些 SVG。`);
page.close();
chrome.kill();
server.close();
await fetch(`${cdp}/json/close/${tab.id}`).catch(() => {});
process.exit(0);
