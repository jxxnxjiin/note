'use strict';
/* SQLite를 켜 둔 채로 안전하게 복사한다. 서버는 하루에 한 번 저절로 부르고(최근 7개), npm run backup으로 바로 뜰 수도 있다.
   올린 파일(data/uploads)은 따로 복사해 두세요. Postgres는 pg_dump를 쓰세요. */
const fs = require('node:fs'),
  path = require('node:path');
const fileOf = url => (/^postgres/.test(url || '') ? null : (url || 'sqlite:./data/team-note.db').replace(/^sqlite:(\/\/)?/, '')),
  two = n => String(n).padStart(2, '0'),
  day = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
async function backup(db, file, name) {
  const dir = path.join(path.dirname(path.resolve(file)), 'backups'),
    out = path.join(dir, name),
    tmp = out + '.part';
  fs.mkdirSync(dir, { recursive: true });
  fs.rmSync(tmp, { force: true });
  await db.run('VACUUM INTO ?', [tmp]);
  fs.renameSync(tmp, out);
  return out;
}
// 오늘 것이 없으면 뜨고, 저절로 뜬 것은 최근 7개만 남긴다
async function daily(db, url, keep = 7) {
  const file = fileOf(url);
  if (!file || db.kind !== 'sqlite') return null;
  const dir = path.join(path.dirname(path.resolve(file)), 'backups'),
    name = `auto-${day()}.db`;
  if (fs.existsSync(path.join(dir, name))) return null;
  const out = await backup(db, file, name);
  const old = fs
    .readdirSync(dir)
    .filter(f => /^auto-\d{4}-\d\d-\d\d\.db$/.test(f))
    .sort()
    .slice(0, -keep);
  for (const f of old) fs.rmSync(path.join(dir, f));
  return out;
}
module.exports = { backup, daily };
if (require.main === module)
  (async () => {
    try {
      process.loadEnvFile(path.join(__dirname, '..', '.env'));
    } catch {}
    const file = fileOf(process.env.DATABASE_URL);
    if (!file) throw new Error('Postgres는 pg_dump로 백업하세요.');
    const db = require('../db/sqlite').open(file),
      t = new Date();
    console.log(
      '백업했어요:',
      await backup(db, file, `${day(t)}_${two(t.getHours())}${two(t.getMinutes())}${two(t.getSeconds())}.db`),
    );
    await db.close();
  })().catch(e => {
    console.error('백업하지 못했어요:', e.message);
    process.exit(1);
  });
