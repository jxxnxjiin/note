'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { open } = require('../db'),
  { daily } = require('../scripts/backup');
test('하루에 한 번 백업하고 최근 7개만 남긴다. 백업은 그대로 열린다', async t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-')),
    url = 'sqlite:' + path.join(d, 'a.db'),
    dir = path.join(d, 'backups');
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const db = await open(url);
  await db.run("INSERT INTO workspace (id, name) VALUES ('main', '새벽팀')");
  fs.mkdirSync(dir);
  for (let i = 1; i <= 9; i++) fs.writeFileSync(path.join(dir, `auto-2025-01-0${i}.db`), '');
  fs.writeFileSync(path.join(dir, '2025-01-01_101010.db'), '손으로 뜬 것');
  const f = await daily(db, url);
  assert.equal(await daily(db, url), null);
  await db.close();
  const l = fs.readdirSync(dir);
  assert.equal(l.filter(x => x.startsWith('auto-')).length, 7);
  assert.ok(l.includes('2025-01-01_101010.db') && l.includes(path.basename(f)));
  const b = await open('sqlite:' + f);
  assert.equal((await b.get('SELECT name FROM workspace')).name, '새벽팀');
  await b.close();
});
