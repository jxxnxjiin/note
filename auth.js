'use strict';
/* 비밀번호, 세션, 초대 링크. 비밀번호는 scrypt로, 세션과 초대 토큰은 해시만 저장한다. */
const crypto = require('node:crypto'),
  { promisify } = require('node:util');
const DAY = 864e5,
  scryptOf = promisify(crypto.scrypt);
// 한 번에 32MB를 쓴다. 메모리가 128MB뿐이라 차례로 돌린다
let turn = Promise.resolve();
const scrypt = (...a) => {
  const r = turn.then(() => scryptOf(...a));
  turn = r.catch(() => {});
  return r;
};
const token = (n = 32) => crypto.randomBytes(n).toString('base64url'),
  sha = t => crypto.createHash('sha256').update(String(t)).digest('hex');
const newId = p => p + '_' + crypto.randomBytes(9).toString('hex');
const COLORS = ['#8be8b0', '#ffb3a0', '#a9c8ff', '#ffd66b', '#d5b8ff', '#9be3e8', '#f7b3d6', '#c9dd7a'];

async function hash(pw) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await scrypt(pw, salt, 64, { N: 32768, maxmem: 96e6 })).toString('base64')}`;
}
async function verify(pw, stored) {
  const [, s, h] = String(stored).split('$');
  const want = Buffer.from(h || '', 'base64'),
    got = await scrypt(pw, Buffer.from(s || '', 'base64'), 64, { N: 32768, maxmem: 96e6 });
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
let dummy; // 없는 계정에도 같은 계산을 하게 할 가짜 해시. Workers는 불러오는 중에 난수를 만들 수 없어 처음 쓸 때 만든다

const checkPw = pw => {
  if (typeof pw !== 'string' || pw.length < 10 || pw.length > 200) throw new Error('비밀번호는 10자 이상으로 정해 주세요.');
};
const cleanEmail = e => {
  e = String(e || '')
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) throw new Error('이메일 주소를 확인해 주세요.');
  return e;
};
const cleanName = n => {
  n = String(n || '')
    .replace(/[\u0000-\u001f]/g, '')
    .trim()
    .slice(0, 40);
  if (!n) throw new Error('이름을 적어 주세요.');
  return n;
};

// also: 가입과 함께 처리할 [sql, params] 목록. 가입하지 못하면 이것도 없던 일이 된다
async function createUser(db, { email, name, password, role }, also = []) {
  checkPw(password);
  email = cleanEmail(email);
  name = cleanName(name);
  if (await db.get('SELECT 1 AS x FROM users WHERE email = ?', [email])) throw new Error('이미 가입한 이메일입니다.');
  const n = Number((await db.get('SELECT COUNT(*) AS n FROM users')).n),
    id = newId('u');
  await db.batch([
    ...also,
    [
      'INSERT INTO users (id, email, name, color, role, active, password_hash, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      [id, email, name, COLORS[n % COLORS.length], role, await hash(password), Date.now()],
    ],
  ]);
  return id;
}
async function login(db, email, password) {
  const u = await db.get('SELECT * FROM users WHERE email = ? AND active = 1', [
    String(email || '')
      .trim()
      .toLowerCase(),
  ]);
  const ok = await verify(String(password || ''), u ? u.password_hash : await (dummy ||= hash(token())));
  return u && ok ? u.id : null; // 없는 계정도 같은 시간이 걸리게
}
async function startSession(db, user) {
  const t = token();
  await db.run('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [
    sha(t),
    user,
    Date.now(),
    Date.now() + 30 * DAY,
  ]);
  return t;
}
const userOf = (db, t) =>
  t
    ? db.get(
        'SELECT u.id, u.email, u.name, u.color, u.role, u.prefs FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1',
        [sha(t), Date.now()],
      )
    : null;
const endSession = (db, t) => db.run('DELETE FROM sessions WHERE token_hash = ?', [sha(t || '')]);
const endAll = (db, user, keep) => db.run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [user, sha(keep || '')]);
async function setPassword(db, user, pw) {
  checkPw(pw);
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [await hash(pw), user]);
}
async function invite(db, by, { user = null, role = 'member', page = null } = {}) {
  const t = token(24);
  await db.run(
    'INSERT INTO invites (token_hash, user_id, role, page_id, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [sha(t), user, role, page, by, Date.now(), Date.now() + 7 * DAY],
  );
  return t;
}
const userOfToken = (db, t) =>
  db.get(
    'SELECT u.id, u.email, u.name, u.color, u.role, u.prefs FROM api_tokens a JOIN users u ON u.id = a.user_id WHERE a.token_hash = ? AND u.active = 1',
    [sha(t)],
  );
async function apiToken(db, user, name) {
  const t = 'tn_' + token(30);
  await db.run('INSERT INTO api_tokens (token_hash, user_id, name, created_at) VALUES (?, ?, ?, ?)', [
    sha(t),
    user,
    name,
    Date.now(),
  ]);
  return t;
}
/* 2단계 인증(TOTP, RFC 6238): 인증 앱이 30초마다 만드는 6자리 숫자 */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32 = b => {
  let bits = '';
  for (const x of b) bits += x.toString(2).padStart(8, '0');
  return bits
    .match(/.{1,5}/g)
    .map(x => B32[parseInt(x.padEnd(5, '0'), 2)])
    .join('');
};
const un32 = s => {
  const bits = [...s].map(c => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) || []).map(x => parseInt(x, 2)));
};
function hotp(secret, step) {
  const m = Buffer.alloc(8);
  m.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', un32(secret)).update(m).digest(),
    o = h.at(-1) & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
// 시계가 조금 어긋나도 되게 앞뒤 한 단계까지 받는다. 맞으면 그 단계 번호, 틀리면 0
function totpStep(secret, code, now = Date.now()) {
  const n = Math.floor(now / 30000);
  for (const k of [n, n - 1, n + 1])
    if (crypto.timingSafeEqual(Buffer.from(hotp(secret, k)), Buffer.from(String(code).padEnd(6).slice(0, 6)))) return k;
  return 0;
}
const newSecret = () => b32(crypto.randomBytes(20));
async function totpOn(db, user, secret, step) {
  const codes = Array.from({ length: 8 }, () => b32(crypto.randomBytes(5)).toLowerCase());
  await db.run('UPDATE users SET totp = ? WHERE id = ?', [JSON.stringify({ secret, last: step, codes: codes.map(sha) }), user]);
  return codes;
}
// 앱의 숫자나 예비 코드 하나. 한 번 쓴 것은 다시 쓸 수 없다
const totpUse = (db, user, code) =>
  db.lock('totp:' + user, async () => {
    const r = await db.get('SELECT totp FROM users WHERE id = ?', [user]);
    if (!r?.totp) return true;
    const o = JSON.parse(r.totp),
      c = String(code || '')
        .replace(/[\s-]/g, '')
        .toLowerCase();
    const step = /^\d{6}$/.test(c) ? totpStep(o.secret, c) : 0;
    if (step > o.last) o.last = step;
    else if (c.length === 8 && o.codes.includes(sha(c))) o.codes = o.codes.filter(x => x !== sha(c));
    else return false;
    await db.run('UPDATE users SET totp = ? WHERE id = ?', [JSON.stringify(o), user]);
    return true;
  });
const findInvite = (db, t) =>
  db.get(
    'SELECT i.*, u.name AS user_name FROM invites i LEFT JOIN users u ON u.id = i.user_id WHERE i.token_hash = ? AND i.expires_at > ?',
    [sha(t), Date.now()],
  );
// 초대 링크로 가입하거나 비밀번호를 새로 정한다. 실패하면 링크는 그대로 남고, 성공하면 한 번만 쓸 수 있다
const useInvite = (db, t, f) =>
  db.lock('invite', async () => {
    const inv = await findInvite(db, t),
      used = ['DELETE FROM invites WHERE token_hash = ?', [sha(t)]];
    if (!inv) throw new Error('이미 쓴 링크입니다.');
    if (!inv.user_id) return createUser(db, { ...f, role: inv.role }, [used]);
    checkPw(f.password);
    await db.batch([
      used,
      ['UPDATE users SET password_hash = ? WHERE id = ?', [await hash(f.password), inv.user_id]],
      ['DELETE FROM sessions WHERE user_id = ?', [inv.user_id]],
    ]);
    return inv.user_id;
  });
const cleanup = async db => {
  await db.run('DELETE FROM sessions WHERE expires_at < ?', [Date.now()]);
  await db.run('DELETE FROM invites WHERE expires_at < ?', [Date.now()]);
};
module.exports = {
  sha,
  newId,
  userOfToken,
  apiToken,
  token,
  createUser,
  login,
  startSession,
  userOf,
  endSession,
  endAll,
  setPassword,
  invite,
  findInvite,
  useInvite,
  cleanup,
  checkPw,
  verify,
  newSecret,
  hotp,
  totpStep,
  totpOn,
  totpUse,
};
