/* 차트 보기. 색은 고정된 순서로 쓰고, 값은 막대 끝이나 풍선말로 보여 준다. */
'use strict';
const Charts = (() => {
  const { el } = TN,
    SV = (t, a, ...k) => {
      const n = document.createElementNS('http://www.w3.org/2000/svg', t);
      for (const i in a) n.setAttribute(i, a[i]);
      n.append(...k);
      return n;
    };
  function data(c) {
    const { def, v } = c,
      h = v.chart || {},
      ctx = TN.ctx,
      y = def.props.find(p => p.id === h.y),
      x = def.props.find(p => p.id === h.x),
      s = def.props.find(p => p.id === h.s),
      calc = rs =>
        h.fn === 'count' || !y
          ? rs.length
          : (V.agg(
              h.fn,
              rs.map(r => V.raw(r, y, def, ctx)),
              y,
            ) ?? 0);
    const keys = (r, p) => {
      if (!p) return [''];
      if (['date', 'ctime', 'etime'].includes(p.type)) {
        const d = V.raw(r, p, def, ctx);
        return [d instanceof Date ? V.ymd(d).slice(0, 7) : '없음'];
      }
      if (p.type === 'checkbox') return [r.props[p.id] ? '체크됨' : '체크 안 됨'];
      const a = V.raw(r, p, def, ctx),
        l = Array.isArray(a) ? a.map(z => (z?.title !== undefined ? TN.title(z) : V.show(z))) : [V.show(a)];
      const f = l.filter(Boolean);
      return f.length ? f : ['없음'];
    };
    const cat = p => {
      const o = new Map();
      if (p?.options) for (const z of p.options) o.set(z.name, []);
      for (const r of c.rows) for (const k of keys(r, p)) o.has(k) ? o.get(k).push(r) : o.set(k, [r]);
      let l = [...o].filter(z => z[1].length);
      if (p && !p.options)
        l.sort((a, b) => (['date', 'ctime', 'etime'].includes(p.type) ? (a[0] < b[0] ? -1 : 1) : b[1].length - a[1].length));
      return l;
    };
    const X = cat(x),
      S = s ? cat(s).map(z => z[0]) : [''];
    if (S.length > 8) S.splice(7, S.length, '그 외');
    const top = X.slice(0, 24),
      used = new Set(c.rows.flatMap(r => (s ? keys(r, s)[0] : [])));
    if (s) for (let i = S.length - 1; i >= 0; i--) if (S[i] !== '그 외' && !used.has(S[i])) S.splice(i, 1);
    return {
      h,
      y,
      x,
      s,
      S,
      all: calc(c.rows),
      pts: top.map(([k, rs]) => ({
        k,
        v: calc(rs),
        parts: s
          ? S.map(z =>
              calc(
                rs.filter(r => {
                  const kk = keys(r, s)[0];
                  return z === '그 외' ? !S.slice(0, -1).includes(kk) : kk === z;
                }),
              ),
            )
          : null,
      })),
      cut: X.length - top.length,
    };
  }
  const nice = m => {
    if (m <= 0) return [0, 1];
    const e = 10 ** Math.floor(Math.log10(m / 4)),
      st = [1, 2, 2.5, 5, 10].map(k => k * e).find(k => m / k <= 5) || 10 * e,
      o = [];
    for (let i = 0; i <= Math.ceil(m / st - 1e-9); i++) o.push(Math.round(i * st * 1e6) / 1e6);
    return o;
  };
  function draw(c, edit) {
    const d = data(c),
      { h, y } = d,
      // 상태나 선택 속성으로 나눈 차트는 그 항목에 정해 둔 색을 쓴다. 같은 색이 겹치면 정해진 순서의 색을 쓴다
      by = d.s || (h.kind === 'donut' ? d.x : null),
      own = by?.options ? (d.s ? d.S : d.pts.map(p => p.k)).map(n => by.options.find(o => o.name === n)?.color || null) : [],
      set = own.filter(Boolean),
      same = set.length > 0 && new Set(set).size === set.length && own.length <= 8,
      col = i => (same ? (own[i] ? `var(--o-${own[i]})` : 'var(--line)') : `var(--c${(i % 8) + 1})`),
      fm = n => V.fnum(typeof n === 'number' ? Math.round(n * 100) / 100 : n, h.fn === 'count' ? 'num' : y?.fmt),
      name = h.fn === 'count' || !y ? '행 개수' : `${y.name} ${V.FNS[h.fn]}`;
    if (h.kind === 'number') return el('div.bignum', {}, el('b', {}, fm(d.all) || '0'), el('span', {}, name));
    if (!d.x)
      return el(
        'div.empty',
        {},
        el('h2', {}, '무엇으로 나눌지 정해 주세요'),
        el('div.acts', {}, el('button.btn.go', { onclick: edit }, '차트 설정')),
      );
    if (!d.pts.length) return el('p.sub', {}, '그릴 데이터가 없어요.');
    const box = el('figure.chart', { role: 'group', 'aria-label': `${d.x.name}별 ${name}` }),
      plot = el('div.plot'),
      tip = el('div.tip', { hidden: true }),
      show = (e, k, l) => {
        tip.replaceChildren(
          el('b', {}, k),
          ...l.map(([n, v, i]) =>
            el('div', {}, i == null ? null : el('i', { style: `background:${col(i)}` }), n ? n + ' ' : '', el('span', {}, fm(v))),
          ),
        );
        tip.hidden = false;
        const r = box.getBoundingClientRect();
        tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(4, e.clientX - r.left + 12)) + 'px';
        tip.style.top = Math.max(0, e.clientY - r.top - tip.offsetHeight - 10) + 'px';
      },
      hide = () => (tip.hidden = true);
    const legend = names =>
        el(
          'div.leg',
          {},
          names.map((n, i) => el('span', {}, el('i', { style: `background:${col(i)}` }), n)),
        ),
      rowsOf = p => (p.parts ? p.parts.map((v, i) => [d.S[i], v, i]).filter(z => z[1]) : [[name, p.v, null]]);
    box.append(
      el('figcaption', {}, `${d.x.name}별 ${name}`, d.cut > 0 ? el('small', {}, ` 상위 24개. ${d.cut}개는 빠졌어요`) : null),
    );
    if (d.s && h.kind !== 'donut') box.append(legend(d.S));
    box.append(plot, tip);
    const paint = () => {
      const W = Math.max(260, plot.clientWidth),
        P = d.pts,
        max = Math.max(...P.map(p => (p.parts ? p.parts.reduce((a, b) => a + Math.max(0, b), 0) : p.v)), 0);
      let svg;
      if (h.kind === 'donut') {
        const l = P.length > 8 ? [...P.slice(0, 7), { k: '그 외', v: P.slice(7).reduce((a, p) => a + p.v, 0) }] : P,
          T = l.reduce((a, p) => a + Math.max(0, p.v), 0) || 1,
          R = 92,
          q = 58;
        let a = -Math.PI / 2;
        svg = SV('svg', { width: 210, height: 210, viewBox: '-105 -105 210 210' });
        l.forEach((p, i) => {
          const f = Math.max(0, p.v) / T;
          if (!f) return;
          const b = a + Math.min(f, 0.99999) * 2 * Math.PI,
            L = b - a > Math.PI ? 1 : 0,
            at = (r, t) => `${(r * Math.cos(t)).toFixed(2)} ${(r * Math.sin(t)).toFixed(2)}`,
            s = SV('path', {
              d: `M${at(R, a)}A${R} ${R} 0 ${L} 1 ${at(R, b)}L${at(q, b)}A${q} ${q} 0 ${L} 0 ${at(q, a)}Z`,
              fill: col(i),
              stroke: 'var(--bg)',
              'stroke-width': 2,
            });
          s.addEventListener('pointermove', e => show(e, p.k, [[`${Math.round(f * 100)}%`, p.v, i]]));
          s.addEventListener('pointerleave', hide);
          svg.append(s);
          a = b;
        });
        const t = SV('text', { 'text-anchor': 'middle', y: 8, class: 'dt' });
        t.textContent = fm(h.fn === 'count' ? c.rows.length : d.all);
        svg.append(t);
        plot.className = 'plot donut';
        return plot.replaceChildren(
          svg,
          el(
            'div.dl',
            {},
            l.map((p, i) => el('div', {}, el('i', { style: `background:${col(i)}` }), el('span', {}, p.k), el('b', {}, fm(p.v)))),
          ),
        );
      }
      if (h.kind === 'hbar') {
        plot.className = 'plot hb';
        return plot.replaceChildren(
          ...P.map(p => {
            const r = el(
              'div.hr',
              { tabindex: '0', onpointermove: e => show(e, p.k, rowsOf(p)), onpointerleave: hide },
              el('span', {}, p.k),
              el(
                'div',
                {},
                (p.parts || [p.v]).map((v, i) =>
                  v > 0 ? el('i', { style: `width:${(v / (max || 1)) * 100}%;background:${col(i)}` }) : null,
                ),
              ),
              el('b', {}, fm(p.v)),
            );
            return r;
          }),
        );
      }
      const H = 270,
        T = nice(max),
        lab = Math.max(...T.map(t => fm(t).length)) * 8 + 12,
        w = (W - lab - 6) / P.length,
        Y = v => H - 34 - (v / T.at(-1)) * (H - 50),
        X = i => lab + w * i + w / 2,
        tx = (x, yy, s, a = 'middle') => {
          const t = SV('text', { x, y: yy, 'text-anchor': a });
          t.textContent = s;
          return t;
        };
      svg = SV('svg', { width: W, height: H });
      for (const t of T)
        svg.append(SV('line', { x1: lab, x2: W, y1: Y(t), y2: Y(t), class: 'gr' }), tx(lab - 8, Y(t) + 4, fm(t) || '0', 'end'));
      const every = Math.ceil(P.length / Math.max(1, Math.floor((W - lab) / 64)));
      P.forEach((p, i) => {
        if (i % every === 0)
          svg.append(
            tx(
              X(i),
              H - 12,
              p.k.length > Math.max(5, (w * every) / 12) ? p.k.slice(0, Math.max(4, Math.floor((w * every) / 12))) + '…' : p.k,
            ),
          );
      });
      if (h.kind === 'line') {
        (d.s ? d.S : ['']).forEach((_, k) => {
          const g = P.map((p, i) => [X(i), Y(p.parts ? p.parts[k] : p.v)]);
          svg.append(
            SV('path', {
              d: 'M' + g.map(z => z.join(' ')).join('L'),
              fill: 'none',
              stroke: col(k),
              'stroke-width': 2,
              'stroke-linejoin': 'round',
            }),
            ...g.map(z => SV('circle', { cx: z[0], cy: z[1], r: 4, fill: col(k), stroke: 'var(--bg)', 'stroke-width': 2 })),
          );
        });
      } else
        P.forEach((p, i) => {
          const bw = Math.min(46, w * 0.66);
          let y0 = 0;
          (p.parts || [p.v]).forEach((v, k) => {
            if (!(v > 0)) return;
            const a = Y(y0 + v),
              b = Y(y0),
              last = !p.parts || p.parts.slice(k + 1).every(z => !(z > 0)),
              r = last ? Math.min(4, b - a) : 0,
              x = X(i) - bw / 2;
            svg.append(
              SV('path', {
                d: `M${x} ${b - (y0 ? 1 : 0)}V${a + r}Q${x} ${a} ${x + r} ${a}H${x + bw - r}Q${x + bw} ${a} ${x + bw} ${a + r}V${b - (y0 ? 1 : 0)}Z`,
                fill: col(k),
              }),
            );
            y0 += v;
          });
          if (w > 30 && P.length <= 12) {
            const t = tx(X(i), Y(y0) - 6, fm(p.v));
            t.setAttribute('class', 'vl');
            svg.append(t);
          }
        });
      P.forEach((p, i) => {
        const z = SV('rect', { x: X(i) - w / 2, y: 0, width: w, height: H - 30, fill: 'transparent' });
        z.addEventListener('pointermove', e => show(e, p.k, rowsOf(p)));
        z.addEventListener('pointerleave', hide);
        svg.append(z);
      });
      plot.className = 'plot';
      plot.replaceChildren(svg);
    };
    const ro = new ResizeObserver(() => plot.isConnected && paint());
    ro.observe(box);
    requestAnimationFrame(paint);
    box.append(
      el(
        'details',
        {},
        el('summary', {}, '표로 보기'),
        el(
          'div.scroll',
          {},
          el(
            'table',
            {},
            el('tr', {}, el('th', {}, d.x.name), d.s ? d.S.map(z => el('th', {}, z)) : null, el('th', {}, name)),
            d.pts.map(p =>
              el(
                'tr',
                {},
                el('td', {}, p.k),
                p.parts?.map(z => el('td', {}, fm(z))),
                el('td', {}, fm(p.v)),
              ),
            ),
          ),
        ),
      ),
    );
    return box;
  }
  return { draw };
})();
