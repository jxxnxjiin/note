'use strict';
/* Postgres. pg 패키지를 쓴다. */
async function open(url) {
  let pg;
  try {
    pg = require('pg');
  } catch {
    throw new Error('Postgres를 쓰려면 먼저 npm install 을 실행하세요.');
  }
  pg.types.setTypeParser(20, Number); // BIGINT를 숫자로 (밀리초 시각이라 안전한 범위)
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', e => console.error('Postgres 연결 오류:', e.message));
  const num = sql => {
    let n = 0;
    return sql.replace(/\?/g, () => '$' + ++n);
  }; // ? -> $1, $2 ...
  const wrap = c => ({
    all: async (sql, p = []) => (await c.query(num(sql), p)).rows,
    get: async (sql, p = []) => (await c.query(num(sql), p)).rows[0] ?? null,
    run: async (sql, p = []) => (await c.query(num(sql), p)).rowCount,
    exec: async sql => {
      await c.query(sql);
    },
  });
  return {
    kind: 'postgres',
    ...wrap(pool),
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const r = await fn({ ...wrap(c), lock: k => c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [k]) });
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
    close: () => pool.end(),
  };
}
module.exports = { open };
