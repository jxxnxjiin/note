'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  V = require('../public/js/values.js');
const tasks = {
  id: 'dbtask',
  def: {
    props: [
      { id: 't', name: '이름', type: 'title' },
      { id: 'n', name: '금액', type: 'number' },
      {
        id: 's',
        name: '상태',
        type: 'status',
        options: [
          { id: 'a', name: '할 일', group: 'todo' },
          { id: 'b', name: '완료', group: 'done' },
        ],
      },
      { id: 'd', name: '마감', type: 'date' },
      { id: 'p', name: '담당', type: 'person' },
      { id: 'f', name: '세금', type: 'formula', expr: 'round(prop("금액") * 0.1)' },
      {
        id: 'len',
        name: '기간 길이',
        type: 'formula',
        expr: 'dateBetween(dateEnd(prop("마감")), dateStart(prop("마감")), "days")',
      },
      {
        id: 'g',
        name: '표시',
        type: 'formula',
        expr: 'if(prop("상태") == "완료", "끝", dateBetween(prop("마감"), prop("마감").dateSubtract(3, "days"), "days") + "일")',
      },
    ],
  },
};
const proj = {
  id: 'dbproj',
  def: {
    props: [
      { id: 't', name: '이름', type: 'title' },
      { id: 'r', name: '작업', type: 'relation', db: 'dbtask' },
      { id: 'sum', name: '합', type: 'rollup', rel: 'r', target: 'n', fn: 'sum' },
      { id: 'pc', name: '완료율', type: 'rollup', rel: 'r', target: 's', fn: 'pchecked' },
      { id: 'x', name: '큰 작업', type: 'formula', expr: 'prop("작업").filter(current.prop("금액") > 150).length()' },
      { id: 'loop', name: '돌기', type: 'formula', expr: 'prop("돌기")' },
    ],
  },
};
const R = (id, parent, title, props) => ({ id, parent, title, props, ord: 0, at: 1, uat: 1 }),
  rows = [
    R('r1', 'dbtask', '가', { n: 100, s: 'b', d: { s: '2026-12-10' }, p: ['u1'] }),
    R('r2', 'dbtask', '나', { n: 200, s: 'a', d: { s: '2026-12-01', e: '2026-12-31' } }),
    R('r3', 'dbtask', '다', {}),
  ],
  P1 = R('p1', 'dbproj', 'P', { r: ['r1', 'r2'] });
const all = new Map([tasks, proj, ...rows, P1].map(x => [x.id, x])),
  ctx = { page: i => all.get(i), person: i => i, me: 'u1' },
  val = (r, d, n) =>
    V.raw(
      r,
      d.def.props.find(p => p.name === n),
      d.def,
      ctx,
    );
test('수식', () => {
  assert.equal(val(rows[0], tasks, '세금'), 10);
  assert.equal(val(rows[0], tasks, '표시'), '끝');
  assert.equal(val(rows[1], tasks, '표시'), '3일');
  assert.equal(val(rows[1], tasks, '기간 길이'), 30);
  const f = s => V.compile(s)({ prop: () => null });
  assert.equal(f('1 + 2 * 3 ^ 2'), 19);
  assert.equal(f('(1 + 2) * -3'), -9);
  assert.equal(f('"a" + 1'), 'a1');
  assert.equal(f('[3,1,2].sort().map(current * 2).join("-")'), '2-4-6');
  assert.equal(f('not true or 1 < 2 ? "예" : "아니오"'), '예');
  assert.equal(f('formatDate(parseDate("2026-03-05"), "YYYY년 M월 D일 ddd")'), '2026년 3월 5일 목');
  assert.throws(() => V.compile('constructor("x")'));
  assert.throws(() => V.compile('1 +'));
});
test('관계형과 롤업', () => {
  assert.equal(val(P1, proj, '합'), 300);
  assert.equal(val(P1, proj, '완료율'), '50%');
  assert.equal(val(P1, proj, '큰 작업'), 1);
  assert.ok(val(P1, proj, '돌기') instanceof Error);
});
test('필터와 정렬', () => {
  const q = (filter, sorts) =>
    V.query(rows, { filter, sorts }, tasks.def, ctx)
      .map(r => r.title)
      .join('');
  assert.equal(
    q({
      all: [
        { p: 'n', op: 'gte', v: 100 },
        {
          any: [
            { p: 's', op: 'is', v: '~done' },
            { p: 't', op: 'has', v: '나' },
          ],
        },
      ],
    }),
    '가나',
  );
  assert.equal(q({ all: [{ p: 'p', op: 'has', v: '$me' }] }), '가');
  assert.equal(q({ all: [{ p: 'd', op: 'empty' }] }), '다');
  assert.equal(q({ all: [{ p: 'd', op: 'before', v: '2026-12-05' }] }), '나');
  assert.equal(q(null, [{ p: 'n', desc: true }]), '나가다');
  assert.equal(q(null, [{ p: 'd' }]), '나가다');
});
test('표시', () => {
  assert.equal(V.fnum(1234567, 'won'), '₩1,234,567');
  assert.equal(V.fnum(0.256, 'percent'), '25.6%');
  assert.equal(V.agg('median', [3, 1, 2]), 2);
});
test('찾기: 띄어쓰기와 초성', () => {
  assert.ok(V.hit('주간 회의록', 'ㅎㅇㄹ') && V.hit('주간 회의록', '회의') && V.hit('할 일', '할일') && V.hit('Design', 'des'));
  assert.ok(!V.hit('주간 회의록', 'ㅂㄱ') && !V.hit('', 'ㄱ'));
});
