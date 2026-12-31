'use strict';
/* 관리자가 비밀번호를 잊었을 때: npm run reset-link -- 이메일
   인증 앱이 든 휴대폰까지 잃어버렸을 때: npm run reset-link -- 이메일 --2fa-off */
const path = require('node:path');
try {
  process.loadEnvFile(path.join(__dirname, '..', '.env'));
} catch {}
(async () => {
  const db = await require('../db').open(process.env.DATABASE_URL || undefined),
    u = await db.get('SELECT id FROM users WHERE email = ?', [String(process.argv[2] || '').toLowerCase()]);
  if (!u) {
    console.error('그 이메일로 가입한 사람이 없어요.');
    process.exitCode = 1;
  } else {
    if (process.argv.includes('--2fa-off')) {
      await db.run('UPDATE users SET totp = NULL WHERE id = ?', [u.id]);
      console.log('2단계 인증을 껐어요. 아래 주소에서 새 비밀번호를 정하세요.');
    }
    console.log(
      `${process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`}/invite/${await require('../auth').invite(db, null, { user: u.id })}`,
    );
  }
  await db.close();
})();
