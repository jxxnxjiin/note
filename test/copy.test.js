'use strict';
/* SQLite에서 다른 DB로 옮기기. TEST_PG_COPY_URL이 있으면 Postgres로, 없으면 SQLite로 옮겨 본다. */
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  { open } = require('../db'),
  auth = require('../auth'),
  { createStore } = require('../store'),
  { copy } = require('../scripts/copy-db');
test('DB 옮기기', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-')),
    a = 'sqlite:' + path.join(d, 'a.db'),
    b = process.env.TEST_PG_COPY_URL || 'sqlite:' + path.join(d, 'b.db');
  let db = await open(a);
  await db.run("INSERT INTO workspace (id, name) VALUES ('main', '우리 팀')");
  const u = {
    id: await auth.createUser(db, { name: '민지', email: 'a@x.co', password: 'password-1234', role: 'admin' }),
    role: 'admin',
  };
  let S = await createStore(db);
  await S.create(u, { id: 'zzzz', title: '상위', kind: 'database', def: { props: [] } });
  await S.create(u, { id: 'aaaa', title: '하위 ‘따옴표’ 🙂', parent: 'zzzz', props: { n: 1.5 } });
  await S.addComment(u, 'aaaa', { body: '댓글' });
  const want = await S.all(u);
  await db.close();
  await copy(a, b, () => {});
  db = await open(b);
  S = await createStore(db);
  assert.deepEqual(
    (await S.all(u)).sort((x, y) => (x.id < y.id ? -1 : 1)),
    want.sort((x, y) => (x.id < y.id ? -1 : 1)),
  );
  assert.equal((await S.comments(u, 'aaaa'))[0].body, '댓글');
  assert.equal(await auth.login(db, 'a@x.co', 'password-1234'), u.id);
  await db.close();
  await assert.rejects(
    copy(a, b, () => {}),
    /이미 데이터/,
  );
  fs.rmSync(d, { recursive: true, force: true });
});
