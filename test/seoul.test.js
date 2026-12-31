'use strict';
process.env.TZ = 'Asia/Seoul';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  { SeoulDate } = require('../seoul');
test('한국 시각 Date가 시간대를 서울로 둔 Date와 같다', () => {
  const both = f => assert.equal(+f(SeoulDate), +f(Date), String(f));
  both(D => new D(2026, 0, 1));
  both(D => new D(2026, 11, 31, 23, 59));
  both(D => new D(2026, 2, 0).getDate());
  for (const t of [0, Date.UTC(2026, 11, 31, 14, 59), Date.UTC(2026, 11, 31, 15), Date.UTC(2027, 1, 28, 20)]) {
    for (const k of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes'])
      assert.equal(new SeoulDate(t)['get' + k](), new Date(t)['get' + k](), k + t);
    both(D => new D(t).setHours(0, 0, 0, 0));
    both(D => new D(t).setMonth(13));
    both(D => new D(t).setDate(-3));
    both(D => new D(t).setFullYear(2028));
  }
  assert.equal(new SeoulDate(5).toISOString(), new Date(5).toISOString());
  assert.ok(new SeoulDate() instanceof Date);
});
