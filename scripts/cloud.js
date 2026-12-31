'use strict';
/* 스크립트가 D1과 R2에 닿는 길. wrangler를 부른다. --remote면 배포한 곳, 아니면 이 컴퓨터의 개발용 저장소 */
const { execFileSync } = require('node:child_process'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const where = process.argv.includes('--remote') ? '--remote' : '--local',
  bin = path.join(path.dirname(require.resolve('wrangler/package.json')), 'bin/wrangler.js'),
  root = path.join(__dirname, '..'),
  wrangler = (...a) =>
    execFileSync(process.execPath, [bin, ...a, where], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 1e9,
      stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
    });
const lit = v => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const query = sql => JSON.parse(wrangler('d1', 'execute', 'DB', '--json', '--command', sql))[0].results;
// 임시 파일에는 비밀번호 해시도 들어가므로 나만 읽게 만들고 끝나면 지운다
function temp(data, f) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'team-note-')),
    file = path.join(dir, 'data');
  try {
    fs.writeFileSync(file, data, { mode: 0o600 });
    return f(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const run = sql => temp(sql, f => wrangler('d1', 'execute', 'DB', '--yes', '--file', f)),
  put = (key, file) => wrangler('r2', 'object', 'put', 'team-note/' + key, '--file', file);
module.exports = { where, lit, query, run, put, temp };
