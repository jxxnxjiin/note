'use strict';
/* 예전(Node 서버) SQLite와 올린 파일을 D1과 R2로 옮긴다. 받는 쪽은 비어 있어야 하고, 원본은 읽기만 한다.
   npm run import -- data/team-note.db            이 컴퓨터의 개발용 저장소로
   npm run import -- data/team-note.db --remote   배포한 곳으로 */
const fs = require('node:fs'),
  path = require('node:path'),
  { DatabaseSync } = require('node:sqlite'),
  { where, lit, query, run, put, temp } = require('./cloud');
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
const KEY = { page_views: ['page_id', 'day', 'viewer'], watchers: ['page_id', 'user_id'], doc_parts: ['page_id', 'kind', 'n'] };
// 앞뒤가 갈라진 이모지가 생기지 않게 글자 단위로 자른다
function* cut(s, n) {
  for (let i = 0; i < s.length;) {
    let e = Math.min(s.length, i + n);
    if (e < s.length && (s.charCodeAt(e) & 0xfc00) === 0xdc00) e--;
    yield s.slice(i, e);
    i = e;
  }
}
// D1은 한 문장이 100KB까지라서 긴 값은 빈 채로 넣고 이어 붙인다
function* insert(table, r, key) {
  const k = Object.keys(r),
    long = k.filter(c => typeof r[c] === 'string' && r[c].length > 2000);
  yield `INSERT INTO ${table} (${k.join(', ')}) VALUES (${k.map(c => (long.includes(c) ? "''" : lit(r[c]))).join(', ')});`;
  for (const c of long)
    for (const x of cut(r[c], 15_000))
      yield `UPDATE ${table} SET ${c} = ${c} || ${lit(x)} WHERE ${key.map(q => `${q} = ${lit(r[q])}`).join(' AND ')};`;
}
function build(old) {
  const sql = ["DELETE FROM workspace WHERE id = 'main';"],
    count = {};
  for (const t of TABLES) {
    const rows = old.prepare(`SELECT * FROM ${t}`).all(),
      key =
        KEY[t] ||
        old
          .prepare(`PRAGMA table_info(${t})`)
          .all()
          .filter(c => c.pk)
          .map(c => c.name);
    count[t] = rows.length;
    for (const r of rows) {
      const { state, blocks, ...rest } = r;
      if (t === 'pages') sql.push(...insert(t, { ...r, parent_id: null }, key));
      else if (t === 'page_docs') {
        sql.push(...insert(t, { ...rest, body: rest.body.slice(0, 600_000) }, key));
        for (const [kind, s] of [
          ['state', state],
          ['blocks', blocks],
        ])
          [...cut(s, 500_000)].forEach((data, n) =>
            sql.push(...insert('doc_parts', { page_id: r.page_id, kind, n, data }, KEY.doc_parts)),
          );
      } else sql.push(...insert(t, t === 'page_versions' ? rest : r, key));
    }
    // 상위 문서는 모두 들어간 뒤에 잇는다
    if (t === 'pages')
      for (const r of rows)
        if (r.parent_id) sql.push(`UPDATE pages SET parent_id = ${lit(r.parent_id)} WHERE id = ${lit(r.id)};`);
  }
  return { sql: sql.join('\n') + '\n', count };
}
module.exports = { build };
if (require.main === module) {
  const file = process.argv.slice(2).find(x => !x.startsWith('--')) || 'data/team-note.db',
    old = new DatabaseSync(file, { readOnly: true }),
    up = path.join(path.dirname(file), 'uploads');
  if (query('SELECT (SELECT COUNT(*) FROM users) + (SELECT COUNT(*) FROM pages) AS n')[0].n)
    throw new Error('받는 D1에 이미 데이터가 있습니다. 비어 있을 때만 옮길 수 있습니다.');
  const list = old.prepare('SELECT id, name FROM files').all(),
    lost = list.filter(f => !fs.existsSync(path.join(up, f.id)));
  // 파일을 먼저 올린다. 중간에 멈추면 D1은 비어 있으므로 다시 돌리면 된다
  for (const f of list) if (!lost.includes(f)) put('files/' + f.id, path.join(up, f.id));
  for (const v of old.prepare('SELECT id, state FROM page_versions').all()) temp(v.state, f => put('versions/' + v.id, f));
  const { sql, count } = build(old);
  run(sql);
  const now = query('SELECT ' + TABLES.map(t => `(SELECT COUNT(*) FROM ${t}) AS ${t}`).join(', '))[0];
  for (const t of TABLES) console.log(`${t}: ${now[t]}개${now[t] === count[t] ? '' : ` (원본은 ${count[t]}개!)`}`);
  if (lost.length) console.log('원본 폴더에 없어 옮기지 못한 파일:', lost.map(f => f.name).join(', '));
  if (TABLES.some(t => now[t] !== count[t])) process.exit(1);
  console.log(`${where === '--remote' ? '배포한 곳으로' : '개발용 저장소로'} 옮겼어요. 전에 쓰던 비밀번호로 로그인하세요.`);
  if (where === '--remote') console.log('npm run deploy를 한 번 더 해서 서버가 새 내용을 읽게 하세요.');
}
