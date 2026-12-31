'use strict';
/* 사용자가 적은 주소로 서버가 요청을 보낼 때(웹훅, 북마크 미리보기) 쓰는 통로.
   서버 안쪽 주소로는 가지 못하게, 실제로 연결하는 순간의 IP를 확인한다. */
const http = require('node:http'),
  https = require('node:https'),
  dns = require('node:dns'),
  net = require('node:net');
const block = new net.BlockList();
for (const [a, n] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
])
  block.addSubnet(a, n, 'ipv4');
for (const [a, n] of [
  ['::', 127],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
])
  block.addSubnet(a, n, 'ipv6');
const inner = ip => !net.isIP(ip) || block.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');
const denied = () => new Error('서버 안쪽 주소로는 보낼 수 없습니다');
const lookup = (host, opt, cb) =>
  dns.lookup(host, { ...opt, all: true }, (e, l) => {
    if (e) return cb(e);
    if (!l.length || l.some(x => inner(x.address))) return cb(denied());
    opt.all ? cb(null, l) : cb(null, l[0].address, l[0].family);
  });
/* { status, headers, body(Buffer), url } 를 준다. max 바이트까지만 읽고 끊는다. */
async function request(url, { method = 'GET', headers = {}, body, max = 600_000, timeout = 8000, follow = 0, only = null } = {}) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol) || (only === 'https' && u.protocol !== 'https:'))
    throw new Error('https 주소만 쓸 수 있습니다');
  if (u.username || u.password) throw new Error('주소에 계정 정보를 넣을 수 없습니다');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!module.exports.allowInner && net.isIP(host) && inner(host)) throw denied();
  const r = await new Promise((ok, no) => {
    const q = (u.protocol === 'https:' ? https : http).request(
      u,
      { method, headers, signal: AbortSignal.timeout(timeout), ...(module.exports.allowInner ? {} : { lookup }) },
      res => {
        const b = [];
        let n = 0;
        const done = () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(b), url: u.href });
        res.on('data', d => {
          b.push(d);
          n += d.length;
          if (n > max) {
            done();
            res.destroy();
          }
        });
        res.on('end', done);
        res.on('error', no);
      },
    );
    q.on('error', no);
    q.end(body);
  });
  if (follow && r.status >= 300 && r.status < 400 && r.headers.location)
    return request(new URL(r.headers.location, u).href, { headers, max, timeout, follow: follow - 1, only });
  return r;
}
const meta = (h, ...names) => {
  for (const n of names) {
    const t = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*>`, 'i').exec(h)?.[0],
      c = t && /content=(?:"([^"]*)"|'([^']*)')/i.exec(t);
    if (c && (c[1] || c[2])) return decode(c[1] || c[2]);
  }
  return '';
};
const decode = s =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(Math.min(0x10ffff, parseInt(x, 16))))
    .replace(/&#(\d+);/g, (_, x) => String.fromCodePoint(Math.min(0x10ffff, +x)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, x) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[x])
    .replace(/\s+/g, ' ')
    .trim();
// 웹 페이지의 제목, 설명, 그림 주소
async function preview(url) {
  const r = await request(url, {
      follow: 4,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; TeamNote link preview)',
        accept: 'text/html',
        'accept-language': 'ko,en;q=0.8',
      },
    }),
    ct = r.headers['content-type'] || '';
  if (r.status >= 400 || !/html/.test(ct)) return { title: '', desc: '', image: '' };
  let cs =
      /charset=["']?([\w-]+)/i.exec(ct)?.[1] ||
      /<meta[^>]+charset=["']?([\w-]+)/i.exec(r.body.toString('latin1', 0, 4000))?.[1] ||
      'utf-8',
    h;
  try {
    h = new TextDecoder(cs).decode(r.body);
  } catch {
    h = r.body.toString('utf8');
  }
  const img = meta(h, 'og:image', 'og:image:url', 'twitter:image');
  let image = '';
  try {
    const i = img && new URL(img, r.url);
    if (i && i.protocol === 'https:') image = i.href.slice(0, 1000);
  } catch {}
  return {
    title: (meta(h, 'og:title', 'twitter:title') || decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h)?.[1] || '')).slice(0, 200),
    desc: meta(h, 'og:description', 'description', 'twitter:description').slice(0, 300),
    image,
  };
}
module.exports = { request, preview, inner, allowInner: false };
