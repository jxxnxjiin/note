'use strict';
/* D1을 감싼다. 자리표시는 ? 로 쓴다.
     all(sql, params) -> 행 목록 | get(sql, params) -> 행 또는 null | run(sql, params) -> 바뀐 행 수
     batch([[sql, params], ...]) -> 모두 되거나 모두 안 된다. D1에는 BEGIN/COMMIT이 없다
     lock(이름, fn) -> 같은 이름끼리 차례로 돈다. 읽고 나서 쓰는 일을 묶을 때 쓴다(서버가 하나뿐이라 메모리로 충분하다) */
function wrap(d1) {
  const st = (sql, p = []) => d1.prepare(sql).bind(...p),
    tails = new Map();
  return {
    all: async (sql, p) => (await st(sql, p).all()).results,
    get: (sql, p) => st(sql, p).first(),
    run: async (sql, p) => (await st(sql, p).run()).meta.changes,
    batch: l => d1.batch(l.map(([sql, p]) => st(sql, p))),
    lock(name, fn) {
      const r = (tails.get(name) || Promise.resolve()).then(fn),
        t = r
          .catch(() => {})
          .then(() => {
            if (tails.get(name) === t) tails.delete(name);
          });
      tails.set(name, t);
      return r;
    },
  };
}
module.exports = { wrap };
