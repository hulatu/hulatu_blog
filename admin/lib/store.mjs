// 后台的内容仓库层：直接读写仓库里的 Markdown 文件。
// 文章在 content/posts 与 content/weekly，分类在 content/categories/<分类>/_index.md，
// 标签保存在文章 front matter 的 tags 字段里（随文章聚合）。

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter, stringifyFrontMatter } from './frontmatter.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONTENT_DIR = path.join(ROOT, 'content');
const ADMIN_DIR = path.join(ROOT, 'admin');
export const TRASH_DIR = path.join(ADMIN_DIR, '.trash');
const CHECK_CONTENT = path.join(ROOT, 'scripts', 'check-content.py');

export const SECTIONS = ['posts', 'weekly'];
const SLUG_RE = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
const WEEKLY_SLUG_RE = /^newsletter-\d+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;
const MAX_TAGS = 8;
const TAG_MAX_LEN = 24;
const BRIEF_KEYS = ['observe', 'idea', 'read', 'use'];
const MANAGED_KEYS = [
  'title',
  'date',
  'lastmod',
  'slug',
  'summary',
  'description',
  'categories',
  'tags',
  'featured',
  'draft',
  'brief',
];

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// ---------- 通用工具 ----------

async function writeFileAtomic(filePath, content) {
  const tmp = `${filePath}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  await fs.writeFile(tmp, content, 'utf8');
  await fs.rename(tmp, filePath);
}

function tzSuffix() {
  const offset = -new Date().getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

export function nowStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${tzSuffix()}`
  );
}

export function normalizeDate(input) {
  const s = String(input ?? '').trim();
  if (!s) return '';
  let m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (m) {
    const [, d, hh, mm, ss, tz] = m;
    let zone = tz || tzSuffix();
    if (zone === 'Z') zone = '+00:00';
    else if (/^[+-]\d{4}$/.test(zone)) zone = `${zone.slice(0, 3)}:${zone.slice(3)}`;
    return `${d}T${hh}:${mm}:${ss || '00'}${zone}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T00:00:00${tzSuffix()}`;
  return s;
}

function isValidDate(value) {
  if (!DATE_RE.test(value)) return false;
  return !Number.isNaN(new Date(value).getTime());
}

function countWords(body) {
  const cjk = (body.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
  const rest = body.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ');
  const latin = (rest.match(/[A-Za-z0-9_]+/g) || []).length;
  return cjk + latin;
}

function sectionOf(id) {
  const first = String(id).split('/')[0];
  return SECTIONS.includes(first) ? first : '';
}

export function validatePostId(id) {
  const value = String(id ?? '');
  if (!value || value.includes('\\') || value.includes('\0')) {
    throw new HttpError(400, '文章标识不合法');
  }
  const parts = value.split('/');
  if (parts.length < 2 || !SECTIONS.includes(parts[0])) {
    throw new HttpError(400, '文章标识必须以 posts/ 或 weekly/ 开头');
  }
  if (parts.some((p) => !p || p === '.' || p === '..')) {
    throw new HttpError(400, '文章标识不合法');
  }
  const name = parts[parts.length - 1];
  if (!name.endsWith('.md') || name === '_index.md') {
    throw new HttpError(400, '只能操作 posts/ 或 weekly/ 下的文章 .md 文件');
  }
  const resolved = path.resolve(CONTENT_DIR, value);
  const base = path.resolve(CONTENT_DIR) + path.sep;
  if (!resolved.startsWith(base)) throw new HttpError(400, '文章路径越界');
  return parts.join('/');
}

function postPath(id) {
  return path.join(CONTENT_DIR, validatePostId(id));
}

async function walkMarkdown(dir) {
  const out = [];
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walkMarkdown(full)));
    else if (entry.isFile() && entry.name.endsWith('.md') && entry.name !== '_index.md') out.push(full);
  }
  return out;
}

function sitePathFor(data, section) {
  const slug = String(data.slug ?? '').trim();
  const date = String(data.date ?? '');
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!slug || !m) return '';
  return `/posts/${m[1]}/${m[2]}/${m[3]}/${slug}/`;
}

function statusOf(data) {
  if (data.draft === true) return 'draft';
  const ts = new Date(String(data.date ?? '')).getTime();
  if (!Number.isNaN(ts) && ts > Date.now()) return 'scheduled';
  return 'published';
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? '').trim()).filter(Boolean);
}

function normalizeBrief(brief) {
  if (!brief || typeof brief !== 'object') return null;
  const out = {};
  for (const key of BRIEF_KEYS) {
    const value = String(brief[key] ?? '').trim();
    if (value) out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

// ---------- 文章读取 ----------

function toMeta(id, data, body, stat) {
  const section = sectionOf(id);
  const cleanBody = String(body ?? '').replace(/^\n+/, '');
  return {
    id,
    section,
    filename: id.split('/').pop(),
    title: String(data.title ?? ''),
    slug: String(data.slug ?? ''),
    date: String(data.date ?? ''),
    lastmod: String(data.lastmod ?? ''),
    summary: String(data.summary ?? ''),
    description: String(data.description ?? ''),
    categories: normalizeStringArray(data.categories),
    tags: normalizeStringArray(data.tags),
    featured: data.featured === true,
    draft: data.draft === true,
    status: statusOf(data),
    brief: normalizeBrief(data.brief),
    wordCount: countWords(cleanBody),
    url: sitePathFor(data, section),
    mtime: stat ? stat.mtimeMs : 0,
  };
}

export async function listPosts() {
  const posts = [];
  for (const section of SECTIONS) {
    const files = await walkMarkdown(path.join(CONTENT_DIR, section));
    for (const file of files) {
      const id = path.relative(CONTENT_DIR, file).split(path.sep).join('/');
      try {
        const [text, stat] = await Promise.all([fs.readFile(file, 'utf8'), fs.stat(file)]);
        const { data, body, hasFrontMatter } = parseFrontMatter(text);
        if (!hasFrontMatter) continue;
        posts.push(toMeta(id, data, body, stat));
      } catch (err) {
        console.error(`[admin] 读取失败 ${id}: ${err.message}`);
      }
    }
  }
  posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return posts;
}

export async function getPost(id) {
  const safe = validatePostId(id);
  const file = postPath(safe);
  let text;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    throw new HttpError(404, '文章不存在（可能已被删除或移动）');
  }
  const stat = await fs.stat(file);
  const { data, body, hasFrontMatter } = parseFrontMatter(text);
  if (!hasFrontMatter) throw new HttpError(422, '这篇文章没有 front matter，无法在后台编辑');
  const meta = toMeta(safe, data, body, stat);
  return { ...meta, body: body.replace(/^\n+/, '').replace(/\s+$/, '') };
}

// ---------- 分类白名单（scripts/check-content.py） ----------

async function readWhitelist() {
  const text = await fs.readFile(CHECK_CONTENT, 'utf8');
  const match = /ALLOWED_CATEGORIES\s*=\s*\{([^}]*)\}/.exec(text);
  if (!match) throw new HttpError(500, 'scripts/check-content.py 里找不到 ALLOWED_CATEGORIES');
  const list = [...match[1].matchAll(/"([^"]+)"|'([^']+)'/g)].map((m) => m[1] ?? m[2]);
  return { text, list };
}

async function writeWhitelist(list) {
  const { text } = await readWhitelist();
  const literal = `ALLOWED_CATEGORIES = {${list.map((name) => JSON.stringify(name)).join(', ')}}`;
  const next = text.replace(/ALLOWED_CATEGORIES\s*=\s*\{[^}]*\}/, literal);
  if (next === text) return;
  await writeFileAtomic(CHECK_CONTENT, next);
}

export async function allowedCategories() {
  const { list } = await readWhitelist();
  return list;
}

// ---------- 校验 ----------

async function validatePostData(data, { id = null, section, body }) {
  const errors = [];
  const title = String(data.title ?? '').trim();
  const slug = String(data.slug ?? '').trim();
  const summary = String(data.summary ?? '').trim();
  const description = String(data.description ?? '').trim();
  const date = String(data.date ?? '').trim();

  if (!title) errors.push('标题不能为空');
  if (title.length > 120) errors.push('标题不能超过 120 个字');
  if (!slug) errors.push('slug 不能为空');
  else if (!SLUG_RE.test(slug)) errors.push('slug 只能包含英文字母、数字和短横线（如 my-post-2026）');
  else if (section === 'weekly' && !WEEKLY_SLUG_RE.test(slug)) errors.push('周刊的 slug 必须是 newsletter-N（N 为期号）');

  if (!date) errors.push('发布日期不能为空');
  else if (!isValidDate(date)) errors.push('发布日期格式不正确');

  if (!summary) errors.push('摘要（summary）不能为空');
  if (!description) errors.push('描述（description）不能为空');

  const allowed = await readWhitelist();
  const categories = normalizeStringArray(data.categories);
  if (section === 'posts') {
    if (categories.length !== 1) errors.push('文章必须且只能选择 1 个分类');
  } else if (categories.length > 1) {
    errors.push('周刊最多选择 1 个分类');
  }
  for (const cat of categories) {
    if (!allowed.list.includes(cat)) errors.push(`未知分类「${cat}」，请先在「分类与标签」里创建`);
  }

  const tags = normalizeStringArray(data.tags);
  if (tags.length > MAX_TAGS) errors.push(`标签最多 ${MAX_TAGS} 个`);
  const seen = new Set();
  for (const tag of tags) {
    if (tag.length > TAG_MAX_LEN) errors.push(`标签「${tag}」超过 ${TAG_MAX_LEN} 个字`);
    if (/[\r\n\t]/.test(tag)) errors.push(`标签「${tag}」包含非法字符`);
    if (seen.has(tag)) errors.push(`标签「${tag}」重复`);
    seen.add(tag);
  }

  if (typeof body === 'string') {
    const lines = body.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (/^#{4,}\s/.test(lines[i])) {
        errors.push(`正文第 ${i + 1} 行是四级及更深标题（####），站点只支持三级标题，请改成 ### 或加粗段落`);
        break;
      }
    }
  }

  if (slug && SLUG_RE.test(slug)) {
    const all = await listPosts();
    const clash = all.find((p) => p.slug === slug && p.id !== id);
    if (clash) errors.push(`slug「${slug}」已被《${clash.title}》占用`);
  }

  return errors;
}

// ---------- 文章写入 ----------

function buildData(existing, payload, { section, id }) {
  const base = existing ? { ...existing } : {};
  const data = {};
  // 已知字段按规范顺序写入；未知字段原样保留在末尾。
  for (const key of MANAGED_KEYS) {
    if (Object.prototype.hasOwnProperty.call(base, key)) data[key] = base[key];
  }
  for (const key of Object.keys(base)) {
    if (!MANAGED_KEYS.includes(key)) data[key] = base[key];
  }

  data.title = String(payload.title ?? '').trim();
  data.date = normalizeDate(payload.date);
  if (existing && existing.lastmod) data.lastmod = existing.lastmod;
  else data.lastmod = data.date;
  data.slug = String(payload.slug ?? '').trim();
  data.summary = String(payload.summary ?? '').trim();
  data.description = String(payload.description ?? '').trim();
  data.categories = normalizeStringArray(payload.categories);
  if (section === 'weekly' && data.categories.length > 1) data.categories = data.categories.slice(0, 1);

  const tags = normalizeStringArray(payload.tags);
  if (tags.length) data.tags = tags;
  else delete data.tags;

  data.featured = payload.featured === true;
  data.draft = payload.draft === true;

  if (section === 'weekly') {
    const brief = normalizeBrief(payload.brief);
    if (brief) data.brief = brief;
    else delete data.brief;
  } else {
    delete data.brief;
  }
  return data;
}

function sanitizeFilename(title) {
  const cleaned = String(title ?? '')
    .replace(/[\/\\:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Hugo 会忽略以 . 或 # 开头的文件，标题以 # 开头（比如周刊）时把前缀符号去掉
    .replace(/^[#.\s]+/, '')
    .replace(/[#.\s]+$/, '');
  return [...cleaned].slice(0, 80).join('').trim();
}

async function uniqueFilePath(section, title, slug) {
  const base = sanitizeFilename(title) || slug || 'untitled';
  const dir = path.join(CONTENT_DIR, section);
  await fs.mkdir(dir, { recursive: true });
  for (let n = 1; n < 1000; n++) {
    const name = n === 1 ? `${base}.md` : `${base}-${n}.md`;
    const candidate = path.join(dir, name);
    try {
      await fs.access(candidate);
    } catch {
      return { file: candidate, id: `${section}/${name}` };
    }
  }
  throw new HttpError(500, '同名文件过多，无法创建');
}

export async function createPost(payload) {
  const section = String(payload.section ?? 'posts');
  if (!SECTIONS.includes(section)) throw new HttpError(400, 'section 只能是 posts 或 weekly');
  const data = buildData(null, payload, { section, id: null });
  const body = String(payload.body ?? '').replace(/\r\n/g, '\n');
  const errors = await validatePostData(data, { id: null, section, body });
  if (errors.length) throw new HttpError(422, '保存失败，请检查表单', { details: errors });

  const { file, id } = await uniqueFilePath(section, data.title, data.slug);
  const text = stringifyFrontMatter(data, body);
  await writeFileAtomic(file, text);
  return getPost(id);
}

export async function updatePost(id, payload) {
  const safe = validatePostId(id);
  const file = postPath(safe);
  let text;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    throw new HttpError(404, '文章不存在（可能已被删除或移动）');
  }
  const { data: existing, body: oldBody } = parseFrontMatter(text);
  const section = sectionOf(safe);
  const data = buildData(existing, payload, { section, id: safe });
  const body = payload.body === undefined ? oldBody : String(payload.body).replace(/\r\n/g, '\n');
  const errors = await validatePostData(data, { id: safe, section, body });
  if (errors.length) throw new HttpError(422, '保存失败，请检查表单', { details: errors });

  await writeFileAtomic(file, stringifyFrontMatter(data, body));
  return getPost(safe);
}

export async function setDraft(id, draft) {
  const post = await getPost(id);
  const payload = {
    title: post.title,
    date: post.date || (draft ? nowStamp() : ''),
    slug: post.slug,
    summary: post.summary,
    description: post.description,
    categories: post.categories,
    tags: post.tags,
    featured: post.featured,
    draft: draft === true,
    brief: post.brief || {},
    body: post.body,
  };
  return updatePost(id, payload);
}

// ---------- 回收站 ----------

export async function deletePost(id) {
  const safe = validatePostId(id);
  const file = postPath(safe);
  let text;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    throw new HttpError(404, '文章不存在（可能已被删除或移动）');
  }
  const { data } = parseFrontMatter(text);
  await fs.mkdir(TRASH_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const name = `${stamp}-${crypto.randomBytes(3).toString('hex')}.json`;
  const record = {
    id: safe,
    title: String(data.title ?? ''),
    section: sectionOf(safe),
    deletedAt: new Date().toISOString(),
    content: text,
  };
  await writeFileAtomic(path.join(TRASH_DIR, name), JSON.stringify(record, null, 2));
  await fs.unlink(file);
  return { id: safe, trashName: name };
}

async function readTrashRecords() {
  let names = [];
  try {
    names = await fs.readdir(TRASH_DIR);
  } catch {
    return [];
  }
  const items = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try {
      const raw = await fs.readFile(path.join(TRASH_DIR, name), 'utf8');
      const record = JSON.parse(raw);
      items.push({
        name,
        id: record.id,
        title: record.title || record.id,
        section: record.section || sectionOf(record.id),
        deletedAt: record.deletedAt || '',
      });
    } catch {
      // 损坏的回收站条目忽略
    }
  }
  items.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
  return items;
}

export async function listTrash() {
  return readTrashRecords();
}

export async function restoreTrash(name) {
  const safeName = String(name ?? '');
  if (!/^[A-Za-z0-9._-]+\.json$/.test(safeName)) throw new HttpError(400, '回收站条目名不合法');
  const file = path.join(TRASH_DIR, safeName);
  let record;
  try {
    record = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    throw new HttpError(404, '回收站里找不到这条记录');
  }
  const id = validatePostId(record.id);
  const target = postPath(id);
  try {
    await fs.access(target);
    throw new HttpError(409, `原位置已有同名文件：content/${id}，无法恢复`);
  } catch (err) {
    if (err instanceof HttpError) throw err;
  }
  await fs.mkdir(path.dirname(target), { recursive: true });
  await writeFileAtomic(target, String(record.content ?? ''));
  await fs.unlink(file);
  return getPost(id);
}

// ---------- 分类管理 ----------

async function listCategoryDirs() {
  try {
    const entries = await fs.readdir(path.join(CONTENT_DIR, 'categories'), { withFileTypes: true });
    return entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name);
  } catch {
    return [];
  }
}

async function readCategoryIndex(name) {
  const file = path.join(CONTENT_DIR, 'categories', name, '_index.md');
  try {
    const text = await fs.readFile(file, 'utf8');
    const { data } = parseFrontMatter(text);
    return {
      title: String(data.title ?? name),
      description: String(data.description ?? ''),
      weight: typeof data.weight === 'number' ? data.weight : Number(data.weight) || 9999,
      raw: data,
      text,
    };
  } catch {
    return { title: name, description: '', weight: 9999, raw: {}, text: null };
  }
}

export async function listCategories() {
  const dirs = await listCategoryDirs();
  const posts = await listPosts();
  const items = [];
  for (const name of dirs) {
    const info = await readCategoryIndex(name);
    const count = posts.filter((p) => p.categories.includes(name)).length;
    items.push({
      name,
      title: info.title,
      description: info.description,
      weight: info.weight,
      count,
    });
  }
  items.sort((a, b) => a.weight - b.weight || a.name.localeCompare(b.name, 'zh'));
  return items;
}

function validateCategoryName(name) {
  const value = String(name ?? '').trim();
  if (!value) throw new HttpError(422, '分类名称不能为空');
  if ([...value].length > 20) throw new HttpError(422, '分类名称不能超过 20 个字');
  if (/[\/\\:*?"<>|\u0000-\u001f]/.test(value) || value.startsWith('.')) {
    throw new HttpError(422, '分类名称不能包含 / \\ : * ? " < > | 或以 . 开头');
  }
  return value;
}

function validateCategoryFields({ description, weight }, { requireDescription }) {
  const desc = String(description ?? '').trim();
  if (requireDescription && !desc) throw new HttpError(422, '分类描述不能为空');
  if ([...desc].length > 200) throw new HttpError(422, '分类描述不能超过 200 个字');
  let w = Number(weight);
  if (!Number.isFinite(w)) w = NaN;
  if (!Number.isInteger(w) || w < 0 || w > 9999) throw new HttpError(422, '权重必须是 0–9999 的整数');
  return { description: desc, weight: w };
}

async function writeCategoryIndex(name, { title, description, weight }) {
  const dir = path.join(CONTENT_DIR, 'categories', name);
  await fs.mkdir(dir, { recursive: true });
  const data = { title, description, weight };
  await writeFileAtomic(path.join(dir, '_index.md'), stringifyFrontMatter(data, ''));
}

async function rewritePostsCategories(oldName, newName) {
  const posts = await listPosts();
  let changed = 0;
  for (const meta of posts) {
    if (!meta.categories.includes(oldName)) continue;
    const post = await getPost(meta.id);
    const categories = post.categories.map((c) => (c === oldName ? newName : c));
    await updatePost(meta.id, { ...post, categories });
    changed++;
  }
  return changed;
}

export async function createCategory(payload) {
  const name = validateCategoryName(payload.name);
  const dirs = await listCategoryDirs();
  if (dirs.includes(name)) throw new HttpError(409, `分类「${name}」已存在`);

  let rawWeight = payload.weight;
  if (rawWeight === undefined || rawWeight === null || rawWeight === '') {
    const existing = await listCategories();
    const max = existing.reduce((acc, c) => Math.max(acc, Number(c.weight) || 0), 0);
    rawWeight = max + 10;
  }
  const fields = validateCategoryFields({ description: payload.description, weight: rawWeight }, { requireDescription: true });
  await writeCategoryIndex(name, { title: name, description: fields.description, weight: fields.weight });
  const { list } = await readWhitelist();
  if (!list.includes(name)) await writeWhitelist([...list, name]);
  return listCategories();
}

export async function updateCategory(oldName, payload) {
  const dirs = await listCategoryDirs();
  if (!dirs.includes(oldName)) throw new HttpError(404, `分类「${oldName}」不存在`);
  const current = await readCategoryIndex(oldName);
  const newName = payload.name === undefined ? oldName : validateCategoryName(payload.name);
  const renamed = newName !== oldName;
  if (renamed && dirs.includes(newName)) throw new HttpError(409, `分类「${newName}」已存在`);

  const fields = validateCategoryFields(
    {
      description: payload.description === undefined ? current.description : payload.description,
      weight: payload.weight === undefined ? current.weight : payload.weight,
    },
    { requireDescription: true },
  );
  const title = !current.title || current.title === oldName ? newName : current.title;

  if (renamed) {
    const { list } = await readWhitelist();
    const nextWhitelist = [...new Set(list.map((item) => (item === oldName ? newName : item)).concat(newName))];
    // 先改白名单，后面的文章改写才能通过「未知分类」校验；中途失败则整体回滚。
    await writeWhitelist(nextWhitelist);
    try {
      await fs.rename(path.join(CONTENT_DIR, 'categories', oldName), path.join(CONTENT_DIR, 'categories', newName));
      await rewritePostsCategories(oldName, newName);
    } catch (err) {
      await writeWhitelist(list).catch(() => {});
      await fs.rename(path.join(CONTENT_DIR, 'categories', newName), path.join(CONTENT_DIR, 'categories', oldName)).catch(() => {});
      await rewritePostsCategories(newName, oldName).catch(() => {});
      throw err;
    }
  }
  await writeCategoryIndex(newName, { title, description: fields.description, weight: fields.weight });
  return listCategories();
}

export async function deleteCategory(name) {
  const dirs = await listCategoryDirs();
  if (!dirs.includes(name)) throw new HttpError(404, `分类「${name}」不存在`);
  const posts = await listPosts();
  const count = posts.filter((p) => p.categories.includes(name)).length;
  if (count > 0) {
    throw new HttpError(409, `还有 ${count} 篇文章使用「${name}」，请先把它们改到其他分类`, {
      code: 'category_in_use',
      count,
    });
  }
  const trashCats = path.join(TRASH_DIR, 'categories');
  await fs.mkdir(trashCats, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  await fs.rename(path.join(CONTENT_DIR, 'categories', name), path.join(trashCats, `${stamp}-${name}`));
  const { list } = await readWhitelist();
  await writeWhitelist(list.filter((item) => item !== name));
  return listCategories();
}

// ---------- 标签管理 ----------

function validateTagName(name) {
  const value = String(name ?? '').trim();
  if (!value) throw new HttpError(422, '标签不能为空');
  if ([...value].length > TAG_MAX_LEN) throw new HttpError(422, `标签不能超过 ${TAG_MAX_LEN} 个字`);
  if (/[\r\n\t,，\[\]"]/.test(value)) throw new HttpError(422, '标签不能包含换行、逗号、方括号或双引号');
  return value;
}

export async function listTags() {
  const posts = await listPosts();
  const map = new Map();
  for (const post of posts) {
    for (const tag of post.tags) {
      if (!map.has(tag)) map.set(tag, { name: tag, count: 0, posts: [] });
      const item = map.get(tag);
      item.count++;
      item.posts.push({ id: post.id, title: post.title });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh'));
}

async function rewriteTags(mutate) {
  const posts = await listPosts();
  let changed = 0;
  for (const meta of posts) {
    const nextTags = mutate(meta.tags);
    if (!nextTags) continue;
    const post = await getPost(meta.id);
    await updatePost(meta.id, { ...post, tags: nextTags });
    changed++;
  }
  return changed;
}

export async function renameTag(from, to) {
  const oldName = String(from ?? '').trim();
  const newName = validateTagName(to);
  if (!oldName) throw new HttpError(422, '原标签不能为空');
  if (oldName === newName) return { changed: 0 };
  const tags = await listTags();
  if (!tags.some((t) => t.name === oldName)) throw new HttpError(404, `标签「${oldName}」不存在`);
  const changed = await rewriteTags((list) => {
    if (!list.includes(oldName)) return null;
    const next = [];
    for (const tag of list) {
      const value = tag === oldName ? newName : tag;
      if (!next.includes(value)) next.push(value);
    }
    return next;
  });
  return { changed };
}

export async function deleteTag(name) {
  const target = String(name ?? '').trim();
  if (!target) throw new HttpError(422, '标签不能为空');
  const changed = await rewriteTags((list) => {
    if (!list.includes(target)) return null;
    return list.filter((tag) => tag !== target);
  });
  if (changed === 0) throw new HttpError(404, `标签「${target}」不存在`);
  return { changed };
}

// ---------- 概览 ----------

export async function overview() {
  const posts = await listPosts();
  const counts = {
    total: posts.length,
    posts: posts.filter((p) => p.section === 'posts').length,
    weekly: posts.filter((p) => p.section === 'weekly').length,
    draft: posts.filter((p) => p.status === 'draft').length,
    published: posts.filter((p) => p.status === 'published').length,
    scheduled: posts.filter((p) => p.status === 'scheduled').length,
  };
  const tags = await listTags();
  const categories = await listCategories();
  return {
    counts,
    categories: categories.length,
    tags: tags.length,
  };
}
