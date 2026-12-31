'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  http = require('node:http');
const { encrypt } = require('../push'),
  N = require('../net-safe');
test('푸시 암호화가 표준(RFC 8291 부록 A)의 예와 같다', () => {
  const b = encrypt(
    'When I grow up, I want to be a watermelon',
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    'BTBZMqHH6r4Tts7J_aSIgg',
    { salt: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'), priv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' },
  );
  assert.equal(
    b.toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  );
});
test('안쪽 주소 판별', () => {
  for (const x of [
    '127.0.0.1',
    '10.1.2.3',
    '::1',
    '::ffff:7f00:1',
    'fd00::1',
    'fe80::1',
    '169.254.169.254',
    '0.0.0.0',
    '그냥 글자',
  ])
    assert.ok(N.inner(x), x);
  for (const x of ['8.8.8.8', '2606:4700::1111', '172.32.0.1']) assert.ok(!N.inner(x), x);
});
test('북마크 미리보기: 제목, 설명, 그림', async t => {
  const s = http.createServer((q, r) => {
    if (q.url === '/go') return r.writeHead(302, { location: '/page' }).end();
    r.setHeader('content-type', 'text/html; charset=utf-8');
    r.end(
      `<html><head><title>옛 제목</title><meta property="og:title" content="새 소식 &amp; 안내"><meta name="description" content='짧은 설명'><meta property="og:image" content="https://img.example/a.png"></head>`,
    );
  });
  await new Promise(r => s.listen(0, r));
  t.after(() => s.close());
  const u = `http://127.0.0.1:${s.address().port}/go`;
  await assert.rejects(N.preview(u), /안쪽 주소/);
  N.allowInner = true;
  t.after(() => (N.allowInner = false));
  assert.deepEqual(await N.preview(u), { title: '새 소식 & 안내', desc: '짧은 설명', image: 'https://img.example/a.png' });
});
