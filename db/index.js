'use strict';
/* DB 연결. DATABASE_URL 앞부분만 보고 드라이버를 고른다. 두 드라이버의 모양은 같다:
     all(sql, params) -> 행 목록 | get(sql, params) -> 행 또는 null | run(sql, params) -> 바뀐 행 수
     tx(async t => ...) -> 한 묶음으로 처리. t.lock(이름)은 같은 이름의 묶음끼리 차례로 돌게 한다(SQLite는 원래 차례로 돈다)
     exec(sql) | close() | kind
   SQL의 자리표시는 어느 쪽이든 ? 로 쓴다. */
const fs = require('node:fs'),
  path = require('node:path');

async function open(url = 'sqlite:./data/team-note.db') {
  const db = /^postgres(ql)?:/.test(url)
    ? await require('./postgres').open(url)
    : require('./sqlite').open(url.replace(/^sqlite:(\/\/)?/, ''));
  await migrate(db);
  return db;
}

// db/ 폴더의 001_*.sql, 002_*.sql ... 가운데 아직 적용하지 않은 것을 차례로 적용한다.
async function migrate(db) {
  await db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at BIGINT NOT NULL)');
  const files = fs
    .readdirSync(__dirname)
    .filter(f => /^\d+_.*\.sql$/.test(f))
    .sort();
  await db.tx(async t => {
    if (db.kind === 'postgres') await t.all('SELECT pg_advisory_xact_lock(7302201)');
    const done = new Set((await t.all('SELECT name FROM schema_migrations')).map(r => r.name));
    for (const f of files)
      if (!done.has(f)) {
        await t.exec(fs.readFileSync(path.join(__dirname, f), 'utf8'));
        await t.run('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)', [f, Date.now()]);
      }
  });
}
module.exports = { open };
