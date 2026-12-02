#!/usr/bin/env node

const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let sharp;
try {
  sharp = require('sharp');
} catch (e) {
  console.error('找不到 sharp。请设置 NODE_PATH 指向装着 sharp 的 node_modules，例如：');
  console.error('  NODE_PATH=/Users/hulatu/.workbuddy-ai/binaries/node/workspace/node_modules node scripts/gen-og.js');
  process.exit(1);
}

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'static', 'images', 'og');
const SITE_OUT = path.join(ROOT, 'static', 'images', 'share.png');
const CACHE_FILE = path.join(ROOT, 'resources', 'og-cache.json');
const PNG_OPTS = { compressionLevel: 9, palette: true };

const PAPER = '#FCFCFA';
const INK = '#111315';
const MUTED = '#6B7280';
const LINE = '#E5E7EB';

const SANS = 'Verdana, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
const MONO = 'Menlo, "SF Mono", Consolas, monospace';

const W = 1200;
const H = 630;
const PAD = 80;

function vlen(s) {
  let n = 0;
  for (const ch of s) n += ch.codePointAt(0) < 256 ? 0.55 : 1;
  return n;
}

function pickSize(v) {
  if (v <= 12) return { size: 76, perLine: 13 };
  if (v <= 24) return { size: 66, perLine: 15 };
  if (v <= 42) return { size: 54, perLine: 19 };
  return { size: 44, perLine: 23 };
}

function wrap(text, perLine, maxLines) {
  const lines = [];
  let cur = '';
  let w = 0;
  for (const ch of text) {
    const cw = ch.codePointAt(0) < 256 ? 0.55 : 1;
    if (w + cw > perLine && cur) {
      lines.push(cur);
      cur = '';
      w = 0;
    }
    cur += ch;
    w += cw;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].slice(0, -1) + '…';
    return kept;
  }
  return lines;
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ogSvg({ title, date }) {
  const { size, perLine } = pickSize(vlen(title));
  const lines = wrap(title, perLine, 3);
  const lineH = Math.round(size * 1.36);

  const firstY = Math.round(372 - ((lines.length - 1) * lineH) / 2 + size * 0.34);

  const titleSvg = lines
    .map(
      (l, i) =>
        `<text x="${PAD}" y="${firstY + i * lineH}" font-family='${SANS}' font-size="${size}" fill="${INK}">${esc(l)}</text>`
    )
    .join('\n');

  const dash = 'stroke-dasharray="3 3"';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<line x1="${PAD}" y1="72" x2="${W - PAD}" y2="72" stroke="${LINE}" stroke-width="1.5" ${dash}/>
<text x="${PAD}" y="146" font-family='${SANS}' font-size="23" letter-spacing="3" fill="${MUTED}">胡拉图说</text>
${titleSvg}
<line x1="${PAD}" y1="505" x2="${W - PAD}" y2="505" stroke="${LINE}" stroke-width="1.5" ${dash}/>
<text x="${PAD}" y="562" font-family='${MONO}' font-size="25" fill="${MUTED}">${esc(date)}</text>
<text x="${W - PAD}" y="562" text-anchor="end" font-family='${MONO}' font-size="22" fill="${MUTED}">hulatu.com</text>
</svg>`;
}

function siteSvg() {
  const dash = 'stroke-dasharray="3 3"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<line x1="${PAD}" y1="72" x2="${W - PAD}" y2="72" stroke="${LINE}" stroke-width="1.5" ${dash}/>
<text x="${PAD}" y="146" font-family='${SANS}' font-size="23" letter-spacing="3" fill="${MUTED}">个人博客</text>
<text x="${PAD}" y="352" font-family='${SANS}' font-size="96" letter-spacing="4" fill="${INK}">胡拉图说</text>
<text x="${PAD}" y="428" font-family='${SANS}' font-size="34" fill="${MUTED}">记录思考、分享日常、观察生活</text>
<line x1="${PAD}" y1="505" x2="${W - PAD}" y2="505" stroke="${LINE}" stroke-width="1.5" ${dash}/>
<text x="${PAD}" y="562" font-family='${SANS}' font-size="24" fill="${MUTED}">运动、健康、成长、科研与工具折腾</text>
<text x="${W - PAD}" y="562" text-anchor="end" font-family='${MONO}' font-size="22" fill="${MUTED}">hulatu.com</text>
</svg>`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQ = false;
      } else field += c;
    } else if (c === '"') {
      inQ = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') {
      field += c;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function loadArticles() {
  const out = execFileSync('/opt/homebrew/bin/hugo', ['list', 'all'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const rows = parseCsv(out);
  const head = rows[0];
  const idx = (name) => head.indexOf(name);
  const iP = idx('path');
  const iS = idx('slug');
  const iT = idx('title');
  const iD = idx('date');
  const iK = idx('kind');
  const iSec = idx('section');

  return rows
    .slice(1)
    .filter((r) => r.length > iSec)
    .filter((r) => r[iK] === 'page' && (r[iSec] === 'posts' || r[iSec] === 'weekly'))
    .map((r) => ({
      path: r[iP],
      slug: r[iS],
      title: r[iT],
      date: (r[iD] || '').slice(0, 10),
    }))
    .filter((a) => a.slug && a.title);
}

async function main() {
  const args = process.argv.slice(2);
  const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7);
  const force = args.includes('--force');
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.slice(8)) : 0;

  let arts = loadArticles();
  if (only) arts = arts.filter((a) => a.slug === only);
  if (limit) arts = arts.slice(0, limit);

  if (!arts.length) {
    console.log('没有匹配的文章。');
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  let cache = {};
  if (!force) {
    try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch (e) { cache = {}; }
  }
  let skipped = 0;

  const t0 = Date.now();
  let total = 0;
  const bad = [];
  let sizeSeen = '';

  for (const a of arts) {
    if (/[^\x20-\x7e]/.test(a.slug)) {
      bad.push(a);
      continue;
    }
    const svg = ogSvg(a);
    const out = path.join(OUT_DIR, `${a.slug}.png`);
    const key = crypto.createHash('sha1').update(svg).update(JSON.stringify(PNG_OPTS)).digest('hex');
    if (cache[a.slug] === key && fs.existsSync(out)) {
      skipped++;
      continue;
    }

    const info = await sharp(Buffer.from(svg))
      .png(PNG_OPTS)
      .toFile(out);
    cache[a.slug] = key;
    total += info.size;
    if (!sizeSeen) sizeSeen = `${info.width}×${info.height}`;
  }

  let siteMade = false;
  if (!only && !limit) {
    const svg = siteSvg();
    const key = crypto.createHash('sha1').update(svg).update(JSON.stringify(PNG_OPTS)).digest('hex');
    if (!(cache.__site__ === key && fs.existsSync(SITE_OUT))) {
      await sharp(Buffer.from(svg)).png(PNG_OPTS).toFile(SITE_OUT);
      cache.__site__ = key;
      siteMade = true;
    }
  }

  const ms = Date.now() - t0;
  try {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0));
  } catch (e) {
    console.warn('写缓存失败（不影响这次生成）：', e.message);
  }
  const made = arts.length - bad.length - skipped;
  console.log(`生成 ${made} 张${skipped ? `，未变跳过 ${skipped} 张` : ''}${made ? `，尺寸 ${sizeSeen || '—'}，共 ${(total / 1024 / 1024).toFixed(2)} MB` : ''}，用时 ${ms} ms`);
  console.log(`输出目录：${path.relative(ROOT, OUT_DIR)}`);
  if (siteMade) console.log(`站点兜底卡：${path.relative(ROOT, SITE_OUT)}`);
  if (bad.length) {
    console.log(`\n⚠️  ${bad.length} 篇没有英文 slug，已跳过（图名会带中文，进 URL 要转义）：`);
    for (const b of bad) console.log(`   ${b.path}`);
    console.log('   给这些文章的 front matter 补一个 slug: "some-english-slug" 再重跑。');
  }
}

main().catch((e) => {
  console.error('失败：', e.message);
  process.exit(1);
});
