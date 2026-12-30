// 登录鉴权：scrypt 密码哈希 + 内存会话 + 登录限流。
// 密码来源优先级：环境变量 ADMIN_PASSWORD > admin/.auth.json。
// 首次启动且两者都没有时，生成随机密码写进 admin/.auth.json 并在终端打印一次。

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ADMIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const AUTH_FILE = path.join(ADMIN_DIR, '.auth.json');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_SESSIONS = 32;

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function safeEqualHex(a, b) {
  const bufA = Buffer.from(String(a), 'hex');
  const bufB = Buffer.from(String(b), 'hex');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function generatePassword() {
  // 去掉易混淆字符，方便手抄。
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(14);
  let out = '';
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return out;
}

export function savePassword(password) {
  const value = String(password ?? '');
  if (value.length < 6) throw new Error('密码至少 6 位');
  const salt = crypto.randomBytes(16).toString('hex');
  const record = {
    algo: 'scrypt',
    salt,
    hash: hashPassword(value, salt),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(AUTH_FILE, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  return AUTH_FILE;
}

export function initAuth() {
  const envPassword = process.env.ADMIN_PASSWORD;
  if (envPassword) {
    const envHash = hashPassword(envPassword, 'env-salt');
    return {
      source: 'env',
      generated: null,
      verify: (password) => safeEqualHex(hashPassword(password, 'env-salt'), envHash),
    };
  }

  let record = null;
  try {
    record = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
  } catch {
    record = null;
  }

  let generated = null;
  if (!record || !record.salt || !record.hash) {
    generated = generatePassword();
    savePassword(generated);
    record = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
  }

  return {
    source: 'file',
    generated,
    verify: (password) => safeEqualHex(hashPassword(password, record.salt), record.hash),
  };
}

export class SessionStore {
  constructor() {
    this.sessions = new Map();
  }

  create() {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    this.sessions.set(token, { createdAt: now, expiresAt: now + SESSION_TTL_MS });
    // 超出上限时清掉最早的会话
    if (this.sessions.size > MAX_SESSIONS) {
      const oldest = [...this.sessions.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt);
      for (const [key] of oldest.slice(0, this.sessions.size - MAX_SESSIONS)) this.sessions.delete(key);
    }
    return token;
  }

  valid(token) {
    if (!token) return false;
    const session = this.sessions.get(token);
    if (!session) return false;
    if (session.expiresAt <= Date.now()) {
      this.sessions.delete(token);
      return false;
    }
    return true;
  }

  destroy(token) {
    if (token) this.sessions.delete(token);
  }
}

export const SESSION_TTL_SECONDS = Math.floor(SESSION_TTL_MS / 1000);

export function parseCookies(header) {
  const out = {};
  for (const part of String(header ?? '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(value);
      } catch {
        out[key] = value;
      }
    }
  }
  return out;
}

// 登录失败限流：同一 IP 5 分钟内最多失败 5 次。
export class LoginLimiter {
  constructor({ max = 5, windowMs = 5 * 60 * 1000 } = {}) {
    this.max = max;
    this.windowMs = windowMs;
    this.entries = new Map();
  }

  check(ip) {
    const entry = this.entries.get(ip);
    if (!entry) return { blocked: false };
    if (entry.resetAt <= Date.now()) {
      this.entries.delete(ip);
      return { blocked: false };
    }
    if (entry.count >= this.max) {
      return { blocked: true, retryAfter: Math.ceil((entry.resetAt - Date.now()) / 1000) };
    }
    return { blocked: false };
  }

  fail(ip) {
    const now = Date.now();
    const entry = this.entries.get(ip);
    if (!entry || entry.resetAt <= now) {
      this.entries.set(ip, { count: 1, resetAt: now + this.windowMs });
    } else {
      entry.count++;
    }
  }

  reset(ip) {
    this.entries.delete(ip);
  }
}
