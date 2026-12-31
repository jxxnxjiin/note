/* 화면 공통 도구: 요소 만들기, 메뉴, 대화상자, API, 실시간 상태, 본문 연결. 모두 TN 아래에 있다. */
'use strict';
const TN = (() => {
  const $ = id => document.getElementById(id);
  const ICON = {
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    board: '<rect x="4" y="4" width="6.5" height="16" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="10" rx="1.5"/>',
    graph:
      '<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="9" r="2.5"/><circle cx="10" cy="18" r="2.5"/><path d="M8.5 7.500l7 1M7 9.300l2.200 6.300M16.300 10.900l-4.600 5.300"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>',
    trash: '<path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5"/>',
    in: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    out: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
    edit: '<path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19z"/>',
    chev: '<path d="M9 5.5l6.5 6.5L9 18.5"/>',
    down: '<path d="M6 9.5l6 6 6-6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    week: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c1-4 4-5.5 7.5-5.5s6.500 1.500 7.500 5.500"/>',
    star: '<path d="M12 4l2.5 5.2 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
    copy: '<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="2"/><path d="M15.500 5.500v-1.500h-11.500v11.500h1.500"/>',
    move: '<path d="M4 6.500h6l2 2.500h8v10h-16z"/>',
    clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.500l3.500 2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
    bullet:
      '<path d="M9.500 6.500h10.500M9.500 12h10.500M9.500 17.500h10.500"/><path d="M4.800 6.500h.01M4.800 12h.01M4.800 17.500h.01" stroke-width="3"/>',
    num: '<path d="M10 6.500h10M10 12h10M10 17.500h10M4 5l1.500-.800v4.600M3.800 15.300c.5-1 2.600-.9 2.500.4-.1 1-2.500 1.700-2.500 3.300h2.700" stroke-width="1.500"/>',
    todo: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12.300l3 3 5.300-6"/>',
    quote: '<path d="M5 5v14M10 8h9M10 12h9M10 16h6"/>',
    call: '<rect x="3.500" y="5" width="17" height="14" rx="3"/><path d="M8 10h8M8 14h5"/>',
    code: '<path d="M8.500 7L3.500 12l5 5M15.500 7l5 5-5 5"/>',
    hr: '<path d="M4 12h16"/>',
    table: '<rect x="4" y="5" width="16" height="14" rx="1.500"/><path d="M4 10h16M4 14.500h16M12 5v14"/>',
    img: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l4.500-4 3.500 3 3-2.500 5 4"/><circle cx="15.500" cy="9" r="1.200"/>',
    inbox:
      '<path d="M4 13.500l2.500-8.500h11l2.500 8.500v5.500h-16z"/><path d="M4 13.500h4.500l1.500 2.500h4l1.500-2.500h4.500"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v3M12 17.500v3M3.500 12h3M17.500 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2"/>',
    chat: '<path d="M4 5.500h16v11h-9l-4 3.500v-3.500h-3z"/>',
    lock: '<rect x="5.500" y="10.500" width="13" height="9.500" rx="2"/><path d="M8.500 10.500v-3a3.500 3.500 0 0 1 7 0v3"/>',
    filter: '<path d="M4 6.500h16M7 12h10M10 17.500h4"/>',
    sort: '<path d="M8 5v14M4.500 15.500L8 19l3.500-3.500M16 19V5M12.500 8.500L16 5l3.500 3.500"/>',
    eye: '<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.500"/>',
    side: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M14 5v14"/>',
    full: '<path d="M5 10V5h5M19 14v5h-5M5 5l5.500 5.500M19 19l-5.500-5.500"/>',
    bolt: '<path d="M13 3.500L5.500 13.500h5.500l-1 7 7.500-10h-5.500z"/>',
    team: '<circle cx="9" cy="9" r="3.500"/><path d="M3 19c.8-3.300 3-4.800 6-4.800s5.200 1.500 6 4.800M15.500 5.800a3.500 3.500 0 0 1 0 6.400M17.500 14.800c2 .7 3 2 3.500 4.200"/>',
    smile: '<circle cx="12" cy="12" r="8.500"/><path d="M8.500 14c1.800 2.500 5.200 2.500 7 0M9 9.500h.01M15 9.500h.01"/>',
    play: '<path d="M8 5.500l10 6.500-10 6.500z"/>',
    db: '<ellipse cx="12" cy="6.500" rx="7.500" ry="3"/><path d="M4.500 6.500v11c0 1.700 3.400 3 7.500 3s7.500-1.300 7.500-3v-11M4.500 12c0 1.700 3.400 3 7.500 3s7.500-1.300 7.500-3"/>',
    home: '<path d="M4 11.500L12 4.500l8 7v8h-5.500v-5h-5v5H4z"/>',
    page: '<path d="M6.500 3.500h7.500l4 4v13h-11.500z"/><path d="M14 3.500v4h4"/>',
    undo: '<path d="M8.500 5L4.500 9l4 4M5 9h9a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15.500 5l4 4-4 4M19 9h-9a5 5 0 0 0 0 10h3"/>',
    hl: '<path d="M8 15l-2 4.500h5l1-1.500M8 15l8-10.500 4 3.200-8 10.300z"/>',
    text: '<path d="M6 6h12M12 6v13"/>',
    indent: '<path d="M4 5.5h16M11 10.500h9M11 15h9M4 19.500h16M4 10l3 2.700-3 2.700"/>',
    outdent: '<path d="M4 5.500h16M11 10.500h9M11 15h9M4 19.500h16M7 10l-3 2.700 3 2.700"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down2: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    chart: '<path d="M4 4.500v15h16"/><path d="M8.500 16v-4M12.500 16V8M16.500 16v-6"/>',
    line: '<path d="M4 7h9M8 12h11M5 17h8"/>',
    feed: '<rect x="4.500" y="4.500" width="15" height="6" rx="1.500"/><rect x="4.500" y="13.500" width="15" height="6" rx="1.500"/>',
  };
  const ic = n => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'i');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICON[n] || '';
    return s;
  };
  document.querySelectorAll('[data-i]').forEach(b => b.prepend(ic(b.dataset.i)));
  const el = (tag, p, ...kids) => {
    const [t, ...c] = tag.split(/[.\s#]+/),
      n = document.createElement(t);
    if (c.length) n.className = c.join(' ');
    for (const k in p || {}) {
      const v = p[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat(9).filter(x => x != null && x !== false));
    return n;
  };
  const rid = (n = 10) => {
    const b = crypto.getRandomValues(new Uint8Array(n));
    return [...b].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
  };
  const store = {
    get(k, d) {
      try {
        return JSON.parse(localStorage.getItem('tn-' + k)) ?? d;
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('tn-' + k, JSON.stringify(v));
      } catch {}
    },
  };
  /* ---------- 알림, 메뉴, 대화상자 ---------- */
  let toastT;
  function toast(t, act, fn) {
    clearTimeout(toastT);
    (dlg.open ? dlg : document.body).append($('toast'));
    $('toast').replaceChildren(
      el('span', {}, t),
      act
        ? el(
            'button',
            {
              onclick: () => {
                $('toast').hidden = true;
                fn();
              },
            },
            act,
          )
        : '',
    );
    $('toast').hidden = false;
    toastT = setTimeout(() => ($('toast').hidden = true), act ? 7000 : 3800);
  }
  const dlg = $('dlg');
  let menuClose = null;
  function closeMenu() {
    if (!$('menu').hidden) {
      $('menu').hidden = true;
      $('menu').replaceChildren();
      const f = menuClose;
      menuClose = null;
      f?.();
    }
  }
  function openMenu(at, items, o = {}) {
    closeMenu();
    const m = $('menu');
    (o.host || (dlg.open ? dlg : document.body)).append(m);
    const r = at.getBoundingClientRect ? at.getBoundingClientRect() : at;
    let list = el('div');
    const draw = its =>
      list.replaceChildren(
        ...its.map((x, i) =>
          x === '-'
            ? el('hr')
            : x.head
              ? el('p.mh', {}, x.head)
              : el(
                  'button',
                  {
                    type: 'button',
                    class: i === o.idx ? 'on' : null,
                    onpointerdown: e => o.keep && e.preventDefault(),
                    onclick: () => {
                      closeMenu();
                      x.run();
                    },
                  },
                  x.node || (x.icon ? ic(x.icon) : null),
                  x.node ? null : el('span.t', {}, x.label),
                  x.on ? el('small', {}, ic('check')) : x.hint ? el('small', {}, x.hint) : null,
                ),
        ),
      );
    if (o.search) {
      let n = 0;
      m.append(
        el('input.field', {
          placeholder: o.placeholder || '이름으로 찾기',
          id: 'menuq',
          autocomplete: 'off',
          onkeydown: e => {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault();
              list.querySelector('button')?.click();
            }
          },
          oninput: async e => {
            const k = ++n,
              r = await o.search(e.target.value);
            if (k === n) draw(r);
          },
        }),
      );
      o.search('').then(draw);
    } else draw(items);
    m.append(list);
    m.hidden = false;
    menuClose = o.onclose;
    const w = m.offsetWidth,
      h = Math.min(innerHeight * 0.6, 440, m.offsetHeight || 200),
      below = innerHeight - r.bottom;
    m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
    m.style.top = (below < h + 12 && r.top > below ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    if (o.search && HOVER)
      $('menuq').focus(); // 휴대폰에서는 자판이 목록을 가리지 않게 둔다
    else if (!o.keep) list.querySelector('button')?.focus({ preventScroll: true });
  }
  addEventListener(
    'pointerdown',
    e => {
      if (!$('menu').contains(e.target)) closeMenu();
    },
    true,
  );
  addEventListener(
    'keydown',
    e => {
      if (e.key === 'Escape' && !$('menu').hidden) {
        e.stopPropagation();
        e.preventDefault();
        closeMenu();
      }
    },
    true,
  );
  $('menu').addEventListener('keydown', e => {
    const b = [...$('menu').querySelectorAll('button')],
      i = b.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      b[(i + 1) % b.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      b[(i - 1 + b.length) % b.length]?.focus();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      closeMenu();
    }
  });
  let dlgDone = null;
  function dialog(title, ...body) {
    closeMenu();
    dlg.className = '';
    $('dlgt').textContent = title;
    $('dlgb').replaceChildren(...body.flat(9).filter(Boolean));
    if (!dlg.open) dlg.showModal();
    return new Promise(r => (dlgDone = r));
  }
  const closeDlg = v => {
    const f = dlgDone;
    dlgDone = null;
    if (dlg.open) dlg.close();
    f?.(v);
  };
  $('dlgx').onclick = () => closeDlg();
  dlg.addEventListener('close', () => {
    if (!dlg.open) closeDlg();
  });
  dlg.addEventListener('pointerdown', e => {
    if (e.target === dlg) closeDlg();
  });
  const ask = (title, text, yes = '확인') =>
    dialog(
      title,
      el('p', {}, text),
      el(
        'div.acts',
        {},
        el('button.btn.quiet', { onclick: () => closeDlg(false) }, '취소'),
        el('button.btn.go', { onclick: () => closeDlg(true) }, yes),
      ),
    );
  function askText(title, label, value, yes, type) {
    const i = el('input.field', { id: 'askinput', value, type, autocomplete: type && 'new-password' });
    return dialog(
      title,
      el(
        'form',
        {
          onsubmit: e => {
            e.preventDefault();
            closeDlg(i.value.trim());
          },
        },
        el('label', { for: 'askinput' }, label),
        i,
        el('div.acts', {}, el('button.btn.go', {}, yes)),
      ),
    );
  }
  async function copyText(t) {
    try {
      await navigator.clipboard.writeText(t);
      toast('복사했어요');
    } catch {
      dialog('직접 복사해 주세요', el('textarea.field', { rows: 4, readonly: true }, t));
    }
  }

  /* ---------- API ---------- */
  const CID = rid(20);
  async function api(method, url, data, raw) {
    let r;
    try {
      r = await fetch('/api/' + url, {
        method,
        headers: data === undefined || raw ? {} : { 'content-type': 'application/json' },
        body: data === undefined ? undefined : raw ? data : JSON.stringify(data),
      });
    } catch {
      throw { code: 'offline', message: '서버에 연결할 수 없어요' };
    }
    if (r.status === 401) {
      location.href = '/login';
      throw { code: 'signed_out', message: '로그인이 필요해요' };
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: j.code, message: j.message || '저장하지 못했어요', status: r.status };
    return j;
  }
  const tell = e => {
      if (e?.message) toast(e.message);
    },
    quiet = p => p.catch(() => {});

  /* ---------- 상태: 볼 수 있는 모든 페이지의 정보를 들고 있고, 서버가 알려 주는 변경을 반영한다 ---------- */
  const P = new Map(),
    subs = new Set();
  let me = null,
    members = [],
    prefs = {},
    workspace = { name: '팀 노트' },
    inbox = [],
    watch = new Set(),
    peers = [],
    ready = false,
    kidIx = null,
    tick = 0;
  const changed = () => {
      kidIx = null;
      if (!tick)
        tick = requestAnimationFrame(() => {
          tick = 0;
          for (const f of [...subs])
            try {
              f();
            } catch (e) {
              console.error(e);
            }
        });
    },
    onChange = f => {
      subs.add(f);
      return () => subs.delete(f);
    };
  async function boot() {
    const d = await api('GET', 'boot');
    P.clear();
    for (const p of d.pages) P.set(p.id, p);
    me = d.me;
    members = d.members;
    prefs = d.prefs || {};
    workspace = d.workspace;
    inbox = d.inbox;
    watch = new Set(d.watch || []);
    ready = true;
    changed();
  }
  const page = id => P.get(id),
    title = p => p?.title?.trim() || '제목 없음',
    parentOf = p => (p?.parent ? P.get(p.parent) : null),
    path = p => {
      const a = [],
        s = new Set();
      while (p && !s.has(p.id)) {
        s.add(p.id);
        a.unshift(p);
        p = parentOf(p);
      }
      return a;
    },
    gone = p => path(p).some(x => x.trash);
  const kids = id => {
    if (!kidIx) {
      kidIx = new Map();
      for (const p of P.values())
        if (!p.trash) {
          const k = p.parent && P.has(p.parent) ? p.parent : null;
          kidIx.has(k) ? kidIx.get(k).push(p) : kidIx.set(k, [p]);
        }
      for (const l of kidIx.values()) l.sort((a, b) => a.ord - b.ord || a.at - b.at);
    }
    return kidIx.get(id ?? null) || [];
  };
  const rows = id => kids(id).filter(p => !p.template && p.kind === 'page'),
    under = id => {
      const o = [];
      (function w(i) {
        for (const p of P.values())
          if (p.parent === i && !o.includes(p)) {
            o.push(p);
            w(p.id);
          }
      })(id);
      return o;
    };
  const LV = { none: 0, view: 1, comment: 2, edit: 3, full: 4 },
    level = id => {
      for (let n = P.get(id), i = 0; n && i < 300; i++, n = P.get(n.parent))
        if (n.access)
          return n.by === me.id && me.role !== 'guest'
            ? 4
            : Math.max(LV[n.access.users?.[me.id]] ?? 0, me.role === 'guest' ? 0 : (LV[n.access.team] ?? 0));
        else if (!P.has(n.parent)) return me.role === 'guest' ? 1 : n.parent ? 1 : 4;
      return 0;
    },
    canEdit = id => level(id) >= 3;
  const flight = new Map(); // 아직 답을 못 받은 변경은 실시간 알림보다 먼저 보이게 둔다
  async function patch(id, d) {
    const p = P.get(id);
    if (!p) return;
    const n = { ...p, ...d, props: d.props ? { ...p.props, ...d.props } : p.props, uat: Date.now(), uby: me.id };
    for (const k in d.props || {}) if (d.props[k] == null) delete n.props[k];
    P.set(id, n);
    changed();
    flight.set(id, (flight.get(id) || 0) + 1);
    try {
      const r = await api('PATCH', 'pages/' + id, d);
      if (flight.get(id) === 1) P.set(id, r);
      return r;
    } catch (e) {
      tell(e);
      try {
        P.set(id, await api('GET', 'pages/' + id));
      } catch {}
      throw e;
    } finally {
      const f = flight.get(id) - 1;
      f ? flight.set(id, f) : flight.delete(id);
      changed();
    }
  }
  const set = (id, d) => quiet(patch(id, d));
  // 새 페이지는 나만 본다. 상위 페이지가 있으면 그 권한을 따르고, access를 정해 주면(null은 팀 모두) 그대로 쓴다
  const onlyMe = () => ({ team: 'none', users: { [me.id]: 'full' } });
  async function create(d) {
    if (!d.parent && !('access' in d)) d = { ...d, access: onlyMe() };
    const id = d.id || 'p_' + rid(14),
      par = d.parent ?? null,
      ord = d.ord ?? Math.max(0, ...kids(par).map(p => p.ord)) + 1,
      now = Date.now(),
      full = {
        id,
        parent: par,
        kind: 'page',
        title: '',
        icon: null,
        cover: null,
        props: {},
        def: null,
        settings: {},
        access: null,
        pub: null,
        uid: null,
        inline: false,
        template: false,
        links: [],
        snippet: '',
        trash: null,
        by: me.id,
        at: now,
        uby: me.id,
        uat: now,
        ord,
        ...d,
      };
    P.set(id, full);
    changed();
    try {
      const { blocks, doc, ...x } = d;
      const r = await api('POST', 'pages', { ...x, id, ord, ...(doc ? { doc } : {}) });
      P.set(id, r);
      changed();
      if (blocks) {
        const o = await openDoc(id);
        (await Ed()).append(o.doc, blocks);
        await o.flush();
        o.close();
      }
      return id;
    } catch (e) {
      P.delete(id);
      changed();
      tell(e);
      throw e;
    }
  }
  const setPrefs = d => {
    prefs = { ...prefs, ...d };
    changed();
    quiet(api('PUT', 'prefs', prefs));
  };
  const PALETTE = ['#8be8b0', '#ffb3a0', '#a9c8ff', '#ffd66b', '#d5b8ff', '#9be3e8', '#f7b3d6', '#c9dd7a'],
    who = id => members.find(m => m.id === id),
    nameOf = id => who(id)?.name || '알 수 없음';
  const face = (id, n = 20) => {
      const m = who(id);
      return el(
        'span.face',
        { style: `--s:${n}px;background:${/^#[0-9a-f]{6}$/i.test(m?.color) ? m.color : '#ccc'}`, title: m?.name },
        [...(m?.name || '?')][0],
      );
    },
    person = id => el('span.who', {}, face(id), el('b', {}, nameOf(id)));
  const icon = (p, d = 'page') =>
    p?.icon
      ? p.icon.startsWith('/_blob/')
        ? el('img.pi', { src: p.icon, alt: '' })
        : el('span.pi', {}, p.icon)
      : ic(p?.kind === 'database' ? 'db' : p?.kind === 'space' ? 'team' : d);
  const ctx = {
    page: id => P.get(id),
    person: nameOf,
    get me() {
      return me?.id;
    },
  };
  function rel(ts) {
    const d = new Date(Number(ts) || 0),
      s = (Date.now() - d) / 1000;
    if (!ts) return '';
    if (s < 60) return '방금';
    if (s < 3600) return `${Math.floor(s / 60)}분 전`;
    const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (V.ymd(d) === V.ymd(new Date())) return `오늘 ${hm}`;
    if (V.ymd(d) === V.ymd(new Date(Date.now() - 864e5))) return `어제 ${hm}`;
    return V.fday(V.ymd(d));
  }
  async function upload(f, pageId) {
    return api('POST', `files?name=${encodeURIComponent(f.name || '파일')}${pageId ? '&page=' + pageId : ''}`, f, true);
  }
  const pickFile = (accept, multiple) =>
    new Promise(r => {
      const i = el('input', {
        type: 'file',
        accept,
        multiple,
        hidden: true,
        onchange: () => {
          r([...i.files]);
          i.remove();
        },
      });
      document.body.append(i);
      i.click();
    });
  const download = (name, data) => {
    const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])),
      a = el('a', { href: u, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30000);
  };
  const HOVER = matchMedia('(hover:hover)').matches,
    PHONE = () => innerWidth <= 860;

  /* ---------- 본문: Yjs 문서를 열고 서버와 맞춘다 ---------- */
  let edp;
  const Ed = () => (edp ||= import('/vendor/editor.js')),
    docs = new Map(),
    b64 = u => {
      let s = '';
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      return btoa(s);
    },
    un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let presT = 0,
    presence = { p: null, away: document.hidden };
  const live = () => {
      presT ||= setTimeout(() => {
        presT = 0;
        quiet(api('POST', 'live', { cid: CID, presence, docs: [...docs.keys()] }));
      }, 60);
    },
    setPresence = p => {
      if (presence.p !== p) {
        presence = { ...presence, p };
        live();
      }
    };
  async function openDoc(id) {
    const E = await Ed();
    let d = docs.get(id);
    if (!d) {
      d = {
        n: 0,
        doc: new E.Y.Doc(),
        pend: [],
        busy: null,
        timer: 0,
        meta: 0,
        state: 'ok',
        readOnly: !canEdit(id) || !!P.get(id)?.settings.locked,
      };
      docs.set(id, d);
      d.aware = new E.Awareness(d.doc);
      d.sync = async () => {
        const r = await api('POST', `doc/${id}/sync`, { sv: b64(E.Y.encodeStateVector(d.doc)) });
        E.Y.applyUpdate(d.doc, un(r.u), 'remote');
        const mine = E.Y.encodeStateAsUpdate(d.doc, un(r.sv));
        if (mine.length > 2 && !d.readOnly) {
          d.pend.push(mine);
          push();
        }
      };
      const say = s => {
        if (d.state !== s) {
          d.state = s;
          d.onState?.(s);
        }
      };
      const push = async () => {
        if (d.busy || !d.pend.length) return d.busy;
        const u = d.pend.length > 1 ? E.Y.mergeUpdates(d.pend) : d.pend[0];
        d.pend = [];
        say('saving');
        d.busy = api('POST', 'doc/' + id, { u: b64(u), cid: CID }).then(
          () => {
            d.busy = null;
            d.fail = 0;
            if (d.pend.length) return push();
            say('ok');
          },
          e => {
            d.busy = null;
            d.pend.unshift(u);
            d.fail = (d.fail || 0) + 1;
            say(e.code === 'locked' || e.code === 'forbidden' ? 'denied' : 'error');
            if (e.code !== 'locked' && e.code !== 'forbidden') setTimeout(push, Math.min(15000, 1000 * d.fail));
          },
        );
        return d.busy;
      };
      d.doc.on('update', (u, o) => {
        if (o === 'remote' || d.readOnly) return;
        d.pend.push(u);
        say('saving');
        clearTimeout(d.timer);
        d.timer = setTimeout(push, 120);
        clearTimeout(d.meta);
        d.meta = setTimeout(derive, 1200);
      });
      const derive = async () => {
        clearTimeout(d.meta);
        d.meta = 0;
        if (d.readOnly) return;
        const blocks = E.allBlocks(d.doc),
          all = [...blocks.main, ...Object.values(blocks.frags).flat()],
          links = new Set();
        (function w(a) {
          for (const b of a || []) {
            for (const c of Array.isArray(b.content) ? b.content : []) if (c.type === 'pageref') links.add(c.props.page);
            if (b.type === 'subpage') links.add(b.props.page);
            w(b.children);
          }
        })(all);
        const body = Render.text(all);
        await push();
        await quiet(
          api('POST', `doc/${id}/blocks`, {
            blocks,
            body,
            links: [...links].filter(x => /^[\w-]{4,64}$/.test(x)),
            snippet: body.replace(/\s+/g, ' ').slice(0, 160),
          }),
        );
      };
      d.flush = async () => {
        clearTimeout(d.timer);
        await push();
        while (d.busy) await d.busy;
        if (d.meta) await derive();
      };
      let awT = 0;
      const aw = new Set();
      d.aware.on('update', ({ added, updated, removed }, o) => {
        if (o === 'remote') return;
        for (const c of [...added, ...updated, ...removed]) aw.add(c);
        awT ||= setTimeout(() => {
          awT = 0;
          const l = [...aw];
          aw.clear();
          if (peers.some(p => p.peer !== CID && p.p === id))
            quiet(api('POST', 'aware', { cid: CID, id, u: b64(E.encodeAwarenessUpdate(d.aware, l)) }));
        }, 90);
      });
      d.ready = d.sync().then(live);
    }
    d.n++;
    try {
      await d.ready;
    } catch (e) {
      docs.delete(id);
      throw e;
    }
    let closed = false;
    return {
      doc: d.doc,
      aware: d.aware,
      readOnly: d.readOnly,
      flush: d.flush,
      get state() {
        return d.state;
      },
      set onState(f) {
        d.onState = f;
      },
      close: async () => {
        if (closed) return;
        closed = true;
        if (--d.n) return;
        await quiet(d.flush());
        if (d.n) return;
        d.aware.destroy();
        docs.delete(id);
        live();
      },
    };
  }

  /* ---------- 실시간 연결 ---------- */
  function connect() {
    let first = true;
    const ev = new EventSource('/api/events?cid=' + CID),
      on = (k, f) => ev.addEventListener(k, e => f(JSON.parse(e.data)));
    on('hello', async () => {
      net(true);
      if (!first) {
        await quiet(boot());
        for (const d of docs.values()) quiet(d.sync());
      }
      first = false;
      live();
    });
    ev.onerror = () => {
      net(false);
      peers = [];
      if (ev.readyState === 2) setTimeout(connect, 4000);
    };
    on('page', p => {
      if (!flight.has(p.id)) {
        P.set(p.id, p);
        changed();
      }
    });
    on('gone', ids => {
      for (const i of ids) P.delete(i);
      changed();
    });
    let rt = 0;
    on('reload', () => {
      clearTimeout(rt);
      rt = setTimeout(() => quiet(boot()), 150);
    });
    on('members', m => {
      members = m;
      changed();
    });
    on('workspace', w => {
      if (w.color !== workspace.color) $('theme').href = '/theme.css?' + encodeURIComponent(w.color || '');
      workspace = w;
      changed();
    });
    on('notif', n => {
      inbox = [n, ...inbox.filter(x => x.id !== n.id)];
      changed();
      dispatchEvent(new CustomEvent('tn-notif', { detail: n }));
    });
    on('comment', d => dispatchEvent(new CustomEvent('tn-comment', { detail: d.page })));
    on('peers', p => {
      const had = peers.map(x => x.peer + x.p).join();
      peers = p;
      if (had !== p.map(x => x.peer + x.p).join()) {
        changed();
        for (const d of docs.values()) d.aware.setLocalState(d.aware.getLocalState());
      }
    });
    on('y', async d => {
      const x = docs.get(d.id);
      if (x) (await Ed()).Y.applyUpdate(x.doc, un(d.u), 'remote');
    });
    on('aware', async d => {
      const x = docs.get(d.id);
      if (x) (await Ed()).applyAwarenessUpdate(x.aware, un(d.u), 'remote');
    });
  }
  let netT = 0;
  const net = ok => {
    clearTimeout(netT);
    if (ok) $('offline').hidden = true;
    else netT = setTimeout(() => ($('offline').hidden = false), 1500);
  };
  // 창을 닫으면 바로 자리를 비운다. 뒤로 가기로 살아 돌아오면 EventSource가 다시 연결한다
  addEventListener('pagehide', () =>
    navigator.sendBeacon('/api/live', new Blob([JSON.stringify({ cid: CID, leave: true })], { type: 'application/json' })),
  );
  addEventListener('visibilitychange', () => {
    presence = { ...presence, away: document.hidden };
    if (ready) live();
    if (document.hidden) for (const d of docs.values()) quiet(d.flush());
  });
  /* ---------- 푸시 알림 ---------- */
  const push = {
    active: false,
    async sub() {
      const r = await navigator.serviceWorker.getRegistration('/');
      return r?.pushManager?.getSubscription();
    },
    async state() {
      if (!isSecureContext) return 'insecure';
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'no';
      if (Notification.permission === 'denied') return 'denied';
      push.active = !!(await push.sub());
      return push.active ? 'on' : 'off';
    },
    async on(test) {
      if ((await Notification.requestPermission()) !== 'granted') throw { message: '브라우저에서 알림을 허용해 주세요' };
      await navigator.serviceWorker.register('/sw.js');
      const r = await navigator.serviceWorker.ready,
        { key } = await api('GET', 'push'),
        k = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)),
        s =
          (await r.pushManager.getSubscription()) ||
          (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }));
      await api('POST', 'push', { ...s.toJSON(), test: !!test });
      push.active = true;
    },
    async off() {
      const s = await push.sub();
      if (!s) return;
      await quiet(api('DELETE', 'push', { endpoint: s.endpoint }));
      await s.unsubscribe();
      push.active = false;
    },
  };
  addEventListener('beforeunload', e => {
    if ([...docs.values()].some(d => d.pend.length || d.busy)) e.preventDefault();
  });
  return {
    $,
    el,
    ic,
    rid,
    store,
    toast,
    openMenu,
    closeMenu,
    dialog,
    closeDlg,
    ask,
    askText,
    copyText,
    api,
    tell,
    quiet,
    P,
    page,
    title,
    parentOf,
    path,
    gone,
    kids,
    rows,
    under,
    level,
    canEdit,
    patch,
    set,
    onlyMe,
    create,
    setPrefs,
    onChange,
    changed,
    boot,
    connect,
    who,
    nameOf,
    face,
    person,
    icon,
    ctx,
    rel,
    upload,
    pickFile,
    download,
    HOVER,
    PHONE,
    PALETTE,
    Ed,
    openDoc,
    setPresence,
    push,
    CID,
    get me() {
      return me;
    },
    get members() {
      return members;
    },
    get prefs() {
      return prefs;
    },
    get workspace() {
      return workspace;
    },
    get inbox() {
      return inbox;
    },
    set inbox(v) {
      inbox = v;
      changed();
    },
    get watch() {
      return watch;
    },
    get peers() {
      return peers;
    },
    get ready() {
      return ready;
    },
    get dlg() {
      return dlg;
    },
  };
})();
