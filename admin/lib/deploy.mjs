// 推送上线：在后台线程里跑仓库自带的 publish.sh，并把日志留给前端轮询。

import { spawn, execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAX_LOG = 300000;

let job = null;

export function deployStatus() {
  if (!job) return { running: false, job: null };
  return {
    running: job.running,
    job: {
      id: job.id,
      message: job.message,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      exitCode: job.exitCode,
      log: job.log,
    },
  };
}

export function startDeploy(message) {
  if (job && job.running) {
    const err = new Error('已有一次推送正在进行，请等它结束');
    err.status = 409;
    throw err;
  }
  const commitMessage = String(message ?? '').trim() || '博客：更新站点';
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  job = {
    id,
    message: commitMessage,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    exitCode: null,
    running: true,
    log: '',
  };
  const current = job;

  const child = spawn('bash', [path.join(ROOT, 'publish.sh'), commitMessage], {
    cwd: ROOT,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LANG: process.env.LANG || 'zh_CN.UTF-8' },
  });
  const append = (chunk) => {
    current.log += chunk.toString();
    if (current.log.length > MAX_LOG) current.log = current.log.slice(-MAX_LOG);
  };
  child.stdout.on('data', append);
  child.stderr.on('data', append);
  child.on('error', (err) => {
    append(`\n[admin] 启动 publish.sh 失败：${err.message}\n`);
  });
  child.on('close', (code) => {
    current.exitCode = code ?? -1;
    current.running = false;
    current.finishedAt = new Date().toISOString();
  });
  return { id };
}

function runGit(args) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd: ROOT, maxBuffer: 4 * 1024 * 1024, timeout: 10000 }, (error, stdout) => {
      if (error) resolve(null);
      else resolve(stdout);
    });
  });
}

export async function gitSummary() {
  const [statusOut, branchOut, unpushedOut, logOut] = await Promise.all([
    runGit(['status', '--porcelain', '-uall']),
    runGit(['rev-parse', '--abbrev-ref', 'HEAD']),
    runGit(['rev-list', '--count', '@{u}..HEAD']),
    runGit(['log', '-1', '--format=%h%x1f%s%x1f%cI']),
  ]);

  const changed = [];
  if (statusOut) {
    for (const line of statusOut.split('\n')) {
      if (!line.trim()) continue;
      const code = line.slice(0, 2).trim();
      const file = line.slice(3).trim();
      changed.push({ code, file });
    }
  }
  let lastCommit = null;
  if (logOut) {
    const [hash, subject, date] = logOut.trim().split('\x1f');
    if (hash) lastCommit = { hash, subject, date };
  }
  return {
    branch: branchOut ? branchOut.trim() : '',
    changed,
    changedCount: changed.length,
    unpushed: unpushedOut ? Number(unpushedOut.trim()) || 0 : 0,
    lastCommit,
  };
}
