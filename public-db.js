'use strict';
/* 게시한 데이터베이스를 읽기 전용 HTML로 그린다. 앱의 표·보드·캘린더·타임라인·갤러리·목록·피드·차트와 같은 모양(style.css)을 쓴다. */
const V = require('./public/js/values.js'),
  { esc } = require('./public/js/render.js');
const NAME = {
  table: '표',
  board: '보드',
  list: '목록',
  calendar: '캘린더',
  timeline: '타임라인',
  gallery: '갤러리',
  feed: '피드',
  chart: '차트',
};
const COLORS = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'],
  bg = c => 'bg-' + (COLORS.includes(c) ? c : 'gray'),
  tag = o => `<span class="tag ${bg(o.color)}">${esc(o.name)}</span>`,
  IMG = /\.(png|jpe?g|gif|webp)$/i;
const coverCss = c =>
  /^\/_blob\/[0-9a-f]{32}$/.test(c || '')
    ? `background-image:url(${c})`
    : /^#[0-9a-f]{6}$/i.test(c || '')
      ? `background:${c}`
      : '';

/* o: { ctx, href(id), view(고른 보기 id), link(보기 id) -> 주소, month('2026-12'), title } */
function render(db, all, o) {
  const def = db.def,
    { ctx } = o,
    views = def.views.filter(v => NAME[v.type]);
  if (!views.length) views.push({ id: 'all', type: 'table', name: '표' });
  const v = views.find(x => x.id === o.view) || views[0],
    rows = V.query(all, v, def, ctx).slice(0, 500),
    props = def.props.filter(p => !['button', 'title'].includes(p.type) && V.shown(v, p));
  const name = r => {
      const h = o.href(r.id),
        t = esc((r.icon && !r.icon.startsWith('/') ? r.icon + ' ' : '') + (r.title || '제목 없음'));
      return h ? `<a class="rowl" href="${esc(h)}">${t}</a>` : t;
    },
    cell = (r, p) => {
      const x = r.props[p.id],
        opt = i => p.options?.find(a => a.id === i);
      if (p.type === 'select' || p.type === 'status') return opt(x) ? tag(opt(x)) : '';
      if (p.type === 'multi') return `<span class="tags">${(x || []).map(opt).filter(Boolean).map(tag).join('')}</span>`;
      if (p.type === 'files')
        return (x || [])
          .map(f =>
            IMG.test(f.name)
              ? `<img class="thumb" src="/_blob/${esc(f.id)}" alt="${esc(f.name)}">`
              : `<a href="/_blob/${esc(f.id)}">${esc(f.name)}</a>`,
          )
          .join(' ');
      if (p.type === 'url' && /^https?:\/\//i.test(x || ''))
        return `<a href="${esc(x)}" target="_blank" rel="noopener noreferrer">${esc(x.replace(/^https?:\/\/(www\.)?/, ''))}</a>`;
      if (p.type === 'checkbox') return x ? '✓' : '';
      const t = V.fmt(r, p, def, ctx);
      if (!t) return '';
      const n = V.raw(r, p, def, ctx),
        w =
          p.type === 'number' && p.bar && typeof n === 'number'
            ? (n / (p.fmt === 'percent' ? 1 : p.max || 100)) * 100
            : p.type === 'rollup' && typeof n === 'string' && n.endsWith('%')
              ? parseFloat(n)
              : null;
      if (w != null) return `<span class="nbar">${esc(t)}<i><b style="width:${Math.max(0, Math.min(100, w))}%"></b></i></span>`;
      return `<span${p.type === 'date' && V.late(r, p, def) ? ' class="late"' : ''}>${esc(t)}</span>`;
    },
    cells = r =>
      props
        .map(p => cell(r, p))
        .filter(Boolean)
        .map(x => `<div>${x}</div>`)
        .join(''),
    cover = r => {
      const k = v.cover ?? 'cover';
      if (!k) return '';
      const f = k !== 'cover' && (r.props[k] || []).find(x => IMG.test(x.name));
      return `<div class="cv" style="${k === 'cover' ? coverCss(r.cover) : f ? `background-image:url(/_blob/${esc(f.id)})` : ''}">${(k === 'cover' ? r.cover : f) ? '' : esc(r.snippet || '')}</div>`;
    },
    card = (r, cv) =>
      `<div class="card${V.tint(r, v, def)}">${cv ? cover(r) : ''}<div class="ct"><b>${name(r)}</b></div>${props.length ? `<div class="cp">${cells(r)}</div>` : ''}</div>`,
    dateP = def.props.find(p => p.id === v.date),
    ev = r => V.tint(r, v, def) || V.hue(r, def) || ' bg-main',
    span = r => {
      const a = dateP && V.raw(r, dateP, def, ctx);
      return a instanceof Date
        ? [V.toDate(V.ymd(a)), r.props[dateP.id]?.e ? V.toDate(r.props[dateP.id].e.slice(0, 10)) : V.toDate(V.ymd(a))]
        : null;
    };
  const VIEW = {
    table: () =>
      `<div class="scroll"><table class="pubt"><tr><th>${esc(def.props.find(p => p.type === 'title')?.name || '이름')}</th>${props.map(p => `<th>${esc(p.name)}</th>`).join('')}</tr>${rows.map(r => `<tr class="${V.tint(r, v, def).trim()}"><td><b>${name(r)}</b></td>${props.map(p => `<td>${cell(r, p)}</td>`).join('')}</tr>`).join('')}</table></div>`,
    board: () => {
      const g = def.props.find(p => p.id === v.group);
      if (!g) return VIEW.table();
      const cols = g.options
        ? g.options.map(x => ({
            head: tag(x),
            color: x.color,
            rows: rows.filter(r => [].concat(r.props[g.id] ?? []).includes(x.id)),
          }))
        : [...new Set(rows.map(r => V.fmt(r, g, def, ctx)))]
            .filter(Boolean)
            .map(t => ({ head: esc(t), rows: rows.filter(r => V.fmt(r, g, def, ctx) === t) }));
      const none = rows.filter(r =>
        g.options ? ![].concat(r.props[g.id] ?? []).some(i => g.options.some(x => x.id === i)) : !V.fmt(r, g, def, ctx),
      );
      if (none.length) cols.push({ head: esc(g.name + ' 없음'), rows: none });
      return `<div class="board">${cols
        .filter(c => c.rows.length || !v.hideEmpty)
        .map(
          c =>
            `<div class="col ${bg(c.color)}"><h3>${c.head}<span>${c.rows.length}</span></h3>${c.rows.map(r => card(r)).join('')}</div>`,
        )
        .join('')}</div>`;
    },
    list: () =>
      rows.map(r => `<div class="lrow${V.tint(r, v, def)}"><b>${name(r)}</b><span class="cp">${cells(r)}</span></div>`).join(''),
    gallery: () =>
      `<div class="gallery">${rows
        .map(r =>
          card(
            r,
            rows.some(x => x.snippet || ((v.cover ?? 'cover') === 'cover' ? x.cover : x.props[v.cover]?.length)),
          ),
        )
        .join('')}</div>`,
    feed: () =>
      `<div class="feed">${rows.map(r => `<article><h3>${name(r)}</h3>${props.length ? `<div class="cp">${cells(r)}</div>` : ''}${r.snippet ? `<p>${esc(r.snippet)}</p>` : ''}</article>`).join('')}</div>`,
    calendar: () => {
      if (!dateP) return VIEW.table();
      const now = new Date(),
        m = /^(\d{4})-(\d\d)$/.exec(o.month || ''),
        first = m ? new Date(+m[1], +m[2] - 1, 1) : new Date(now.getFullYear(), now.getMonth(), 1),
        s = V.add(first, -first.getDay(), 'd'),
        n = Math.ceil((first.getDay() + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7) * 7,
        ym = k => V.ymd(new Date(first.getFullYear(), first.getMonth() + k, 1)).slice(0, 7),
        sp = rows.map(r => [r, span(r)]).filter(x => x[1]);
      let h = `<div class="calh"><h3>${first.getFullYear()}년 ${first.getMonth() + 1}월</h3><a class="ib" aria-label="이전 달" href="${esc(o.link(v.id, ym(-1)))}">‹</a><a class="ib" aria-label="다음 달" href="${esc(o.link(v.id, ym(1)))}">›</a></div><div class="cal">${[...'일월화수목금토'].map(x => `<b>${x}</b>`).join('')}`;
      for (let i = 0; i < n; i++) {
        const d = V.add(s, i, 'd'),
          l = sp.filter(([, [a, b]]) => d >= a && d <= b);
        h += `<div class="day${d.getMonth() !== first.getMonth() ? ' dim' : ''}${V.ymd(d) === V.ymd(now) ? ' now' : ''}"><div class="dn"><span>${d.getDate()}</span></div>${l
          .slice(0, 4)
          .map(
            ([r]) =>
              `<a class="ev${ev(r)}"${o.href(r.id) ? ` href="${esc(o.href(r.id))}"` : ''}>${esc(r.title || '제목 없음')}</a>`,
          )
          .join('')}${l.length > 4 ? `<span class="evm">+${l.length - 4}</span>` : ''}</div>`;
      }
      return h + '</div>';
    },
    timeline: () => {
      const sp = rows.map(r => [r, span(r)]).filter(x => x[1]);
      if (!sp.length) return VIEW.table();
      let a = Math.min(...sp.map(x => +x[1][0])),
        b = Math.max(...sp.map(x => +x[1][1]));
      a = V.add(new Date(a), -2, 'd');
      b = V.add(new Date(b), 3, 'd');
      const days = Math.min(730, Math.max(14, Math.round((b - a) / 864e5))),
        at = d => ((d - a) / 864e5 / days) * 100,
        step = days > 200 ? 30 : days > 60 ? 14 : 7,
        marks = Array.from({ length: Math.ceil(days / step) }, (_, i) => V.add(a, i * step, 'd')).filter(d => at(d) < 95),
        t = at(V.toDate(V.ymd(new Date())));
      return `<div class="ptl"><div class="ptlh">${marks.map(d => `<span style="left:${at(d)}%">${d.getMonth() + 1}/${d.getDate()}</span>`).join('')}</div>${sp
        .map(
          ([r, [x, y]]) =>
            `<div class="ptlr"><b>${name(r)}</b><div>${marks.map(d => `<u style="left:${at(d)}%"></u>`).join('')}<i class="${ev(r).trim()}" style="left:${at(x)}%;width:${Math.max(0.8, Math.min(100, at(V.add(y, 1, 'd'))) - at(x))}%" title="${esc(V.fmt(r, dateP, def, ctx))}"></i>${t > 0 && t < 100 ? `<s style="left:${t}%"></s>` : ''}</div></div>`,
        )
        .join('')}</div>`;
    },
    chart: () => {
      const c = v.chart || {},
        x = def.props.find(p => p.id === c.x);
      if (!x) return VIEW.table();
      const y = def.props.find(p => p.id === c.y),
        g = new Map(x.options ? x.options.map(q => [q.name, { rows: [], color: q.color }]) : []);
      for (const r of rows)
        for (const k of x.options
          ? [].concat(r.props[x.id] ?? []).map(i => x.options.find(q => q.id === i)?.name)
          : [V.fmt(r, x, def, ctx) || '없음'])
          if (k) (g.get(k) || g.set(k, { rows: [] }).get(k)).rows.push(r);
      const l = [...g].map(([k, q]) => {
          const n = V.agg(c.fn || 'count', y ? q.rows.map(r => V.raw(r, y, def, ctx)) : q.rows.map(() => 1), y || x);
          return [k, typeof n === 'number' ? n : q.rows.length, q.color];
        }),
        mx = Math.max(...l.map(q => q[1]), 1e-9);
      return `<div class="pbars">${l.map(([k, n, q]) => `<div><span>${esc(k)}</span><i><b style="background:var(--o-${COLORS.includes(q) ? q : 'blue'});width:${(Math.max(0, n) / mx) * 100}%"></b></i><em>${esc(V.fnum(n, y?.fmt))}</em></div>`).join('')}</div>`;
    },
  };
  const tabs =
    views.length > 1
      ? `<nav class="tabs">${views.map(x => `<a href="${esc(o.link(x.id))}"${x.id === v.id ? ' aria-current="true"' : ''}>${esc(x.name || NAME[x.type])}</a>`).join('')}</nav>`
      : '';
  return `<section class="db pubdb" id="db-${esc(db.id)}">${o.title ? `<h3 class="dbt">${esc((db.icon && !db.icon.startsWith('/') ? db.icon + ' ' : '') + (db.title || '제목 없음'))}</h3>` : ''}${tabs}<div class="dbbody v-${v.type}">${rows.length || ['calendar', 'board'].includes(v.type) ? VIEW[v.type]() : '<p class="sub">아직 내용이 없어요.</p>'}</div></section>`;
}
module.exports = { render };
