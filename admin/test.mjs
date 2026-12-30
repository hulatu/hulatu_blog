#!/usr/bin/env node
// 后台接口端到端测试：node admin/test.mjs
// 会启动一个临时服务（随机端口 + 测试密码），在真实仓库上创建 / 修改 / 删除测试数据，
// 结束时恢复原状（包括 scripts/check-content.py 的分类白名单与回收站条目）。

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_CONTENT = path.join(ROOT, 'scripts', 'check-content.py');
const TRASH_DIR = path.join(ROOT, 'admin', '.trash');
const PREVIEW_DIR = path.join(ROOT, 'admin', '.preview');
const PASSWORD = 'test-password-123';
const PORT = 8800 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;

let passed = 0;
let failed = 0;
function check(condition, label, extra = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    console.log(`  ✗ ${label}${extra ? ` — ${extra}` : ''}`);
  }
}

let cookie = '';
async function request(method, urlPath, { body, headers = {}, auth = true, raw = false } = {}) {
  const h = { ...headers };
  if (auth && cookie) h.Cookie = cookie;
  if (method !== 'GET' && method !== 'HEAD') {
    h['X-Admin-Request'] = '1';
    if (body !== undefined) h['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  if (raw) return res;
  let data = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}

const pid = (id) => `/api/posts/${encodeURIComponent(id)}`;

// fetch 会剥掉 Origin 这类禁用头，测跨站拦截时用原生 http 发请求。
function rawStatus(method, urlPath, headers) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: urlPath, method, headers }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end();
  });
}

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/session`);
      if (res.ok) return true;
    } catch {
      // 还没起来
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
}

const whitelistBefore = fs.readFileSync(CHECK_CONTENT, 'utf8');
const runTag = Date.now().toString(36);
const postTitle = `后台自动化测试文章 ${runTag}`;
const postSlug = `admin-test-${runTag}`;
const createdIds = [];
const createdTrash = new Set();
let categoryCreated = false;

const server = spawn(process.execPath, [path.join(ROOT, 'admin', 'server.mjs')], {
  cwd: ROOT,
  env: { ...process.env, ADMIN_PORT: String(PORT), ADMIN_PASSWORD: PASSWORD },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (c) => (serverLog += c.toString()));
server.stderr.on('data', (c) => (serverLog += c.toString()));

async function cleanup() {
  try {
    // 删除测试文章（若还在）
    for (const id of createdIds) {
      const file = path.join(ROOT, 'content', id);
      if (fs.existsSync(file)) fs.rmSync(file);
    }
    // 删除测试分类目录（若还在）
    for (const dir of fs.existsSync(path.join(ROOT, 'content', 'categories')) ? fs.readdirSync(path.join(ROOT, 'content', 'categories')) : []) {
      if (dir.startsWith('测试分类')) fs.rmSync(path.join(ROOT, 'content', 'categories', dir), { recursive: true, force: true });
    }
    const trashCats = path.join(TRASH_DIR, 'categories');
    if (fs.existsSync(trashCats)) {
      for (const dir of fs.readdirSync(trashCats)) {
        if (dir.includes('测试分类')) fs.rmSync(path.join(trashCats, dir), { recursive: true, force: true });
      }
      if (fs.readdirSync(trashCats).length === 0) fs.rmdirSync(trashCats);
    }
    // 恢复白名单
    if (fs.readFileSync(CHECK_CONTENT, 'utf8') !== whitelistBefore) {
      fs.writeFileSync(CHECK_CONTENT, whitelistBefore);
    }
    // 清掉测试产生的回收站条目
    if (fs.existsSync(TRASH_DIR)) {
      for (const name of fs.readdirSync(TRASH_DIR)) {
        if (!name.endsWith('.json')) continue;
        try {
          const rec = JSON.parse(fs.readFileSync(path.join(TRASH_DIR, name), 'utf8'));
          if (createdIds.includes(rec.id) || String(rec.title).includes(runTag)) {
            fs.rmSync(path.join(TRASH_DIR, name));
          }
        } catch {
          // 忽略
        }
      }
      if (fs.readdirSync(TRASH_DIR).length === 0) fs.rmdirSync(TRASH_DIR);
    }
  } catch (err) {
    console.error('清理失败：', err.message);
  }
}

async function main() {
  console.log(`启动测试服务：${BASE}`);
  const ready = await waitForServer();
  if (!ready) {
    console.error('服务没有启动：\n' + serverLog);
    process.exit(1);
  }

  console.log('\n[1] 登录与鉴权');
  {
    let res = await request('GET', '/api/session', { auth: false });
    check(res.status === 200 && res.data.authenticated === false, '未登录时 /api/session 返回未认证');

    res = await request('GET', '/api/posts', { auth: false });
    check(res.status === 401, '未登录访问 /api/posts 返回 401');

    res = await request('GET', '/api/overview', { auth: false });
    check(res.status === 401, '未登录访问 /api/overview 返回 401');

    res = await request('POST', '/api/login', { body: { password: 'wrong' }, auth: false });
    check(res.status === 401 && /密码/.test(res.data.error), '错误密码登录被拒绝');

    res = await request('POST', '/api/login', { body: { password: PASSWORD }, auth: false });
    check(res.status === 200 && res.data.ok === true && cookie.startsWith('admin_session='), '正确密码登录成功并下发 HttpOnly 会话 Cookie');
    check(/HttpOnly/i.test(res.headers.get('set-cookie') || '') && /SameSite=Strict/i.test(res.headers.get('set-cookie') || ''), 'Cookie 带 HttpOnly 与 SameSite=Strict');

    res = await request('GET', '/api/session');
    check(res.status === 200 && res.data.authenticated === true, '登录后 /api/session 返回已认证');

    // 缺少自定义请求头 → 403
    res = await fetch(`${BASE}/api/categories`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'x', description: 'y', weight: 1 }) });
    check(res.status === 403, '写接口缺少 X-Admin-Request 头被拒绝（403）');

    // 跨站 Origin → 403
    const crossOriginStatus = await rawStatus('POST', '/api/logout', {
      Cookie: cookie,
      'X-Admin-Request': '1',
      Origin: 'https://evil.example',
      Host: `127.0.0.1:${PORT}`,
    });
    check(crossOriginStatus === 403, '跨站 Origin 的写请求被拒绝（403）');
    res = await request('GET', '/api/session');
    check(res.data.authenticated === true, '跨站请求没有破坏当前会话');
  }

  console.log('\n[2] 概览与文章列表');
  {
    const res = await request('GET', '/api/overview');
    check(res.status === 200 && res.data.counts.total >= 152, `概览返回文章总数（${res.data?.counts?.total}）`);
    check(res.data.counts.published + res.data.counts.draft + res.data.counts.scheduled === res.data.counts.total, '状态计数之和等于总数');
    check(res.data.categories >= 8, '概览包含分类数');
    check(res.data.git && typeof res.data.git.changedCount === 'number', '概览包含 git 状态');

    const list = await request('GET', '/api/posts');
    check(list.status === 200 && list.data.posts.length >= 152, `文章列表返回 ${list.data?.posts?.length} 篇`);
    const sample = list.data.posts.find((p) => p.id === 'posts/2025 年度总结.md');
    check(Boolean(sample && sample.title === '2025 年度总结' && sample.slug === 'summary-2025' && sample.status === 'published' && sample.categories.includes('记录')), '文章元信息解析正确（标题 / slug / 状态 / 分类）');
  }

  console.log('\n[3] 新建文章与校验');
  let id = '';
  {
    let res = await request('POST', '/api/posts', { body: { section: 'posts', title: '', slug: 'bad slug', date: '', summary: '', description: '', categories: [], tags: [], draft: true, body: '#### 四级标题' } });
    check(res.status === 422 && Array.isArray(res.data.details) && res.data.details.length >= 5, `缺字段 / 非法 slug / 四级标题被一次性报出（${res.data?.details?.length} 条）`);
    check(res.data.details.some((d) => d.includes('标题')), '校验提示包含标题');
    check(res.data.details.some((d) => d.includes('slug')), '校验提示包含 slug');
    check(res.data.details.some((d) => d.includes('分类')), '校验提示包含分类');
    check(res.data.details.some((d) => d.includes('四级')), '校验提示包含四级标题');

    res = await request('POST', '/api/posts', { body: { section: 'weekly', title: '#99 发条周刊 | 测试', slug: 'weekly-bad', date: '2026-12-30T10:00', summary: 's', description: 'd', categories: [], tags: [], draft: true, body: '' } });
    check(res.status === 422 && res.data.details.some((d) => d.includes('newsletter-N')), '周刊 slug 必须符合 newsletter-N');

    res = await request('POST', '/api/posts', { body: { section: 'posts', title: postTitle, slug: 'summary-2025', date: '2026-12-30T10:00', summary: 's', description: 'd', categories: ['工具'], tags: [], draft: true, body: '' } });
    check(res.status === 422 && res.data.details.some((d) => d.includes('占用')), '重复 slug 被拒绝');

    res = await request('POST', '/api/posts', { body: { section: 'posts', title: postTitle, slug: postSlug, date: '2026-12-30T10:00', summary: '自动化测试摘要', description: '自动化测试描述', categories: ['不存在的分类'], tags: [], draft: true, body: '' } });
    check(res.status === 422 && res.data.details.some((d) => d.includes('未知分类')), '未知分类被拒绝');

    res = await request('POST', '/api/posts', {
      body: {
        section: 'posts',
        title: postTitle,
        slug: postSlug,
        date: '2026-12-30T10:00',
        summary: '自动化测试摘要',
        description: '自动化测试描述',
        categories: ['工具'],
        tags: ['测试标签', '写作'],
        featured: true,
        draft: true,
        body: '## 第一节\n\n这是**自动化测试**正文。\n',
      },
    });
    check(res.status === 201 && res.data.post && res.data.post.draft === true && res.data.post.status === 'draft', '创建草稿成功（201，状态为草稿）');
    id = res.data.post?.id;
    if (id) createdIds.push(id);
    check(Boolean(id && id.startsWith('posts/')), `生成文件：content/${id}`);
    const file = path.join(ROOT, 'content', id || '');
    const text = id && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    check(/^draft: true$/m.test(text) && /^tags: \["测试标签", "写作"\]$/m.test(text) && /^categories: \["工具"\]$/m.test(text), '写入的 front matter 符合约定（draft / tags / categories）');
    check(/^date: 2026-12-30T10:00:00\+08:00$/m.test(text), '无时区的日期自动补全秒与时区');

    res = await request('POST', '/api/posts', { body: { section: 'posts', title: postTitle, slug: postSlug, date: '2026-12-30T10:00', summary: 's', description: 'd', categories: ['工具'], tags: [], draft: true, body: '' } });
    check(res.status === 422, '同一 slug 再次创建被拒绝');

    // 标签校验
    const manyTags = Array.from({ length: 9 }, (_, i) => `标签${i}`);
    res = await request('POST', '/api/posts', { body: { section: 'posts', title: postTitle, slug: postSlug + '-tags', date: '2026-12-30T10:00', summary: 's', description: 'd', categories: ['工具'], tags: [...manyTags, '标签0', '这'.repeat(25)], draft: true, body: '' } });
    check(res.status === 422 && res.data.details.some((d) => d.includes('最多 8 个')) && res.data.details.some((d) => d.includes('超过 24')) && res.data.details.some((d) => d.includes('重复')), '标签数量 / 长度 / 重复校验生效');
    check(!fs.existsSync(path.join(ROOT, 'content', 'posts', `${postTitle}-2.md`)), '校验失败不会留下半成品文件');
  }

  console.log('\n[3b] 新建周刊（brief 与 newsletter-N）');
  let weeklyId = '';
  {
    let res = await request('POST', '/api/posts', {
      body: {
        section: 'weekly',
        title: `#999 发条周刊 | 自动化测试 ${runTag}`,
        slug: 'newsletter-999',
        date: '2026-12-30T12:00',
        summary: '周刊摘要',
        description: '周刊描述',
        categories: [],
        tags: ['测试周刊标签'],
        draft: true,
        brief: { observe: '这周的生活', idea: '', read: '读到的内容', use: '' },
        body: '## 本周生活\n\n周刊正文。\n',
      },
    });
    check(res.status === 201 && res.data.post?.section === 'weekly' && res.data.post.status === 'draft', '创建周刊草稿成功（分类可为空）');
    weeklyId = res.data.post?.id || '';
    if (weeklyId) createdIds.push(weeklyId);
    const file = weeklyId ? path.join(ROOT, 'content', weeklyId) : '';
    const text = file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    check(/^brief:\n  observe: "这周的生活"\n  read: "读到的内容"$/m.test(text), 'brief 只写入填了的字段');
    check(!/^categories:/m.test(text) || /^categories: \[\]$/m.test(text), '周刊不填分类时写入空数组');

    res = await request('POST', pid(weeklyId) + '/preview', { body: {} });
    check(res.status === 200 && res.data.url.includes('/posts/2026/12/30/newsletter-999/'), `周刊也能预览：${res.data?.url}`);

    res = await request('DELETE', pid(weeklyId));
    check(res.status === 200 && !fs.existsSync(path.join(ROOT, 'content', weeklyId)), '删除测试周刊');
  }

  console.log('\n[4] 读取、编辑、发布、下线');
  {
    let res = await request('GET', pid(id));
    check(res.status === 200 && res.data.post.body.includes('自动化测试') && res.data.post.tags.length === 2, '读取文章详情（正文与标签）');

    res = await request('PUT', pid(id), {
      body: {
        title: postTitle + '（已修改）',
        slug: postSlug,
        date: '2026-12-30T10:00',
        summary: '修改后的摘要',
        description: '修改后的描述',
        categories: ['工具'],
        tags: ['测试标签'],
        featured: false,
        draft: true,
        body: '## 修改后的正文\n\n更新于自动化测试。\n',
      },
    });
    check(res.status === 200 && res.data.post.title.endsWith('（已修改）') && res.data.post.tags.length === 1, '编辑保存成功');

    res = await request('POST', pid(id) + '/publish', { body: {} });
    check(res.status === 200 && res.data.post.draft === false && res.data.post.status === 'published', '发布后 draft=false，状态为已发布');

    res = await request('POST', pid(id) + '/unpublish', { body: {} });
    check(res.status === 200 && res.data.post.draft === true && res.data.post.status === 'draft', '下线后回到草稿');

    // 排期：未来时间 + 发布
    res = await request('PUT', pid(id), {
      body: { ...res.data.post, date: '2030-01-01T08:00', draft: false },
    });
    check(res.status === 200 && res.data.post.status === 'scheduled', '未来日期且已发布时识别为已排期');
    res = await request('PUT', pid(id), { body: { ...res.data.post, date: '2026-12-30T10:00', draft: true } });
    check(res.status === 200 && res.data.post.status === 'draft', '改回草稿与当前日期');

    res = await request('GET', pid('posts/../../etc/passwd'));
    check(res.status === 400 || res.status === 404, '路径穿越的文章标识被拒绝');
    res = await request('GET', pid('posts/不存在的文章.md'));
    check(res.status === 404, '不存在的文章返回 404');
  }

  console.log('\n[5] 预览');
  {
    let res = await request('POST', pid(id) + '/preview', { body: {} });
    check(res.status === 200 && typeof res.data.url === 'string' && res.data.url.startsWith('/p/posts/'), `草稿也能生成预览：${res.data?.url}`);
    const previewUrl = res.data.url;
    if (previewUrl) {
      const page = await fetch(`${BASE}${previewUrl}`);
      const html = await page.text();
      check(page.status === 200 && html.includes('修改后的正文'), '预览页返回 200 且包含最新正文');
      check(html.includes('/p/favicon.svg'), '预览页资源指向 /p/ 子路径');
    }
    res = await fetch(`${BASE}/p/..%2F..%2Fetc%2Fpasswd`);
    check(res.status === 403 || res.status === 404 || res.status === 400, '预览静态服务的路径穿越被拒绝');
  }

  console.log('\n[6] 标签管理');
  {
    let res = await request('GET', '/api/tags');
    const tag = res.data.tags.find((t) => t.name === '测试标签');
    check(Boolean(tag && tag.count === 1), '标签列表汇总标签与篇数');

    res = await request('POST', '/api/tags/rename', { body: { from: '测试标签', to: '自动化标签' } });
    check(res.status === 200 && res.data.changed === 1 && res.data.tags.some((t) => t.name === '自动化标签') && !res.data.tags.some((t) => t.name === '测试标签'), '重命名标签同步更新文章');
    res = await request('GET', pid(id));
    check(res.data.post.tags.includes('自动化标签'), '文章 front matter 里的标签已更新');

    res = await request('POST', '/api/tags/delete', { body: { name: '自动化标签' } });
    check(res.status === 200 && res.data.changed === 1, '删除标签同步更新文章');
    res = await request('GET', pid(id));
    check(res.data.post.tags.length === 0, '文章里的标签已被移除');
    const file = fs.readFileSync(path.join(ROOT, 'content', id), 'utf8');
    check(!/^tags:/m.test(file), '空标签不写入 front matter');

    res = await request('POST', '/api/tags/delete', { body: { name: '不存在的标签' } });
    check(res.status === 404, '删除不存在的标签返回 404');
  }

  console.log('\n[7] 分类管理');
  {
    const catName = '测试分类' + runTag.slice(-2);
    let res = await request('POST', '/api/categories', { body: { name: catName, description: '自动化测试用的临时分类', weight: 95 } });
    categoryCreated = true;
    check(res.status === 201 && res.data.categories.some((c) => c.name === catName && c.weight === 95 && c.description.includes('自动化')), '新建分类成功');
    check(fs.existsSync(path.join(ROOT, 'content', 'categories', catName, '_index.md')), '写入 content/categories/<分类>/_index.md');
    check(fs.readFileSync(CHECK_CONTENT, 'utf8').includes(`"${catName}"`), '新分类同步进 check-content.py 白名单');

    res = await request('POST', '/api/categories', { body: { name: catName, description: '重复', weight: 10 } });
    check(res.status === 409, '重复分类名被拒绝');

    // 把测试文章改到新分类
    let post = (await request('GET', pid(id))).data.post;
    res = await request('PUT', pid(id), { body: { ...post, categories: [catName] } });
    check(res.status === 200 && res.data.post.categories[0] === catName, '文章可以使用新分类保存');

    res = await request('DELETE', `/api/categories/${encodeURIComponent(catName)}`);
    check(res.status === 409 && res.data.code === 'category_in_use' && res.data.count === 1, '有文章在用时禁止删除分类（409）');

    const renamed = catName + '改';
    res = await request('PUT', `/api/categories/${encodeURIComponent(catName)}`, { body: { name: renamed, description: '重命名后的描述', weight: 96 } });
    check(res.status === 200 && res.data.categories.some((c) => c.name === renamed && c.weight === 96), '重命名分类成功');
    check(!fs.existsSync(path.join(ROOT, 'content', 'categories', catName)) && fs.existsSync(path.join(ROOT, 'content', 'categories', renamed, '_index.md')), '分类目录同步改名');
    check(fs.readFileSync(CHECK_CONTENT, 'utf8').includes(`"${renamed}"`) && !fs.readFileSync(CHECK_CONTENT, 'utf8').includes(`"${catName}"`), '白名单同步改名');
    post = (await request('GET', pid(id))).data.post;
    check(post.categories[0] === renamed, '文章里的分类名同步更新');

    // 改回「工具」并删除临时分类
    res = await request('PUT', pid(id), { body: { ...post, categories: ['工具'] } });
    check(res.status === 200 && res.data.post.categories[0] === '工具', '文章改回原分类');
    res = await request('DELETE', `/api/categories/${encodeURIComponent(renamed)}`);
    check(res.status === 200 && !res.data.categories.some((c) => c.name === renamed), '空分类可以删除');
    check(fs.readFileSync(CHECK_CONTENT, 'utf8') === whitelistBefore, '删除后白名单与测试前完全一致');
    categoryCreated = false;
  }

  console.log('\n[8] 回收站与恢复');
  {
    let res = await request('DELETE', pid(id));
    check(res.status === 200 && res.data.ok === true, '删除文章移入回收站');
    check(!fs.existsSync(path.join(ROOT, 'content', id)), '原文件已从 content/ 移走');

    res = await request('GET', '/api/trash');
    const item = res.data.items.find((i) => i.id === id);
    check(Boolean(item && item.title.includes('已修改')), '回收站列表包含被删文章');
    check(item && fs.existsSync(path.join(TRASH_DIR, item.name)), '回收站条目写入 admin/.trash/');

    res = await request('POST', '/api/trash/restore', { body: { name: item.name } });
    check(res.status === 200 && res.data.post.id === id && fs.existsSync(path.join(ROOT, 'content', id)), '从回收站恢复到原位置');
    check(!fs.existsSync(path.join(TRASH_DIR, item.name)), '恢复后回收站条目被清除');

    res = await request('DELETE', pid(id));
    check(res.status === 200, '再次删除用于清理');
  }

  console.log('\n[9] 退出与登录限流');
  {
    let res = await request('POST', '/api/logout', { body: {} });
    check(res.status === 200, '退出登录成功');
    res = await request('GET', '/api/posts');
    check(res.status === 401, '退出后访问受保护接口返回 401');

    for (let i = 0; i < 5; i++) await request('POST', '/api/login', { body: { password: 'wrong-' + i }, auth: false });
    res = await request('POST', '/api/login', { body: { password: PASSWORD }, auth: false });
    check(res.status === 429 && res.data.retryAfter > 0, '连续 5 次失败后登录被限流（429）');
  }
}

try {
  await main();
} catch (err) {
  failed++;
  console.error('\n测试异常：', err);
  if (serverLog) console.error('--- 服务输出 ---\n' + serverLog.slice(-2000));
} finally {
  server.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 300));
  await cleanup();
  if (fs.existsSync(PREVIEW_DIR)) fs.rmSync(PREVIEW_DIR, { recursive: true, force: true });
}

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
