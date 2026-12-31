'use strict';
/* 메인 색 하나에서 나머지를 계산한다. 어떤 색을 골라도 글자가 읽히도록 밝기를 재서 맞춘다.
     --main-a, --main-m 작은 표시와 형광펜. 무채색처럼 흰 종이에 묻히는 색이면 한 단계 진하게
     --main 바탕색 / --main-ink 그 위의 글자 / --main-d 어두운 화면의 강조색 / --main-l 밝은 화면의 강조 글자 */
const DEFAULT = '#efefed',
  HEX = /^#[0-9a-f]{6}$/i;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
  hex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
const lum = h => {
  const [r, g, b] = rgb(h).map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const toward = (h, to, bg, need) => {
  for (let k = 0; k <= 1; k += 0.04) {
    const c = hex(rgb(h).map((v, i) => v + (rgb(to)[i] - v) * k));
    if (contrast(c, bg) >= need) return c;
  }
  return to;
};
function derive(h) {
  h = HEX.test(h || '') ? h.toLowerCase() : DEFAULT;
  if (Math.max(contrast(h, '#0b0b0b'), contrast(h, '#ffffff')) < 4.6) h = toward(h, '#ffffff', '#0b0b0b', 4.6);
  const [r, g, b] = rgb(h),
    faint = Math.max(r, g, b) - Math.min(r, g, b) < 24 && contrast(h, '#ffffff') < 1.45,
    d = toward(h, '#ffffff', '#0c0c0c', 9),
    a = faint ? toward(h, '#000000', '#ffffff', 1.45) : h;
  return {
    main: h,
    a,
    m: faint ? a : d,
    ink: contrast(h, '#0b0b0b') >= contrast(h, '#ffffff') ? '#0b0b0b' : '#ffffff',
    d,
    l: toward(h, '#000000', '#ffffff', 5),
  };
}
const css = h => {
  const t = derive(h);
  return `:root{--main:${t.main};--main-ink:${t.ink};--main-d:${t.d};--main-l:${t.l};--main-a:${t.a};--main-m:${t.m}}\n`;
};
// 홈 화면 아이콘(PNG). icon.svg와 같은 그림을 점마다 거리를 재서 그린다
const zlib = require('node:zlib'),
  made = new Map();
function icon(n, h) {
  const t = derive(h),
    key = n + t.main;
  if (made.has(key)) return made.get(key);
  const bg = rgb(t.main),
    page = [
      [19, 15],
      [37.5, 15],
      [45, 22.5],
      [45, 49],
      [19, 49],
    ],
    lines = [
      [
        [25.5, 31],
        [38.5, 31],
      ],
      [
        [25.5, 39],
        [34.5, 39],
      ],
    ],
    seg = (x, y, [a, b], [c, d]) => {
      const k = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
      return Math.hypot(x - a - k * (c - a), y - b - k * (d - b));
    },
    raw = Buffer.alloc(n * (n * 3 + 1)),
    u = 64 / n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * u,
        y = (j + 0.5) * u;
      let inside = false,
        e = 99;
      page.forEach((p, k) => {
        const q = page[(k + 1) % page.length];
        e = Math.min(e, seg(x, y, p, q));
        if (p[1] > y !== q[1] > y && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside;
      });
      const s = Math.min(e, ...lines.map(([a, b]) => seg(x, y, a, b))),
        ink = Math.max(0, Math.min(1, (1.5 - s) / u + 0.5)),
        o = j * (n * 3 + 1) + 1 + i * 3;
      for (let c = 0; c < 3; c++) raw[o + c] = Math.round((inside ? 255 : bg[c]) * (1 - ink) + 11 * ink);
    }
  const chunk = (type, d) => {
      const b = Buffer.concat([Buffer.from(type), d]),
        l = Buffer.alloc(4),
        c = Buffer.alloc(4);
      l.writeUInt32BE(d.length);
      c.writeUInt32BE(zlib.crc32(b));
      return Buffer.concat([l, b, c]);
    },
    head = Buffer.alloc(13);
  head.writeUInt32BE(n, 0);
  head.writeUInt32BE(n, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', head),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  if (made.size > 12) made.clear();
  made.set(key, png);
  return png;
}
module.exports = {
  icon,
  DEFAULT,
  HEX,
  derive,
  contrast,
  css,
};
