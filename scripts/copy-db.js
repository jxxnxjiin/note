'use strict';
/* 한 DB의 내용을 다른 DB로 옮긴다. 받는 쪽은 비어 있어야 한다. 원본은 읽기만 한다.
   node scripts/copy-db.js sqlite:./data/team-note.db postgres://사용자:비밀번호@호스트:5432/team_note */
const { open } = require('../db');
const TABLES = [
  'workspace',
  'users',
  'sessions',
  'invites',
  'pages',
  'page_docs',
  'page_versions',
  'comments',
  'notifications',
  'reminders',
  'files',
  'api_tokens',
  'audit_log',
  'page_views',
  'activity',
  'push_subs',
  'secrets',
  'watchers',
];
async function copy(fromUrl, toUrl, log = console.log) {
  const from = await open(fromUrl),
    to = await open(toUrl);
  try {
    if (
      Number((await to.get('SELECT COUNT(*) AS n FROM users')).n) ||
      Number((await to.get('SELECT COUNT(*) AS n FROM pages')).n)
    )
      throw new Error('받는 DB에 이미 데이터가 있습니다. 빈 DB를 지정해 주세요.');
    await to.tx(async t => {
      for (const name of TABLES) {
        const rows = await from.all(`SELECT * FROM ${name}`);
        if (name === 'workspace') await t.run('DELETE FROM workspace');
        for (const r of rows) {
          const c = Object.keys(r),
            v = c.map(k => (name === 'pages' && k === 'parent_id' ? null : r[k]));
          await t.run(`INSERT INTO ${name} (${c.join(', ')}) VALUES (${c.map(() => '?').join(', ')})`, v);
        }
        if (name === 'pages')
          for (const r of rows) if (r.parent_id) await t.run('UPDATE pages SET parent_id = ? WHERE id = ?', [r.parent_id, r.id]); // 상위 문서는 모두 들어간 뒤에 잇는다
        const n = Number((await t.get(`SELECT COUNT(*) AS n FROM ${name}`)).n);
        if (n !== rows.length) throw new Error(`${name}: ${rows.length}개 가운데 ${n}개만 옮겨졌습니다`);
        log(`${name}: ${n}개`);
      }
    });
  } finally {
    await from.close();
    await to.close();
  }
}
module.exports = { copy };
if (require.main === module) {
  const [a, b] = process.argv.slice(2);
  if (!a || !b) {
    console.error('쓰는 법: node scripts/copy-db.js <원본 주소> <받을 주소>');
    process.exit(1);
  }
  copy(a, b)
    .then(() =>
      console.log(
        '\n다 옮겼어요. .env의 DATABASE_URL을 새 주소로 바꾸고 서버를 다시 켜세요. 이미지 폴더(UPLOAD_DIR)는 그대로 쓰면 됩니다.',
      ),
    )
    .catch(e => {
      console.error('옮기지 못했어요:', e.message);
      process.exit(1);
    });
}
