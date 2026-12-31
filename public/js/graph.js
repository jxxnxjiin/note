/* 그래프 보기: 페이지가 서로 어떻게 연결됐는지 그린다. 점은 페이지, 선은 글 속 연결과 관계형 속성 */
'use strict';
// 볼 수 있는 페이지들로 점과 선을 만든다. center를 주면 거기서 depth 단계까지만 남긴다
function graphData(pages, { center = null, depth = 1, tree = false, lone = false, max = 1500 } = {}) {
  const live = new Map(pages.map(p => [p.id, p])),
    edges = new Map(),
    near = new Map();
  const join = (a, b, kind) => {
    if (a === b || !live.has(a) || !live.has(b)) return;
    const k = a < b ? a + ' ' + b : b + ' ' + a,
      had = edges.get(k);
    if (had) {
      if (kind === 'link') had.kind = kind;
      return;
    }
    edges.set(k, { a, b, kind });
    for (const [x, y] of [
      [a, b],
      [b, a],
    ])
      near.has(x) ? near.get(x).push(y) : near.set(x, [y]);
  };
  for (const p of pages) {
    for (const l of p.links || []) join(p.id, l, 'link');
    for (const x of live.get(p.parent)?.def?.props || [])
      if (x.type === 'relation' && Array.isArray(p.props?.[x.id])) for (const l of p.props[x.id]) join(p.id, l, 'link');
    if (tree && p.parent) join(p.parent, p.id, 'tree');
  }
  const deg = id => near.get(id)?.length || 0;
  let keep;
  if (center) {
    keep = new Set(live.has(center) ? [center] : []);
    let edge = [...keep];
    for (let i = 0; i < depth && edge.length; i++) {
      edge = [...new Set(edge.flatMap(x => near.get(x) || []))].filter(x => !keep.has(x));
      for (const x of edge) keep.add(x);
    }
    keep = [...keep]; // 가까운 것부터 들어 있다
  } else
    keep = pages
      .filter(p => lone || deg(p.id))
      .map(p => p.id)
      .sort((a, b) => deg(b) - deg(a));
  const cut = Math.max(0, keep.length - max),
    ids = new Set(keep.slice(0, max));
  return {
    nodes: [...ids].map(id => ({ id, deg: deg(id) })),
    edges: [...edges.values()].filter(e => ids.has(e.a) && ids.has(e.b)),
    cut,
  };
}
if (typeof module !== 'undefined') module.exports = { graphData };
else
  self.Graph = (() => {
    const { el, ic, P, title, gone } = TN,
      calm = matchMedia('(prefers-reduced-motion:reduce)');
    let g = null; // 지금 떠 있는 그래프

    function draw(box, center) {
      if (g && g.root.parentNode === box && g.center === center) return g.refresh();
      g?.stop();
      g = make(box, center);
    }

    function make(box, center) {
      const opt = { depth: 1, tree: false, lone: false, ...TN.store.get('graph', {}) },
        cv = el('canvas', { role: 'img' }),
        cx = cv.getContext('2d'),
        probe = el('i', { hidden: true }),
        info = el('span.sub', { role: 'status' }),
        none = el('div.empty', { hidden: true }),
        find = el('input.field', { type: 'search', placeholder: '페이지 찾기', 'aria-label': '그래프에서 페이지 찾기' }),
        bar = el('div.gbar'),
        root = el(
          'div.graph',
          {},
          bar,
          el(
            'div.gbox',
            {},
            cv,
            none,
            probe,
            el(
              'div.gzoom',
              {},
              el('button.ib', { 'aria-label': '크게', onclick: () => zoom(1.35) }, ic('plus')),
              el('button.ib', { 'aria-label': '작게', onclick: () => zoom(1 / 1.35) }, '−'),
              el(
                'button.ib',
                {
                  'aria-label': '화면에 맞추기',
                  onclick: () => {
                    auto = true;
                    fit(1);
                    paint();
                  },
                },
                ic('full'),
              ),
            ),
          ),
        );
      const at = new Map(), // id -> 점. 다시 만들어도 자리를 지킨다
        ptr = new Map(), // 누르고 있는 손가락과 마우스
        cam = { x: 0, y: 0, k: 1 };
      let nodes = [],
        edges = [],
        near = new Map(),
        sig = '',
        heat = 0,
        raf = 0,
        auto = true, // 손대기 전까지는 화면에 저절로 맞춘다
        W = 0,
        H = 0,
        hover = null,
        hits = null,
        held = null,
        moved = 0;

      const save = d => {
        Object.assign(opt, d);
        TN.store.set('graph', opt);
        auto = true;
        controls();
        refresh();
      };
      function controls() {
        const tog = (k, l) =>
          el('label', {}, el('input', { type: 'checkbox', checked: opt[k], onchange: e => save({ [k]: e.target.checked }) }), l);
        bar.replaceChildren(
          ...(center
            ? [
                el('a.btn.sm', { href: '#graph' }, '전체 보기'),
                el(
                  'div.gdep',
                  { role: 'group', 'aria-label': '몇 단계까지 볼지' },
                  [1, 2, 3].map(n =>
                    el(
                      'button.btn.sm' + (opt.depth === n ? '.go' : '.quiet'),
                      { 'aria-pressed': String(opt.depth === n), onclick: () => save({ depth: n }) },
                      n + '단계',
                    ),
                  ),
                ),
              ]
            : []),
          tog('tree', '상위·하위도 잇기'),
          ...(center ? [] : [tog('lone', '연결 없는 페이지도')]),
          find,
          info,
        );
      }

      function refresh() {
        const d = graphData(
            [...P.values()].filter(p => !p.template && !gone(p)),
            { ...opt, center },
          ),
          s = JSON.stringify([d.nodes.map(n => n.id), d.edges.map(e => [e.a, e.b, e.kind])]);
        info.textContent =
          `페이지 ${d.nodes.length}개 · 연결 ${d.edges.length}개` + (d.cut ? ` (많아서 ${d.cut}개는 뺐어요)` : '');
        cv.setAttribute('aria-label', `페이지 연결 그래프. ${info.textContent}`);
        none.hidden = d.nodes.length > (center ? 1 : 0);
        none.replaceChildren(
          el(
            'h2',
            {},
            center && !d.nodes.length
              ? '볼 수 없는 페이지예요'
              : center
                ? '이 페이지와 연결된 페이지가 없어요'
                : '아직 연결된 페이지가 없어요',
          ),
          el('p', {}, '글에서 [[ 를 누르고 페이지를 고르면 여기에 선으로 이어져요.'),
        );
        if (s !== sig) {
          const first = !sig;
          sig = s;
          near = new Map(d.nodes.map(n => [n.id, new Set()]));
          for (const e of d.edges) {
            near.get(e.a).add(e.b);
            near.get(e.b).add(e.a);
          }
          nodes = d.nodes.map((n, i) => {
            const o = at.get(n.id) || { id: n.id, vx: 0, vy: 0 };
            if (o.x === undefined) {
              // 새 점은 이미 자리 잡은 이웃 곁에, 없으면 나선으로 놓는다
              const by = [...near.get(n.id)].map(x => at.get(x)).find(Boolean),
                r = by ? 40 : 22 * Math.sqrt(i + 0.5);
              o.x = (by?.x || 0) + r * Math.cos(i * 2.4);
              o.y = (by?.y || 0) + r * Math.sin(i * 2.4);
              at.set(n.id, o);
            }
            o.deg = n.deg;
            o.r = Math.min(16, 4.5 + 1.7 * Math.sqrt(n.deg)) + (n.id === center ? 3 : 0);
            return o;
          });
          for (const id of at.keys()) if (!near.has(id)) at.delete(id);
          edges = d.edges.map(e => ({ kind: e.kind, a: at.get(e.a), b: at.get(e.b) }));
          if (hover && !near.has(hover.id)) hover = null;
          if (held && !near.has(held.id)) held = null;
          heat = first ? 1 : 0.6;
          // 처음에는 어느 정도 펼친 뒤에 보여 준다. 움직임을 줄인 사람에게는 끝까지 계산해서 보여 준다
          const end = performance.now() + (calm.matches ? 1200 : first ? 150 : 0);
          while (heat > 0.01 && performance.now() < end) step();
          if (calm.matches) heat = 0;
          if (auto) fit(1);
        }
        search();
        run();
      }
      function step() {
        const R = 240,
          cells = new Map();
        for (const n of nodes) {
          const k = Math.floor(n.x / R) + ',' + Math.floor(n.y / R);
          cells.has(k) ? cells.get(k).push(n) : cells.set(k, [n]);
        }
        for (const n of nodes) {
          const X = Math.floor(n.x / R),
            Y = Math.floor(n.y / R);
          for (let i = X - 1; i <= X + 1; i++)
            for (let j = Y - 1; j <= Y + 1; j++)
              for (const m of cells.get(i + ',' + j) || []) {
                if (m === n) continue;
                const dx = n.x - m.x || Math.random() - 0.5,
                  dy = n.y - m.y || Math.random() - 0.5,
                  q = Math.max(60, dx * dx + dy * dy);
                if (q > R * R) continue;
                n.vx += (dx / q) * 420 * heat;
                n.vy += (dy / q) * 420 * heat;
              }
          n.vx -= n.x * 0.035 * heat;
          n.vy -= n.y * 0.035 * heat;
        }
        for (const { a, b } of edges) {
          const dx = b.x - a.x,
            dy = b.y - a.y,
            q = Math.hypot(dx, dy) || 1,
            f = (((q - 85) / q) * heat * 0.8) / Math.max(1, Math.min(a.deg, b.deg)),
            w = b.deg / (a.deg + b.deg || 1); // 연결이 많은 점은 덜 끌려간다
          a.vx += dx * f * w;
          a.vy += dy * f * w;
          b.vx -= dx * f * (1 - w);
          b.vy -= dy * f * (1 - w);
        }
        for (const n of nodes) {
          if (n === held) n.vx = n.vy = 0;
          n.x += n.vx *= 0.6;
          n.y += n.vy *= 0.6;
        }
        heat *= 0.983;
      }
      const run = () => {
        raf ||= requestAnimationFrame(() => {
          raf = 0;
          if (!cv.isConnected) return stop();
          if (heat > 0.01) {
            step();
            if (auto) fit(0.15);
          }
          paint();
          if (heat > 0.01) run();
        });
      };
      // 모두 보이는 자리로 t만큼 다가간다(1이면 바로)
      function fit(t) {
        if (!nodes.length || !W) return;
        let a = Infinity,
          b = Infinity,
          c = -Infinity,
          d = -Infinity;
        for (const n of nodes) {
          a = Math.min(a, n.x);
          b = Math.min(b, n.y);
          c = Math.max(c, n.x);
          d = Math.max(d, n.y);
        }
        const k = Math.max(0.08, Math.min(1.6, (W - 140) / (c - a || 1), (H - 120) / (d - b || 1)));
        cam.k += (k - cam.k) * t;
        cam.x += ((a + c) / 2 - cam.x) * t;
        cam.y += ((b + d) / 2 - cam.y) * t;
      }
      const sx = n => (n.x - cam.x) * cam.k + W / 2,
        sy = n => (n.y - cam.y) * cam.k + H / 2,
        size = n => Math.max(2.5, n.r * Math.min(1.5, Math.sqrt(cam.k))),
        color = v => {
          probe.style.color = `var(--${v})`;
          return getComputedStyle(probe).color;
        };
      function paint() {
        const r = devicePixelRatio || 1,
          ink = color('ink'),
          sub = color('sub'),
          line = color('line'),
          bg = color('bg'),
          mark = color('mark'),
          lit = hover && near.get(hover.id),
          on = n => (hover ? n === hover || lit.has(n.id) : !hits || hits.has(n.id));
        cx.setTransform(r, 0, 0, r, 0, 0);
        cx.clearRect(0, 0, W, H);
        for (const pass of [0, 1])
          for (const e of edges) {
            const hot = hover && (e.a === hover || e.b === hover);
            if (+!!hot !== pass) continue;
            cx.globalAlpha = (hover || hits) && !hot ? 0.35 : 1;
            cx.strokeStyle = hot ? ink : e.kind === 'tree' ? line : sub;
            cx.lineWidth = hot ? 1.6 : e.kind === 'tree' ? 1.2 : 0.7;
            cx.setLineDash(e.kind === 'tree' ? [3, 4] : []);
            cx.beginPath();
            cx.moveTo(sx(e.a), sy(e.a));
            cx.lineTo(sx(e.b), sy(e.b));
            cx.stroke();
          }
        cx.setLineDash([]);
        for (const n of nodes) {
          const x = sx(n),
            y = sy(n),
            s = size(n);
          if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
          cx.globalAlpha = on(n) ? 1 : 0.18;
          cx.beginPath();
          // 데이터베이스는 네모, 나머지는 동그라미
          P.get(n.id)?.kind === 'database' ? cx.rect(x - s, y - s, s * 2, s * 2) : cx.arc(x, y, s, 0, 7);
          cx.fillStyle = n.id === center || n === hover || hits?.has(n.id) ? ink : mark;
          cx.fill();
          cx.strokeStyle = ink;
          cx.lineWidth = 1.2;
          cx.stroke();
        }
        // 이름은 중요한 것부터 겹치지 않는 만큼만 쓴다
        const f = getComputedStyle(root).fontFamily,
          put = [],
          rank = n => (n === hover ? 1e9 : 0) + (n.id === center ? 1e8 : 0) + n.deg;
        cx.textAlign = 'center';
        cx.textBaseline = 'top';
        cx.lineJoin = 'round';
        for (const n of nodes.filter(on).sort((a, b) => rank(b) - rank(a))) {
          if (put.length >= 120) break;
          const x = sx(n),
            y = sy(n) + size(n) + 4;
          if (x < 0 || y < 0 || x > W || y > H) continue;
          const t = title(P.get(n.id)),
            s = t.length > 22 ? t.slice(0, 21) + '…' : t;
          cx.font = `${n === hover || n.id === center ? 700 : 500} 13px ${f}`;
          const w = cx.measureText(s).width / 2 + 4;
          if (put.some(o => Math.abs(o.x - x) < o.w + w && Math.abs(o.y - y) < 17)) continue;
          put.push({ x, y, w });
          cx.globalAlpha = 1;
          cx.strokeStyle = bg;
          cx.lineWidth = 4;
          cx.strokeText(s, x, y);
          cx.fillStyle = ink;
          cx.fillText(s, x, y);
        }
        cx.globalAlpha = 1;
      }
      function search() {
        const q = find.value.trim();
        hits = q ? new Set(nodes.filter(n => V.hit(title(P.get(n.id)), q)).map(n => n.id)) : null;
      }
      find.oninput = () => {
        search();
        run();
      };
      find.onkeydown = e => {
        if (e.key !== 'Enter' || e.isComposing || !hits) return;
        const n = nodes.filter(x => hits.has(x.id)).sort((a, b) => b.deg - a.deg)[0];
        if (n) App.peek(n.id);
      };

      /* 손과 마우스: 빈 곳을 끌면 이동, 점을 끌면 옮기기, 누르면 열기, 휠과 두 손가락으로 확대 */
      const pos = e => {
          const b = cv.getBoundingClientRect();
          return { x: e.clientX - b.left, y: e.clientY - b.top };
        },
        pick = (p, more) => {
          let best = null,
            d = more;
          for (const n of nodes) {
            const q = Math.hypot(sx(n) - p.x, sy(n) - p.y) - size(n);
            if (q < d) {
              best = n;
              d = q;
            }
          }
          return best;
        };
      function zoom(f, p = { x: W / 2, y: H / 2 }) {
        const k = Math.max(0.05, Math.min(5, cam.k * f));
        cam.x += (p.x - W / 2) * (1 / cam.k - 1 / k);
        cam.y += (p.y - H / 2) * (1 / cam.k - 1 / k);
        cam.k = k;
        auto = false;
        run();
      }
      cv.addEventListener(
        'wheel',
        e => {
          e.preventDefault();
          zoom(Math.exp(-e.deltaY * (e.deltaMode ? 20 : 1) * (e.ctrlKey ? 0.01 : 0.002)), pos(e));
        },
        { passive: false },
      );
      cv.onpointerdown = e => {
        if (e.button) return;
        cv.setPointerCapture(e.pointerId);
        ptr.set(e.pointerId, pos(e));
        if (ptr.size === 1) {
          moved = 0;
          held = pick(pos(e), e.pointerType === 'mouse' ? 4 : 14);
        } else {
          held = null;
          moved = 99;
        }
      };
      cv.onpointermove = e => {
        const p = pos(e),
          was = ptr.get(e.pointerId);
        if (!was) {
          const n = e.pointerType === 'mouse' ? pick(p, 4) : null;
          if (n !== hover) {
            hover = n;
            cv.style.cursor = n ? 'pointer' : '';
            run();
          }
          return;
        }
        ptr.set(e.pointerId, p);
        if (ptr.size === 2) {
          const o = [...ptr].find(([k]) => k !== e.pointerId)[1],
            a = Math.hypot(was.x - o.x, was.y - o.y),
            b = Math.hypot(p.x - o.x, p.y - o.y);
          if (a && b) zoom(b / a, { x: (p.x + o.x) / 2, y: (p.y + o.y) / 2 });
          return;
        }
        moved += Math.hypot(p.x - was.x, p.y - was.y);
        if (moved < 5) return;
        auto = false;
        if (held) {
          held.x = (p.x - W / 2) / cam.k + cam.x;
          held.y = (p.y - H / 2) / cam.k + cam.y;
          if (!calm.matches) heat = Math.max(heat, 0.25);
        } else {
          cam.x -= (p.x - was.x) / cam.k;
          cam.y -= (p.y - was.y) / cam.k;
        }
        run();
      };
      cv.onpointerup = cv.onpointercancel = e => {
        const n = held;
        if (!ptr.delete(e.pointerId)) return;
        held = null;
        if (e.type === 'pointerup' && n && moved < 5) App.peek(n.id);
      };
      cv.onpointerleave = () => {
        if (!hover || ptr.size) return;
        hover = null;
        run();
      };

      const ro = new ResizeObserver(() => {
          const r = devicePixelRatio || 1;
          W = cv.clientWidth;
          H = cv.clientHeight;
          cv.width = W * r;
          cv.height = H * r;
          if (auto) fit(1);
          paint();
        }),
        dark = matchMedia('(prefers-color-scheme:dark)');
      dark.addEventListener('change', run);
      function stop() {
        cancelAnimationFrame(raf);
        ro.disconnect();
        dark.removeEventListener('change', run);
        if (g?.root === root) g = null;
      }
      controls();
      box.replaceChildren(root);
      ro.observe(cv);
      refresh();
      return { root, center, refresh, stop };
    }
    return { draw };
  })();
