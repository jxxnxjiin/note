'use strict';
/* 사용자가 적은 주소로 서버가 요청을 보낼 때(웹훅, 북마크 미리보기) 쓰는 통로.
   Workers는 사설망에 닿지 않지만, 안쪽 IP를 그대로 적은 주소는 보내기 전에 막는다. */
const net = require('node:net');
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
/* { status, headers, body(Buffer), url } 를 준다. max 바이트까지만 읽고 끊는다. */
async function request(url, { method = 'GET', headers = {}, body, max = 600_000, timeout = 8000, follow = 0, only = null } = {}) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol) || (only === 'https' && u.protocol !== 'https:'))
    throw new Error('https 주소만 쓸 수 있습니다');
  if (u.username || u.password) throw new Error('주소에 계정 정보를 넣을 수 없습니다');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!module.exports.allowInner && (/(^|\.)localhost\.?$/.test(host) || (net.isIP(host) && inner(host)))) throw denied();
  const r = await fetch(u, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(timeout) }),
    to = r.headers.get('location');
  if (follow && r.status >= 300 && r.status < 400 && to) {
    await r.body?.cancel();
    return request(new URL(to, u).href, { headers, max, timeout, follow: follow - 1, only });
  }
  const b = [];
  let n = 0;
  for await (const d of r.body || []) {
    b.push(d);
    n += d.length;
    if (n > max) break;
  }
  return { status: r.status, headers: r.headers, body: Buffer.concat(b), url: u.href };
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
    ct = r.headers.get('content-type') || '';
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
