'use strict';
/* SQLite. Node에 들어 있는 node:sqlite를 쓰므로 따로 설치할 것이 없다. */
const fs = require('node:fs'),
  path = require('node:path');
const warn = process.emitWarning;
process.emitWarning = (w, ...a) => (/SQLite is an experimental/.test(String(w)) ? undefined : warn.call(process, w, ...a));
const { DatabaseSync } = require('node:sqlite');

function open(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const con = new DatabaseSync(file);
  con.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
  const raw = {
    all: async (sql, p = []) => con.prepare(sql).all(...p),
    get: async (sql, p = []) => con.prepare(sql).get(...p) ?? null,
    run: async (sql, p = []) => Number(con.prepare(sql).run(...p).changes),
    exec: async sql => {
      con.exec(sql);
    },
  };
  // 연결이 하나뿐이라, 묶음 처리 중에 다른 요청이 끼어들지 않도록 줄을 세운다.
  let tail = Promise.resolve();
  const queue = fn => {
    const p = tail.then(fn);
    tail = p.catch(() => {});
    return p;
  };
  return {
    kind: 'sqlite',
    all: (s, p) => queue(() => raw.all(s, p)),
    get: (s, p) => queue(() => raw.get(s, p)),
    run: (s, p) => queue(() => raw.run(s, p)),
    exec: s => queue(() => raw.exec(s)),
    tx: fn =>
      queue(async () => {
        con.exec('BEGIN IMMEDIATE');
        try {
          const r = await fn({ ...raw, lock: async () => {} });
          con.exec('COMMIT');
          return r;
        } catch (e) {
          con.exec('ROLLBACK');
          throw e;
        }
      }),
    close: () => queue(async () => con.close()),
  };
}
module.exports = { open };
