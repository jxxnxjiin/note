'use strict';
/* 푸시 알림(Web Push). 외부 서비스 가입 없이 브라우저 회사의 푸시 서버로 바로 보낸다.
   내용은 받는 기기만 풀 수 있게 암호화한다(RFC 8291, RFC 8188). 서명 열쇠는 처음 켤 때 만들어 secrets 표에 둔다(RFC 8292). */
const crypto = require('node:crypto'),
  { request } = require('./net-safe');
const u = s => Buffer.from(String(s), 'base64url'),
  hkdf = (salt, key, info, n) => Buffer.from(crypto.hkdfSync('sha256', key, salt, info, n));

function encrypt(text, p256dh, auth, { salt = crypto.randomBytes(16), priv } = {}) {
  const ua = u(p256dh),
    me = crypto.createECDH('prime256v1');
  if (priv) me.setPrivateKey(u(priv));
  else me.generateKeys();
  const pub = me.getPublicKey(),
    ikm = hkdf(u(auth), me.computeSecret(ua), Buffer.concat([Buffer.from('WebPush: info\0'), ua, pub]), 32),
    key = hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16),
    nonce = hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12),
    c = crypto.createCipheriv('aes-128-gcm', key, nonce),
    size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([
    salt,
    size,
    Buffer.from([pub.length]),
    pub,
    c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])),
    c.final(),
    c.getAuthTag(),
  ]);
}

async function createPush(db, contact) {
  let r = await db.get("SELECT value FROM secrets WHERE name = 'vapid'");
  if (!r) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    await db.run("INSERT INTO secrets (name, value) VALUES ('vapid', ?) ON CONFLICT (name) DO NOTHING", [
      JSON.stringify(privateKey.export({ format: 'jwk' })),
    ]);
    r = await db.get("SELECT value FROM secrets WHERE name = 'vapid'");
  }
  const jwk = JSON.parse(r.value),
    key = crypto.createPrivateKey({ key: jwk, format: 'jwk' }),
    publicKey = Buffer.concat([Buffer.from([4]), u(jwk.x), u(jwk.y)]).toString('base64url');
  const sign = async aud => {
    const p = o => Buffer.from(JSON.stringify(o)).toString('base64url'),
      t =
        p({ typ: 'JWT', alg: 'ES256' }) + '.' + p({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: await contact() });
    return t + '.' + crypto.sign('sha256', Buffer.from(t), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  };
  async function send(userId, data) {
    for (const s of await db.all('SELECT * FROM push_subs WHERE user_id = ?', [userId]))
      try {
        const r = await request(s.endpoint, {
          method: 'POST',
          only: 'https',
          max: 5000,
          headers: {
            ttl: '86400',
            urgency: 'normal',
            'content-type': 'application/octet-stream',
            'content-encoding': 'aes128gcm',
            authorization: `vapid t=${await sign(new URL(s.endpoint).origin)}, k=${publicKey}`,
          },
          body: encrypt(JSON.stringify(data), s.p256dh, s.auth),
        });
        if (r.status === 404 || r.status === 410)
          await db.run('DELETE FROM push_subs WHERE endpoint = ?', [s.endpoint]); // 기기에서 알림을 껐다
        else if (r.status >= 400) console.error('푸시 전송 실패:', new URL(s.endpoint).host, r.status);
      } catch (e) {
        console.error('푸시 전송 실패:', e.message);
      }
  }
  return { publicKey, send };
}
module.exports = { createPush, encrypt };
