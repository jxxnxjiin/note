'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  T = require('../theme');
test('어떤 메인 색에서도 글자가 읽힌다', () => {
  for (const h of [
    '#b8f5d0',
    '#c5defd',
    '#ffe89a',
    '#efefed',
    '#1f2023',
    '#2f5bea',
    '#ff0000',
    '#777777',
    '#000000',
    '#ffffff',
  ]) {
    const t = T.derive(h);
    assert.ok(T.contrast(t.main, t.ink) >= 4.5, h + ' 바탕 글자');
    assert.ok(T.contrast(t.d, '#0c0c0c') >= 9 - 0.1, h + ' 어두운 화면');
    assert.ok(T.contrast(t.l, '#ffffff') >= 5 - 0.1, h + ' 밝은 화면');
  }
  assert.ok(T.contrast(T.derive('#efefed').a, '#ffffff') >= 1.4, '무채색 표시가 흰 바탕에 묻히지 않는다');
  assert.equal(T.derive('#c5defd').a, '#c5defd');
  assert.equal(T.derive('red;}').main, T.DEFAULT);
});
