'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  O = require('../public/js/obsidian.js'),
  V = require('../public/js/values.js');
test('옵시디언 속성', () => {
  const r = O.front('\uFEFF---\r\ntags: [회의, "a, b"]\r\naliases:\r\n  - 킥오프\r\nurl: https://a.co/x\r\n비고:\r\n---\r\n\r\n본문');
  assert.deepEqual(r.props, [
    ['tags', ['회의', 'a, b']],
    ['aliases', ['킥오프']],
    ['url', ['https://a.co/x']],
  ]);
  assert.deepEqual(r.aliases, ['킥오프']);
  assert.equal(r.text, '본문');
  assert.equal(O.front('---\n그냥 글\n---\n끝').text, '---\n그냥 글\n---\n끝');
  assert.equal(O.front('---\n---\n끝').text, '끝');
  assert.match(O.table([['related', ['[[가|나]]']]]), /\| related \| \[나\]\(#ref:%EA%B0%80\) \|/);
});
test('옵시디언 연결', () => {
  const at = s => O.target(/\((#[^)]*)\)/.exec(O.links(s, '나'))[1]);
  assert.deepEqual(at('[[노트 (1)#제목|글자]]'), { embed: false, name: '노트 (1)', head: '제목' });
  assert.deepEqual(at('![[폴더/노트.md]]'), { embed: true, name: '폴더/노트', head: '' });
  assert.deepEqual(at('[[#여기]]'), { embed: false, name: '나', head: '여기' });
  assert.equal(at('[[노트#^ab12]]').head, '');
  assert.equal(O.links('![[그림 1.png|300]]'), '![](%EA%B7%B8%EB%A6%BC%201.png)');
  assert.equal(O.links('`[[a]]`\n```\n[[b]]\n```'), '`[[a]]`\n```\n[[b]]\n```');
});
test('이름이 나온 자리', () => {
  assert.equal(V.mention('오늘 회의에서는 정했다', '회의'), 3);
  assert.equal(V.mention('회의록과 주간회의', '회의'), -1);
  assert.equal(V.mention('새 api를 쓴다', 'API'), 2);
  assert.equal(V.mention('rapid apis', 'API'), -1);
});
