// 博客文章 front matter 的 YAML 子集解析 / 序列化。
// 只覆盖仓库里实际用到的写法：顶层 key: value、双引号 / 单引号字符串、
// 行内数组、块数组、一层嵌套映射（周刊 brief）。不引入第三方 YAML 库。

const KEY_ORDER = [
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

// 这两个字段按原始时间戳输出，不加引号。
const RAW_KEYS = new Set(['date', 'lastmod']);

export function parseFrontMatter(text) {
  const src = String(text ?? '').replace(/^\uFEFF/, '');
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(src);
  if (!match) return { data: {}, body: src, hasFrontMatter: false };
  const data = parseYamlBlock(match[1]);
  return { data, body: src.slice(match[0].length), hasFrontMatter: true };
}

export function normalizeBody(body) {
  const lines = String(body ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmed = lines.replace(/^\n+/, '').replace(/\s+$/, '');
  return trimmed ? `${trimmed}\n` : '';
}

export function stringifyFrontMatter(data, body) {
  const keys = [];
  for (const key of KEY_ORDER) {
    if (Object.prototype.hasOwnProperty.call(data, key)) keys.push(key);
  }
  for (const key of Object.keys(data)) {
    if (!keys.includes(key)) keys.push(key);
  }

  const lines = [];
  for (const key of keys) {
    const value = data[key];
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${key}: []`);
      } else {
        const items = value.map((item) => formatArrayItem(key, item)).join(', ');
        lines.push(`${key}: [${items}]`);
      }
      continue;
    }
    if (typeof value === 'object') {
      const entries = Object.entries(value).filter(([, v]) => v !== undefined && v !== null);
      if (entries.length === 0) {
        lines.push(`${key}: {}`);
      } else {
        lines.push(`${key}:`);
        for (const [subKey, subValue] of entries) {
          lines.push(`  ${subKey}: ${formatScalar(subKey, subValue)}`);
        }
      }
      continue;
    }
    lines.push(`${key}: ${formatScalar(key, value)}`);
  }

  const normalized = normalizeBody(body);
  return `---\n${lines.join('\n')}\n---\n\n${normalized}`;
}

function formatScalar(key, value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (value === null) return 'null';
  const text = String(value);
  if (RAW_KEYS.has(key) && /^\d{4}-\d{2}-\d{2}(?:[T ][0-9:.+-]+)?$/.test(text)) return text;
  return quote(text);
}

function formatArrayItem(key, value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  return quote(String(value));
}

function quote(text) {
  return `"${String(text)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')}"`;
}

function parseYamlBlock(block) {
  const lines = block.split(/\r?\n/);
  const [result] = parseMapping(lines, 0, 0);
  return result;
}

function indentOf(line) {
  let n = 0;
  while (n < line.length && line[n] === ' ') n++;
  return n;
}

function parseMapping(lines, start, indent) {
  const obj = {};
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i++;
      continue;
    }
    const ind = indentOf(line);
    if (ind < indent) break;
    if (ind > indent) {
      i++;
      continue;
    }
    const match = /^([A-Za-z_][A-Za-z0-9_-]*):(?:[ \t]+(.*)|[ \t]*)$/.exec(line.slice(ind));
    if (!match) {
      i++;
      continue;
    }
    const key = match[1];
    const rest = (match[2] ?? '').trim();
    if (rest !== '') {
      obj[key] = parseScalar(rest);
      i++;
    } else {
      const [value, next] = parseNested(lines, i + 1, indent);
      obj[key] = value;
      i = next;
    }
  }
  return [obj, i];
}

function parseNested(lines, start, parentIndent) {
  let i = start;
  while (i < lines.length && !lines[i].trim()) i++;
  if (i >= lines.length) return [null, i];
  const ind = indentOf(lines[i]);
  if (ind <= parentIndent) return [null, i];
  const first = lines[i].slice(ind);
  if (first === '-' || first.startsWith('- ')) {
    const arr = [];
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        i++;
        continue;
      }
      const lineIndent = indentOf(line);
      if (lineIndent !== ind) break;
      const text = line.slice(lineIndent);
      if (!(text === '-' || text.startsWith('- '))) break;
      const rest = text === '-' ? '' : text.slice(2).trim();
      if (rest === '') {
        const [value, next] = parseNested(lines, i + 1, ind);
        arr.push(value);
        i = next;
      } else {
        arr.push(parseScalar(rest));
        i++;
      }
    }
    return [arr, i];
  }
  return parseMapping(lines, i, ind);
}

function parseScalar(raw) {
  const s = raw.trim();
  if (s === '') return '';
  if (s.startsWith('"')) {
    const [value] = readDoubleQuoted(s, 0);
    return value;
  }
  if (s.startsWith("'")) {
    const [value] = readSingleQuoted(s, 0);
    return value;
  }
  if (s.startsWith('[') && s.endsWith(']')) return parseInlineArray(s);
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function readDoubleQuoted(text, start) {
  let out = '';
  let i = start + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      const next = text[i + 1];
      if (next === 'n') out += '\n';
      else if (next === 't') out += '\t';
      else if (next === 'r') out += '\r';
      else if (next === '"') out += '"';
      else if (next === '\\') out += '\\';
      else if (next === '/') out += '/';
      else if (next === 'u') {
        out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16) || 0);
        i += 4;
      } else out += next ?? '';
      i += 2;
      continue;
    }
    if (ch === '"') return [out, i + 1];
    out += ch;
    i++;
  }
  return [out, i];
}

function readSingleQuoted(text, start) {
  let out = '';
  let i = start + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "'") {
      if (text[i + 1] === "'") {
        out += "'";
        i += 2;
        continue;
      }
      return [out, i + 1];
    }
    out += ch;
    i++;
  }
  return [out, i];
}

function parseInlineArray(text) {
  const inner = text.slice(1, -1);
  const items = [];
  let i = 0;
  while (i < inner.length) {
    while (i < inner.length && /[\s,]/.test(inner[i])) i++;
    if (i >= inner.length) break;
    const ch = inner[i];
    if (ch === '"') {
      const [value, next] = readDoubleQuoted(inner, i);
      items.push(value);
      i = next;
    } else if (ch === "'") {
      const [value, next] = readSingleQuoted(inner, i);
      items.push(value);
      i = next;
    } else {
      let j = i;
      while (j < inner.length && inner[j] !== ',') j++;
      items.push(parseScalar(inner.slice(i, j)));
      i = j;
    }
    while (i < inner.length && inner[i] !== ',') i++;
  }
  return items;
}
