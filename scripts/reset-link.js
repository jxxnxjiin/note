'use strict';
/* 관리자가 비밀번호를 잊었을 때: npm run reset-link -- 이메일 --remote
   인증 앱이 든 휴대폰까지 잃어버렸을 때: 끝에 --2fa-off 를 붙인다 */
const { lit, query, run } = require('./cloud'),
  { token, sha } = require('../auth');
const email = String(process.argv.slice(2).find(x => !x.startsWith('--')) || '').toLowerCase(),
  [u] = query(`SELECT id FROM users WHERE email = ${lit(email)}`);
if (!u) {
  console.error('그 이메일로 가입한 사람이 없어요.');
  process.exit(1);
}
const t = token(24),
  now = Date.now();
run(
  `INSERT INTO invites (token_hash, user_id, created_at, expires_at) VALUES (${lit(sha(t))}, ${lit(u.id)}, ${now}, ${now + 7 * 864e5});` +
    (process.argv.includes('--2fa-off') ? `UPDATE users SET totp = NULL WHERE id = ${lit(u.id)};` : ''),
);
console.log(`앱 주소 뒤에 이것을 붙여 열고 새 비밀번호를 정하세요:\n  /invite/${t}`);
