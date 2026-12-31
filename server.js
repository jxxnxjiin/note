'use strict';
/* 팀 노트 서버: 로그인, API(/api), 실시간(/api/events), 파일(/_blob), 공개 게시(/p, /site), 공개 양식(/f). */
const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  zlib = require('node:zlib'),
  crypto = require('node:crypto');
const { createStore, Bad, bad, none, ID, parse } = require('./store'),
  { createEngine } = require('./engine'),
  auth = require('./auth'),
  Render = require('./public/js/render.js'),
  V = require('./public/js/values.js'),
  pages = require('./views'),
  theme = require('./theme'),
  { createPush } = require('./push'),
  { preview } = require('./net-safe'),
  { fromMarkdown } = require('./ydoc'),
  PublicDB = require('./public-db'),
  { daily } = require('./scripts/backup');
const FORM = ['title', 'text', 'number', 'select', 'multi', 'status', 'date', 'checkbox', 'url', 'email', 'phone', 'place'];
const katex = require('katex');
const KIND = {
  mention: '나를 불렀어요.',
  comment: '댓글을 남겼어요.',
  assign: '나를 담당자로 정했어요.',
  auto: '',
  remind: '미리 알림',
  form: '양식에 새 응답이 왔어요.',
  access: '이 페이지를 보고 싶어 해요.',
  update: '',
};
const PUB = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};
const CSP =
  "default-src 'none'; script-src 'self'; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; font-src 'self' https://cdn.jsdelivr.net; img-src 'self' data: blob: https:; media-src 'self' https: blob:; frame-src https: 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

async function createApp({
  databaseUrl,
  uploadDir = './data/uploads',
  baseUrl = '',
  trustProxy = false,
  log = console.log,
} = {}) {
  const db = await require('./db').open(databaseUrl),
    S = await createStore(db);
  fs.mkdirSync(uploadDir, { recursive: true });
  await db.run("INSERT INTO workspace (id, name) VALUES ('main', '팀 노트') ON CONFLICT (id) DO NOTHING");
  await auth.cleanup(db);
  let setupKey = Number((await db.get('SELECT COUNT(*) AS n FROM users')).n) ? null : auth.token(12);
  const push = await createPush(
    db,
    async () =>
      (baseUrl.startsWith('https:') && baseUrl) ||
      'mailto:' + ((await db.get("SELECT email FROM users WHERE role = 'admin' AND active = 1"))?.email || 'admin@example.com'),
  );
  const ws = async () => {
      const r = await db.get("SELECT name, settings FROM workspace WHERE id = 'main'");
      return { name: r.name, ...parse(r.settings, {}) };
    },
    wsName = async () => (await ws()).name;

  /* ---------- 실시간: 열려 있는 화면마다 연결 하나 ---------- */
  const conns = new Map(); // cid -> { res, user, presence, docs }
  const send = (c, ev, data) => c.res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
  const cast = (ev, data, ok) => {
    for (const c of conns.values()) if (!ok || ok(c)) send(c, ev, data);
  };
  const sees = id => c => S.level(c.user, id) > 0,
    toUser = id => c => c.user.id === id;
  let peerT = 0;
  const peers = () => {
    peerT ||= setTimeout(() => {
      peerT = 0;
      for (const c of conns.values())
        send(
          c,
          'peers',
          [...conns]
            .filter(([, x]) => !x.presence.p || S.level(c.user, x.presence.p))
            .map(([peer, x]) => ({ peer, by: x.user.id, ...x.presence })),
        );
    }, 80);
  };
  const sendNotif = async (to, kind, page, actor, body) => {
    const n = (kind === 'update' && (await S.fold(to, page, actor, body))) || (await S.notify(to, kind, page, actor, body));
    if (!n) return;
    cast('notif', n, toUser(to));
    if (n.fold) return;
    // 앱을 보고 있지 않을 때만 휴대폰·컴퓨터로 푸시한다
    if (![...conns.values()].some(c => c.user.id === to && !c.presence.away)) {
      const p = page && (await S.get(page)),
        a = actor && (await db.get('SELECT name FROM users WHERE id = ?', [actor]));
      push
        .send(to, {
          id: n.id,
          page,
          title: p?.title || (await wsName()),
          body: `${a && kind !== 'auto' ? a.name + '님: ' : ''}${KIND[kind] || ''}${n.body ? ' ' + n.body : ''}`.slice(0, 300),
        })
        .catch(e => console.error('푸시 오류:', e.message));
    }
  };
  // 변경 기록에 남긴다
  const FIXED = ['formula', 'rollup', 'ctime', 'etime', 'cby', 'eby', 'uid', 'button', 'title'];
  async function record(user, before, page, def) {
    if (page.template) return;
    if (!before) return S.log(user, page.id, 'created');
    if (before.title !== page.title) await S.log(user, page.id, 'title', null, before.title, page.title);
    if (!before.trash !== !page.trash) await S.log(user, page.id, page.trash ? 'trash' : 'restore');
    if (before.parent !== page.parent) await S.log(user, page.id, 'moved', null, before.parent, page.parent);
    for (const p of def?.props || [])
      if (!FIXED.includes(p.type) && JSON.stringify(before.props[p.id] ?? null) !== JSON.stringify(page.props[p.id] ?? null))
        await S.log(user, page.id, 'prop', p.id, before.props[p.id], page.props[p.id]);
  }
  // 소식 받기를 켠 사람에게 알린다. 데이터베이스를 켰으면 새 행과 상태 변경만, 페이지를 켰으면 모든 속성 변경을 알린다
  async function tellWatchers(user, before, page, d) {
    if (page.template || page.trash) return;
    const ws = await S.watchers(page.id, page.parent || page.id);
    if (!ws.length || (ws.length === 1 && ws[0] === user.id)) return;
    const own = new Set(await S.watchers(page.id)),
      who = new Map((await db.all('SELECT id, name FROM users')).map(u => [u.id, u.name])),
      ctx = { page: () => null, person: i => who.get(i) || '', me: null },
      ch = before
        ? (d?.def?.props || []).filter(
            p =>
              !FIXED.includes(p.type) && JSON.stringify(before.props[p.id] ?? null) !== JSON.stringify(page.props[p.id] ?? null),
          )
        : [];
    for (const u of ws) {
      if (u === user.id) continue;
      const l = ch
        .filter(p => own.has(u) || p.type === 'status')
        .filter(p => !(p.type === 'person' && (page.props[p.id] || []).includes(u)));
      if (!before && d) await sendNotif(u, 'update', page.id, user.id, `${d.title || '데이터베이스'}에 새로 만듦`);
      for (const p of l)
        await sendNotif(u, 'update', page.id, user.id, `${p.name}: ${V.fmt(page, p, d.def, ctx).slice(0, 60) || '비움'}`);
    }
  }
  // 페이지가 바뀐 뒤: 화면에 알리고, 담당자 알림과 자동화를 돌린다
  async function onPage(user, { before, page, moved }, auto = true) {
    if (moved) cast('reload', {});
    else cast('page', page, sees(page.id));
    const d = page.parent && !page.template && S.tree.has(page.parent) ? await S.get(page.parent) : null;
    await record(user, before, page, d?.def).catch(e => console.error('변경 기록 실패:', e.message));
    await tellWatchers(user, before, page, d).catch(e => console.error('소식 알림 실패:', e.message));
    if (d?.def)
      for (const p of d.def.props.filter(p => p.type === 'person'))
        for (const u of page.props[p.id] || [])
          if (u !== user.id && !(before?.props[p.id] || []).includes(u)) await sendNotif(u, 'assign', page.id, user.id, p.name);
    if (auto && (!before || before.props !== undefined)) await engine.changed(user, { before, page });
  }
  const engine = createEngine(S, { cast, sendNotif, onPage });
  const ping = setInterval(() => {
      for (const c of conns.values()) c.res.write(': ping\n\n');
    }, 25_000),
    minute = setInterval(() => {
      engine.tick().catch(e => console.error('예약 작업 오류:', e.message));
      S.sweep();
    }, 60_000),
    daily = setInterval(() => {
      auth.cleanup(db).catch(() => {});
      db.run('DELETE FROM activity WHERE at < ?', [Date.now() - 400 * 864e5]).catch(() => {});
    }, 864e5);
  for (const t of [ping, minute, daily]) t.unref();

  /* ---------- 요청 도우미 ---------- */
  const cookie = req => /(?:^|;\s*)tn=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const https = req => baseUrl.startsWith('https:') || (trustProxy && req.headers['x-forwarded-proto'] === 'https');
  const ipOf = req =>
    (trustProxy &&
      String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim()) ||
    req.socket.remoteAddress;
  const origin = req => baseUrl.replace(/\/$/, '') || `${https(req) ? 'https' : 'http'}://${req.headers.host}`;
  const read = (req, max) =>
    new Promise((ok, no) => {
      const b = [];
      let n = 0;
      req.on('data', d => {
        n += d.length;
        if (n > max) {
          no(new Bad('too_large', '너무 큽니다', 413));
          req.resume();
        } else b.push(d);
      });
      req.on('end', () => ok(Buffer.concat(b)));
      req.on('error', no);
    });
  const body = async (req, max = 3_000_000) => {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Bad('invalid_argument', 'JSON만 받습니다', 415);
    try {
      return JSON.parse((await read(req, max)).toString('utf8'));
    } catch (e) {
      throw e instanceof Bad ? e : new Bad('invalid_argument', 'JSON 형식이 아닙니다');
    }
  };
  const form = async req => Object.fromEntries(new URLSearchParams((await read(req, 20_000)).toString('utf8')));
  const json = (res, d, s = 200) => {
    let b = Buffer.from(JSON.stringify(d ?? null));
    const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
    if (b.length > 2000 && /\bgzip\b/.test(res.req?.headers['accept-encoding'] || '')) {
      b = zlib.gzipSync(b, { level: 4 });
      h['content-encoding'] = 'gzip';
    }
    res.writeHead(s, { ...h, 'content-length': b.length });
    res.end(b);
  };
  const html = (res, s, h) => {
    res.writeHead(s, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(h);
  };
  const go = (res, to, set) => {
    res.writeHead(303, { location: to, 'cache-control': 'no-store', ...(set ? { 'set-cookie': set } : {}) });
    res.end();
  };
  const setCookie = (req, t) =>
    `tn=${t || ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${t ? 30 * 86400 : 0}${https(req) ? '; Secure' : ''}`;
  const sameSite = req => {
    const o = req.headers.origin;
    if (!o) return req.headers['sec-fetch-site'] !== 'cross-site';
    try {
      return new URL(o).host === req.headers.host || (!!baseUrl && new URL(o).host === new URL(baseUrl).host);
    } catch {
      return false;
    }
  };
  const tickets = new Map(), // 비밀번호까지 맞은 사람의 2단계 인증 대기표
    pending = new Map(); // 2단계 인증을 켜는 중인 사람의 새 열쇠
  const tries = new Map(); // 로그인 시도 제한: 주소마다 15분에 10번
  const limited = (ip, max = 10) => {
    const now = Date.now(),
      t = tries.get(ip);
    if (tries.size > 5000) tries.clear();
    if (!t || t.until < now) {
      tries.set(ip, { n: 1, until: now + 9e5 });
      return false;
    }
    return ++t.n > max;
  };
  const admin = u => {
    if (u.role !== 'admin') throw new Bad('forbidden', '관리자만 할 수 있습니다', 403);
  };

  /* ---------- /api ---------- */
  const pageOut = async (p, f) => {
    const { blocks, body } = await S.blocksOf(p.id),
      t = i => titles.get(i),
      titles = new Map(),
      who = new Map((await db.all('SELECT id, name FROM users')).map(u => [u.id, u.name]));
    for (const l of p.links) {
      const x = await S.get(l);
      if (x) titles.set(l, x.title);
    }
    return f === 'md'
      ? { ...p, markdown: Render.md(blocks.main, { frags: blocks.frags, title: t, person: i => who.get(i) }) }
      : f === 'html'
        ? { ...p, html: Render.html(blocks.main, { frags: blocks.frags, page: i => ({ title: t(i) }), person: i => who.get(i) }) }
        : { ...p, text: body, blocks };
  };
  async function api(req, res, url, user) {
    const [, , area, id, act] = url.pathname.split('/').map(decodeURIComponent),
      m = req.method,
      q = url.searchParams,
      on = (a, b) => area === a && m === b,
      A = async max => body(req, max),
      idx = async d => json(res, d);
    if (id && !ID.test(id)) throw bad('주소가 올바르지 않습니다', 404);
    if (on('events', 'GET')) {
      const cid = q.get('cid') || '';
      if (!/^[\w-]{8,40}$/.test(cid)) throw bad('연결 번호가 없습니다');
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
      conns.get(cid)?.res.end();
      const c = { res, user, presence: {}, docs: new Set() };
      conns.set(cid, c);
      send(c, 'hello', {});
      peers();
      req.on('close', () => {
        if (conns.get(cid) === c) {
          conns.delete(cid);
          peers();
        }
      });
      return;
    }
    // 자동화는 만든 사람의 권한으로 돈다. 새로 만들거나 고친 자동화의 주인은 보낸 값과 상관없이 지금 이 사람이다
    const signed = (d, was) => {
      const old = new Map((was?.def?.automations || []).map(a => [a.id, a])),
        same = (a, b) => JSON.stringify({ ...a, by: 0 }) === JSON.stringify({ ...b, by: 0 });
      for (const a of d.def?.automations || []) a.by = old.has(a.id) && same(a, old.get(a.id)) ? old.get(a.id).by : user.id;
      return d;
    };
    const conn = d => {
      const c = conns.get(d.cid);
      return c && c.user.id === user.id ? c : null;
    };
    if (on('live', 'POST')) {
      const d = await A(20_000),
        c = conn(d);
      if (c) {
        if (d.presence && typeof d.presence === 'object') {
          c.presence = {
            p: ID.test(d.presence.p || '') && S.level(user, d.presence.p) ? d.presence.p : null,
            away: !!d.presence.away,
          };
          peers();
        }
        if (Array.isArray(d.docs)) c.docs = new Set(d.docs.filter(x => S.level(user, x)).slice(0, 100));
      }
      return idx({ ok: !!c });
    }
    if (on('aware', 'POST')) {
      const d = await A(60_000);
      S.need(user, d.id, 1);
      cast('aware', { id: d.id, u: String(d.u), cid: d.cid }, c => c.docs.has(d.id) && c !== conn(d));
      return idx({});
    }
    if (area === 'doc' && id) {
      if (m === 'POST' && act === 'sync') return idx(await S.syncDoc(user, id, (await A(2_000_000)).sv));
      const d = await A(20_000_000);
      if (m === 'POST' && act === 'blocks') {
        const r = await S.setBlocks(user, id, d);
        cast('page', r.page, sees(id));
        return idx({});
      }
      if (m === 'POST' && !act) {
        const p = S.tree.get(id) && (await db.get('SELECT settings FROM pages WHERE id = ?', [id]));
        if (p && parse(p.settings, {}).locked) throw new Bad('locked', '잠긴 페이지입니다', 423);
        await S.applyDoc(user, id, d.u);
        S.logBody(user, id);
        cast('y', { id, u: d.u, cid: d.cid }, c => c.docs.has(id) && c !== conn(d));
        return idx({});
      }
    }
    if (on('boot', 'GET'))
      return idx({
        me: { id: user.id, name: user.name, email: user.email, color: user.color, role: user.role },
        prefs: parse(user.prefs, {}),
        workspace: await ws(),
        members: await members(),
        pages: await S.all(user),
        inbox: await S.inbox(user),
        watch: await S.watched(user),
      });
    if (area === 'pages') {
      if (!id && m === 'GET') {
        const par = q.get('parent'),
          l = await S.all(user);
        return idx(l.filter(p => !p.trash && (!par || p.parent === par)));
      }
      if (!id && m === 'POST') {
        const d = signed(await A(), null);
        let p = await S.create(user, { ...d, id: d.id || auth.newId('p') });
        if (typeof d.markdown === 'string') p = (await S.addBody(user, p.id, fromMarkdown(d.markdown.slice(0, 500_000)))).page;
        await onPage(user, { before: null, page: p });
        return idx(p);
      }
      if (!id) throw none();
      if (m === 'GET' && !act) {
        S.need(user, id, 1);
        const p = await S.get(id);
        if (!p) throw none();
        return idx(await pageOut(p, q.get('format')));
      }
      if (m === 'PATCH' && !act) {
        const d = await A();
        if (d.def?.automations) signed(d, await S.get(id));
        const r = await S.patch(user, id, d);
        await onPage(user, r);
        if ('access' in d) S.audit(user, '공유 설정 변경', r.page.title);
        if (d.trash) S.audit(user, '휴지통으로 옮김', r.page.title);
        return idx(r.page);
      }
      if (m === 'DELETE' && !act) {
        const p = await S.get(id),
          ids = await S.purge(user, id);
        S.audit(user, '완전히 지움', p?.title);
        cast('gone', ids);
        return idx({});
      }
      if (m === 'POST' && act === 'publish') {
        const p = await S.publish(user, id, (await A()).pub);
        S.audit(user, p.pub ? '웹에 게시' : '게시 취소', p.title);
        cast('page', p, sees(id));
        return idx(p);
      }
      if (act === 'comments') {
        if (m === 'GET') return idx(await S.comments(user, id));
        const c = await S.addComment(user, id, await A()),
          p = await S.get(id),
          to = new Set([
            p.by,
            ...(await S.comments(user, id)).filter(x => x.thread === c.thread).map(x => x.by),
            ...(await S.watchers(id, p.parent || id)),
          ]);
        cast('comment', { page: id }, sees(id));
        for (const u of c.mentions) {
          to.delete(u);
          if (u !== user.id) await sendNotif(u, 'mention', id, user.id, c.body);
        }
        for (const u of to) if (u && u !== user.id) await sendNotif(u, 'comment', id, user.id, c.body);
        return idx(c);
      }
      if (act === 'body' && m === 'POST') {
        // API로 본문 쓰기: { markdown, mode: 'append'(기본) | 'replace' }
        const d = await A();
        if (typeof d.markdown !== 'string') throw bad('markdown이 필요합니다');
        const r = await S.addBody(user, id, fromMarkdown(d.markdown.slice(0, 500_000)), d.mode === 'replace');
        cast('y', { id, u: r.u }, c => c.docs.has(id));
        cast('page', r.page, sees(id));
        S.logBody(user, id);
        return idx(r.page);
      }
      if (act === 'watch' && m === 'POST') {
        await S.watch(user, id, !!(await A()).on);
        return idx({});
      }
      if (act === 'links' && m === 'GET') return idx(await S.mentions(user, id));
      if (act === 'activity' && m === 'GET') return idx(await S.history(user, id));
      if (act === 'ask' && m === 'POST') {
        // 볼 수 없는 페이지에 접근 요청. 없는 페이지여도 같은 답을 줘서 주소를 캐낼 수 없게 한다
        const n = S.tree.get(id),
          k = `ask:${user.id}:${id}`;
        if (n && !S.level(user, id) && !limited(k, 1)) {
          const to = n.by || (await db.get("SELECT id FROM users WHERE role = 'admin' AND active = 1"))?.id;
          if (to) await sendNotif(to, 'access', id, user.id, '');
        }
        return idx({});
      }
      if (act === 'versions' && m === 'GET') {
        S.need(user, id, 1);
        return idx(
          await db.all(
            'SELECT id, title, author_id AS by_id, created_at FROM page_versions WHERE page_id = ? ORDER BY created_at DESC',
            [id],
          ),
        );
      }
      if (act === 'stats' && m === 'GET') {
        S.need(user, id, 1);
        return idx(await db.all('SELECT day, viewer, n FROM page_views WHERE page_id = ? ORDER BY day', [id]));
      }
      if (act === 'seen' && m === 'POST') {
        S.need(user, id, 1);
        await S.seen(id, user.id);
        return idx({});
      }
      if (act === 'mention' && m === 'POST') {
        S.need(user, id, 3);
        const d = await A();
        if (d.user !== user.id) await sendNotif(String(d.user), 'mention', id, user.id, d.text || '');
        return idx({});
      }
      if (act === 'remind' && m === 'POST') {
        S.need(user, id, 1);
        const d = await A(),
          at = Number(d.at);
        if (!(at > Date.now() - 6e4)) throw bad('지난 시각에는 알릴 수 없습니다');
        await db.run('INSERT INTO reminders (id, page_id, user_id, at, note) VALUES (?, ?, ?, ?, ?)', [
          auth.newId('r'),
          id,
          user.id,
          at,
          String(d.note || '').slice(0, 300),
        ]);
        return idx({});
      }
      if (act === 'run' && m === 'POST') {
        S.need(user, id, 2);
        const d = await A(),
          p = await S.get(id);
        await engine.run(user, d.actions, p);
        return idx({});
      }
    }
    if (area === 'versions' && id && m === 'GET') {
      const v = await db.get('SELECT * FROM page_versions WHERE id = ?', [id]);
      if (!v) throw none();
      S.need(user, v.page_id, 1);
      return idx({ state: v.state, title: v.title, at: v.created_at });
    }
    if (area === 'comments' && id) {
      const before =
        m === 'DELETE' ? await S.delComment(user, id) : m === 'PATCH' ? await S.editComment(user, id, await A()) : null;
      if (!before) throw none();
      cast('comment', { page: before.page }, sees(before.page));
      return idx(before);
    }
    if (on('search', 'GET'))
      return idx(
        q.get('q')?.trim()
          ? await S.search(user, q.get('q').trim(), {
              by: q.get('by'),
              since: Number(q.get('since')) || 0,
              title: q.get('title') === '1',
            })
          : [],
      );
    if (on('activity', 'GET'))
      return idx(
        await S.feed(user, Number(q.get('since')) || Date.now() - 14 * 864e5, Math.min(3000, Number(q.get('limit')) || 60)),
      );
    if (on('preview', 'GET')) {
      if (user.role === 'guest') throw new Bad('forbidden', '권한이 없습니다', 403);
      if (limited('pv:' + user.id, 120)) throw new Bad('busy', '잠시 뒤에 다시 해 주세요', 429);
      try {
        return idx(await preview(String(q.get('url') || '')));
      } catch {
        return idx({ title: '', desc: '', image: '' }); // 못 읽으면 주소만 보인다
      }
    }
    if (area === 'push') {
      if (m === 'GET') return idx({ key: push.publicKey });
      const d = await A(5000),
        e = String(d.endpoint || '');
      if (!/^https:\/\/[^\s]{10,1000}$/.test(e)) throw bad('알림 주소가 올바르지 않습니다');
      await db.run('DELETE FROM push_subs WHERE endpoint = ?', [e]);
      if (m === 'POST') {
        const k = d.keys || {};
        if (Buffer.from(String(k.p256dh), 'base64url').length !== 65 || Buffer.from(String(k.auth), 'base64url').length !== 16)
          throw bad('알림 열쇠가 올바르지 않습니다');
        await db.run('INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)', [
          e,
          user.id,
          k.p256dh,
          k.auth,
          Date.now(),
        ]);
        if (d.test) await push.send(user.id, { id: 'test', title: await wsName(), body: '알림이 이렇게 와요.' });
      }
      return idx({});
    }
    if (on('inbox', 'GET')) return idx(await S.inbox(user));
    if (on('inbox', 'POST')) {
      const d = await A();
      if (d.all)
        await db.run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [Date.now(), user.id]);
      else
        for (const i of (d.ids || []).slice(0, 200))
          await db.run('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?', [
            d.unread ? null : Date.now(),
            String(i),
            user.id,
          ]);
      return idx({});
    }
    if (on('prefs', 'PUT')) {
      const s = JSON.stringify(await A());
      if (s.length > 100_000) throw bad('설정이 너무 큽니다');
      user.prefs = s;
      await db.run('UPDATE users SET prefs = ? WHERE id = ?', [s, user.id]);
      return idx({});
    }
    if (on('me', 'PATCH')) {
      const d = await A(),
        n = String(d.name || '')
          .trim()
          .slice(0, 40),
        c = /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : user.color;
      if (!n) throw bad('이름을 적어 주세요');
      await db.run('UPDATE users SET name = ?, color = ? WHERE id = ?', [n, c, user.id]);
      cast('members', await members());
      return idx({});
    }
    if (on('workspace', 'PATCH')) {
      admin(user);
      const d = await A(),
        w = await ws(),
        n =
          String(d.name ?? w.name)
            .trim()
            .slice(0, 40) || w.name,
        st = {
          icon: d.icon ?? w.icon,
          emoji: d.emoji ?? w.emoji,
          color: d.color === undefined ? w.color : theme.HEX.test(d.color) ? d.color.toLowerCase() : theme.DEFAULT,
        };
      await db.run("UPDATE workspace SET name = ?, settings = ? WHERE id = 'main'", [n, JSON.stringify(st)]);
      cast('workspace', { name: n, ...st });
      return idx({});
    }
    if (area === 'members' && m === 'PATCH' && id) {
      admin(user);
      const d = await A();
      if (id === user.id) throw bad('내 권한은 다른 관리자가 바꿀 수 있습니다');
      if (d.role !== undefined) {
        if (!['admin', 'member', 'guest'].includes(d.role)) throw bad('없는 권한입니다');
        await db.run('UPDATE users SET role = ? WHERE id = ?', [d.role, id]);
      }
      if (d.totp === false) {
        await db.run('UPDATE users SET totp = NULL WHERE id = ?', [id]);
        S.audit(user, '팀원의 2단계 인증 끔', id);
      }
      if (d.active !== undefined) {
        await db.run('UPDATE users SET active = ? WHERE id = ?', [d.active ? 1 : 0, id]);
        if (!d.active) await auth.endAll(db, id);
      }
      for (const c of [...conns.values()]) if (c.user.id === id) c.res.end();
      S.audit(user, '팀원 권한 변경', id);
      cast('members', await members());
      return idx({});
    }
    if (on('invites', 'POST')) {
      const d = await A();
      if (d.page && !d.user) S.need(user, d.page, 4);
      else admin(user);
      if (d.role === 'admin') admin(user);
      const t = await auth.invite(db, user.id, {
        user: d.user || null,
        role: d.page ? 'guest' : ['admin', 'guest'].includes(d.role) ? d.role : 'member',
        page: d.page ? `${d.page}:${['view', 'comment', 'edit'].includes(d.level) ? d.level : 'view'}` : null,
      });
      S.audit(user, '초대 링크 만듦');
      return idx({ url: `${origin(req)}/invite/${t}` });
    }
    if (on('totp', 'POST')) {
      const d = await A(2000),
        r = await db.get('SELECT totp, password_hash FROM users WHERE id = ?', [user.id]);
      if (limited('totp:' + user.id, 20)) throw new Bad('busy', '잠시 뒤에 다시 해 주세요', 429);
      if (d.step === 'start') {
        if (r.totp) throw bad('이미 켜져 있습니다');
        if (!(await auth.verify(String(d.password || ''), r.password_hash))) throw bad('비밀번호가 맞지 않아요');
        const secret = auth.newSecret(),
          n = encodeURIComponent(await wsName());
        pending.set(user.id, secret);
        return idx({ secret, uri: `otpauth://totp/${n}:${encodeURIComponent(user.email)}?secret=${secret}&issuer=${n}` });
      }
      if (d.step === 'on') {
        const secret = pending.get(user.id),
          k = secret && auth.totpStep(secret, String(d.code || '').replace(/\s/g, ''));
        if (!k) throw bad('코드가 맞지 않아요. 새로 바뀐 숫자로 다시 적어 주세요');
        pending.delete(user.id);
        const codes = await auth.totpOn(db, user.id, secret, k);
        S.audit(user, '2단계 인증 켬');
        cast('members', await members());
        return idx({ codes });
      }
      if (d.step === 'off') {
        if (!(await auth.totpUse(db, user.id, d.code))) throw bad('코드가 맞지 않아요');
        await db.run('UPDATE users SET totp = NULL WHERE id = ?', [user.id]);
        S.audit(user, '2단계 인증 끔');
        cast('members', await members());
        return idx({});
      }
      throw bad('없는 단계입니다');
    }
    if (on('password', 'POST')) {
      const d = await A();
      if (limited('pw:' + user.id, 10)) throw new Bad('busy', '잠시 뒤에 다시 해 주세요', 429);
      if (
        !(await auth.verify(
          String(d.current || ''),
          (await db.get('SELECT password_hash FROM users WHERE id = ?', [user.id])).password_hash,
        ))
      )
        throw bad('지금 비밀번호가 맞지 않아요');
      try {
        await auth.setPassword(db, user.id, d.password);
      } catch (e) {
        throw bad(e.message);
      }
      await auth.endAll(db, user.id, cookie(req));
      return idx({});
    }
    if (area === 'tokens') {
      if (m === 'GET')
        return idx(
          (await db.all('SELECT token_hash, name, created_at FROM api_tokens WHERE user_id = ?', [user.id])).map(t => ({
            id: t.token_hash.slice(0, 16),
            name: t.name,
            at: t.created_at,
          })),
        );
      if (m === 'POST') {
        S.audit(user, 'API 토큰 만듦');
        return idx({ token: await auth.apiToken(db, user.id, String((await A()).name || 'API').slice(0, 60)) });
      }
      if (m === 'DELETE' && id) {
        await db.run('DELETE FROM api_tokens WHERE user_id = ? AND token_hash LIKE ?', [
          user.id,
          id.replace(/[^0-9a-f]/g, '') + '%',
        ]);
        return idx({});
      }
    }
    if (on('audit', 'GET')) {
      admin(user);
      return idx(
        await db.all(
          'SELECT a.action, a.target, a.created_at, u.name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC LIMIT 300',
        ),
      );
    }
    if (on('files', 'POST')) {
      const b = await read(req, 100 * 1024 * 1024),
        name = String(q.get('name') || '파일').slice(0, 200),
        pg = q.get('page');
      if (pg) S.need(user, pg, 2);
      if (!b.length) throw bad('빈 파일입니다');
      const fid = crypto.randomBytes(16).toString('hex'),
        mime = sniff(b, name);
      await fs.promises.writeFile(path.join(uploadDir, fid), b);
      await db.run('INSERT INTO files (id, page_id, name, mime, size, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
        fid,
        pg || null,
        name,
        mime,
        b.length,
        user.id,
        Date.now(),
      ]);
      return idx({ id: fid, url: '/_blob/' + fid, name, mime, size: b.length });
    }
    throw none();
  }
  const members = async () =>
    (
      await db.all(
        'SELECT id, name, email, color, role, active, CASE WHEN totp IS NULL THEN 0 ELSE 1 END AS tf FROM users ORDER BY created_at',
      )
    ).map(u => ({
      ...u,
      active: !!u.active,
      tf: !!u.tf,
    }));

  /* ---------- 화면 주소 ---------- */
  async function route(req, res) {
    const url = new URL(req.url, 'http://x'),
      p = url.pathname,
      get = req.method === 'GET' || req.method === 'HEAD';
    if (!get && !req.headers.authorization && !sameSite(req)) throw new Bad('forbidden', '다른 사이트에서 보낸 요청입니다', 403);
    if (p === '/healthz') {
      await db.get('SELECT 1 AS x');
      return json(res, { ok: true, db: db.kind });
    }
    if (get && p === '/theme.css') {
      res.writeHead(200, { 'content-type': MIME['.css'], 'cache-control': 'no-cache' });
      return res.end(theme.css((await ws()).color));
    }
    if (get && /^\/icon-(180|192|512)\.png$/.test(p)) {
      // 아이폰과 안드로이드의 홈 화면 아이콘. 메인 색을 따라간다
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-cache' });
      return res.end(theme.icon(Number(p.slice(6, 9)), (await ws()).color));
    }
    if (get && (p === '/icon.svg' || p === '/app.webmanifest')) {
      res.writeHead(200, { 'content-type': MIME[path.extname(p)], 'cache-control': 'no-cache' });
      return res.end(fs.readFileSync(path.join(PUB, p), 'utf8').replaceAll(theme.DEFAULT, theme.derive((await ws()).color).main));
    }
    // 로그인 없이 보는 곳: 게시된 페이지와 공개 양식
    if (get && p === '/site')
      return html(
        res,
        200,
        pages.site(
          await wsName(),
          (await db.all('SELECT * FROM pages WHERE slug IS NOT NULL AND trashed_at IS NULL ORDER BY updated_at DESC'))
            .map(S.toPage)
            .filter(x => !x.pub?.unlisted && !S.dead(x.id)),
        ),
      );
    if (get && p.startsWith('/p/')) {
      const h = await publicPage(p.split('/')[2], p.split('/')[3], url.searchParams);
      if (!h)
        return html(
          res,
          404,
          pages.message(await wsName(), '게시된 페이지를 찾을 수 없어요', '게시가 취소되었거나 주소가 바뀌었을 수 있어요.'),
        );
      if (!h.index) res.setHeader('x-robots-tag', 'noindex');
      return html(res, 200, h.html);
    }
    if (p.startsWith('/f/')) return publicForm(req, res, p.split('/')[2], p.split('/')[3], get);
    const bearer = /^Bearer (tn_[\w-]+)$/.exec(req.headers.authorization || '')?.[1],
      user = bearer ? await auth.userOfToken(db, bearer) : await auth.userOf(db, cookie(req));
    if (get && p.startsWith('/_blob/')) {
      const id = p.slice(7),
        f = /^[0-9a-f]{32}$/.test(id) && (await db.get('SELECT * FROM files WHERE id = ?', [id]));
      if (!f || !(await canFile(user, f))) throw bad('없는 파일입니다', 404);
      const inline = /^(image\/(png|jpeg|gif|webp)|video\/|audio\/|application\/pdf$)/.test(f.mime),
        size = Number(f.size),
        r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      const h = {
        'content-type': f.mime,
        'cache-control': 'private, max-age=86400',
        'accept-ranges': 'bytes',
        'content-disposition': `${inline && !url.searchParams.has('dl') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'",
      };
      let a = 0,
        z = size - 1;
      if (r && (r[1] || r[2])) {
        a = r[1] ? +r[1] : Math.max(0, size - +r[2]);
        z = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1;
        if (a > z) {
          res.writeHead(416, { 'content-range': `bytes */${size}` });
          return res.end();
        }
        h['content-range'] = `bytes ${a}-${z}/${size}`;
      }
      res.writeHead(h['content-range'] ? 206 : 200, { ...h, 'content-length': z - a + 1 });
      return req.method === 'HEAD'
        ? res.end()
        : fs
            .createReadStream(path.join(uploadDir, id), { start: a, end: z })
            .on('error', () => res.destroy())
            .pipe(res);
    }
    if (p.startsWith('/api/')) {
      if (!user) throw new Bad('signed_out', '로그인이 필요합니다', 401);
      return api(req, res, url, user);
    }

    // 처음 설정, 로그인, 초대
    const start = async id => go(res, '/', setCookie(req, await auth.startSession(db, id)));
    if (p === '/setup') {
      if (!setupKey) return go(res, '/');
      const key = url.searchParams.get('key') || '';
      if (key !== setupKey)
        return html(
          res,
          403,
          pages.message('팀 노트', '설정 주소를 확인해 주세요', '서버를 켠 화면에 나온 주소로 들어와야 합니다.'),
        );
      if (get) return html(res, 200, pages.setup());
      const f = await form(req);
      try {
        const id = await auth.createUser(db, { ...f, role: 'admin' });
        setupKey = null;
        const team = String(f.team || '')
          .trim()
          .slice(0, 40);
        if (team) await db.run("UPDATE workspace SET name = ? WHERE id = 'main'", [team]);
        return start(id);
      } catch (e) {
        return html(res, 400, pages.setup(e.message, f));
      }
    }
    if (p === '/login') {
      if (get)
        return user
          ? go(res, '/')
          : setupKey
            ? html(
                res,
                200,
                pages.message(
                  '팀 노트',
                  '아직 설정 전이에요',
                  '서버를 켠 화면에 나온 설정 주소로 들어와 관리자 계정을 먼저 만들어 주세요.',
                ),
              )
            : html(res, 200, pages.login(await wsName()));
      const f = await form(req);
      if (limited(ipOf(req)))
        return html(res, 429, pages.login(await wsName(), '시도가 너무 많아요. 15분 뒤에 다시 해 주세요.', f.email));
      const id = await auth.login(db, f.email, f.password);
      if (!id) return html(res, 401, pages.login(await wsName(), '이메일이나 비밀번호가 맞지 않아요.', f.email));
      if ((await db.get('SELECT totp FROM users WHERE id = ?', [id])).totp) {
        // 비밀번호는 맞았다. 5분 안에 인증 코드까지 맞아야 로그인된다
        const t = auth.token(24);
        for (const [k, x] of tickets) if (x.until < Date.now()) tickets.delete(k);
        tickets.set(t, { id, n: 0, until: Date.now() + 5 * 60e3 });
        return html(res, 200, pages.code(await wsName(), t));
      }
      tries.delete(ipOf(req));
      return start(id);
    }
    if (p === '/login/code' && !get) {
      const f = await form(req),
        t = tickets.get(String(f.ticket));
      if (!t || t.until < Date.now())
        return html(res, 401, pages.login(await wsName(), '시간이 지났어요. 처음부터 다시 로그인해 주세요.'));
      if (++t.n > 5) {
        tickets.delete(String(f.ticket));
        return html(res, 429, pages.login(await wsName(), '코드가 여러 번 맞지 않았어요. 처음부터 다시 로그인해 주세요.'));
      }
      if (!(await auth.totpUse(db, t.id, f.code)))
        return html(res, 401, pages.code(await wsName(), f.ticket, '코드가 맞지 않아요. 새로 바뀐 숫자로 다시 적어 주세요.'));
      tickets.delete(String(f.ticket));
      tries.delete(ipOf(req));
      return start(t.id);
    }
    if (p === '/logout' && !get) {
      await auth.endSession(db, cookie(req));
      return go(res, '/login', setCookie(req, ''));
    }
    if (p.startsWith('/invite/')) {
      const t = p.slice(8),
        inv = await auth.findInvite(db, t),
        name = await wsName();
      if (!inv)
        return html(
          res,
          404,
          pages.message(name, '쓸 수 없는 링크예요', '이미 썼거나 7일이 지났습니다. 관리자에게 새 링크를 요청해 주세요.'),
        );
      const view = (err, f) =>
        inv.user_id
          ? pages.reset(`${inv.user_name}님의 새 비밀번호`, err)
          : pages.join(`${name}에 오신 걸 환영해요`, '계정을 만들면 바로 시작할 수 있어요.', err, '가입하기', f);
      if (get) return html(res, 200, view());
      const f = await form(req);
      try {
        const id = await db.tx(async tx => {
          await auth.useInvite(tx, t);
          if (inv.user_id) {
            await auth.setPassword(tx, inv.user_id, f.password);
            await auth.endAll(tx, inv.user_id);
            return inv.user_id;
          }
          return auth.createUser(tx, { ...f, role: inv.role });
        });
        if (inv.page_id && !inv.user_id) {
          const [pid, lv] = inv.page_id.split(':'),
            pg = await S.get(pid);
          if (pg) {
            const a = pg.access || { team: 'edit', users: {} };
            a.users = { ...a.users, [id]: lv };
            await db.run('UPDATE pages SET access = ? WHERE id = ?', [JSON.stringify(a), pid]);
            S.tree.get(pid).access = a;
            cast('reload', {});
          }
        }
        cast('members', await members());
        if (inv.user_id && (await db.get('SELECT totp FROM users WHERE id = ?', [id])).totp) return go(res, '/login'); // 비밀번호만 새로 정했다. 2단계 인증은 그대로 거친다
        return start(id);
      } catch (e) {
        return html(res, 400, view(e.message, f));
      }
    }
    if (!get) throw new Bad('invalid_argument', '없는 주소입니다', 404);
    if (p === '/') {
      if (!user) return go(res, '/login');
      return file(req, res, 'index.html');
    }
    return file(req, res, p.slice(1));
  }
  // 화면 파일: 압축해서 보내고, 바뀌지 않았으면 다시 보내지 않는다
  const packed = new Map();
  function file(req, res, name) {
    const f = path.join(PUB, path.normalize(decodeURIComponent(name))),
      ext = path.extname(f),
      st = f.startsWith(PUB + path.sep) && MIME[ext] && fs.statSync(f, { throwIfNoEntry: false });
    if (!st?.isFile()) throw bad('없는 주소입니다', 404);
    const tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`,
      text = !/^\.(woff2?|ttf)$/.test(ext),
      enc =
        text && /\bbr\b/.test(req.headers['accept-encoding'] || '')
          ? 'br'
          : text && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
            ? 'gzip'
            : '',
      h = {
        'content-type': MIME[ext],
        etag: tag,
        'cache-control': /^\/?vendor\/[ac]\//.test(name) ? 'public, max-age=31536000, immutable' : 'no-cache',
        ...(text ? { vary: 'accept-encoding' } : {}),
      };
    if (req.headers['if-none-match'] === tag) {
      res.writeHead(304, h);
      return res.end();
    }
    if (!enc) {
      res.writeHead(200, h);
      return req.method === 'HEAD' ? res.end() : fs.createReadStream(f).pipe(res);
    }
    const k = enc + f + tag;
    if (!packed.has(k)) {
      const b = fs.readFileSync(f);
      packed.set(
        k,
        enc === 'br' ? zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }) : zlib.gzipSync(b),
      );
    }
    res.writeHead(200, { ...h, 'content-encoding': enc, 'content-length': packed.get(k).length });
    res.end(req.method === 'HEAD' ? undefined : packed.get(k));
  }
  function sniff(b, name) {
    // 화면에서 바로 여는 형식은 내용까지 확인하고, 나머지는 내려받기로만 준다
    const h = b.toString('latin1', 0, 16),
      ext = path.extname(name).toLowerCase();
    if (h.startsWith('\x89PNG')) return 'image/png';
    if (h.startsWith('\xff\xd8\xff')) return 'image/jpeg';
    if (/^GIF8[79]a/.test(h)) return 'image/gif';
    if (h.startsWith('RIFF') && h.slice(8, 12) === 'WEBP') return 'image/webp';
    if (h.startsWith('%PDF-')) return 'application/pdf';
    if (h.slice(4, 8) === 'ftyp') return ['.m4a', '.aac'].includes(ext) ? 'audio/mp4' : 'video/mp4';
    if (h.startsWith('\x1aE\xdf\xa3')) return 'video/webm';
    if (h.startsWith('ID3') || /^\xff[\xf2\xf3\xfb]/.test(h)) return 'audio/mpeg';
    if (h.startsWith('RIFF') && h.slice(8, 12) === 'WAVE') return 'audio/wav';
    if (h.startsWith('OggS')) return 'audio/ogg';
    return 'application/octet-stream';
  }
  // 게시된 페이지 아래에 있는지. 하위 페이지는 pub.kids가 꺼져 있지 않으면 함께 보인다.
  // 팀 전체에 열려 있지 않은(나만 보기, 일부만 보기) 페이지는 상위 페이지가 게시되어도 밖에 보이지 않는다
  const hidden = id => {
    const a = S.tree.get(id)?.access;
    return !!a && (!a.team || a.team === 'none');
  };
  const publicRoot = async id => {
    if (S.dead(id)) return null;
    for (let p = id, i = 0; p && i < 300; i++) {
      const n = S.tree.get(p);
      if (!n || n.trash) return null;
      const r = await db.get('SELECT * FROM pages WHERE id = ? AND slug IS NOT NULL', [p]);
      if (!r && hidden(p)) return null;
      if (r) {
        const x = S.toPage(r);
        return p === id || x.pub?.kids !== false ? x : null;
      }
      p = n.parent;
    }
    return null;
  };
  async function canFile(user, f) {
    if (user && (f.page_id ? S.level(user, f.page_id) > 0 : user.role !== 'guest' || f.uploaded_by === user.id)) return true;
    return !!(f.page_id && (await publicRoot(f.page_id)));
  }
  async function publicPage(slug, sub, q = new URLSearchParams()) {
    const r = slug && (await db.get('SELECT * FROM pages WHERE slug = ? AND trashed_at IS NULL', [slug]));
    if (!r || S.dead(r.id)) return null;
    const root = S.toPage(r);
    let pg = root;
    if (sub) {
      if (!ID.test(sub) || !S.inside(sub, root.id) || root.pub.kids === false || (await publicRoot(sub))?.id !== root.id)
        return null;
      pg = await S.get(sub);
      if (!pg) return null;
    }
    const cache = new Map(),
      who = new Map((await db.all('SELECT id, name FROM users')).map(u => [u.id, u.name])),
      kids = new Map();
    const load = async id => {
        if (!cache.has(id)) cache.set(id, await S.get(id));
        return cache.get(id);
      },
      open = id => {
        for (let p = id, i = 0; p && p !== root.id && i < 300; i++, p = S.tree.get(p)?.parent)
          if (hidden(p) || S.tree.get(p)?.trash) return false;
        return S.inside(id, root.id) && root.pub.kids !== false;
      },
      href = id => (id === root.id ? '/p/' + slug : open(id) ? `/p/${slug}/${id}` : null);
    const { blocks } = await S.blocksOf(pg.id),
      ids = new Set(pg.links),
      synced = {},
      dbs = new Set(pg.kind === 'database' ? [pg.id] : []);
    (function walk(a) {
      for (const b of a || []) {
        if (b.type === 'database') dbs.add(b.props.db);
        if (b.type === 'subpage') ids.add(b.props.page);
        if (b.type === 'synced') synced[b.props.src] = null;
        walk(b.children);
      }
    })([...(blocks.main || []), ...Object.values(blocks.frags || {}).flat()]);
    for (const i of ids) if (ID.test(i || '')) await load(i);
    for (const i of Object.keys(synced)) if (href(i)) synced[i] = (await S.blocksOf(i)).blocks.frags;
    const ctx = { page: i => cache.get(i), person: i => who.get(i) || '팀원', me: null };
    for (const i of dbs)
      if (href(i)) {
        const d = await load(i);
        if (d?.def) {
          const rs = (await db.all('SELECT * FROM pages WHERE parent_id = ? AND trashed_at IS NULL AND template = 0', [i]))
            .map(S.toPage)
            .filter(x => !hidden(x.id));
          kids.set(i, rs);
          for (const x of rs) cache.set(x.id, x);
          for (const p of d.def.props)
            if (p.type === 'relation')
              for (const x of rs)
                for (const y of x.props[p.id] || []) {
                  const z = await load(y);
                  if (z?.parent) await load(z.parent);
                }
        }
      }
    const table = (i, vid) => {
      const d = cache.get(i);
      if (!d?.def || !kids.has(i)) return '';
      const at = pg.id === root.id ? '/p/' + slug : `/p/${slug}/${pg.id}`,
        pick = q.get('v'),
        mine = d.def.views.some(x => x.id === pick);
      return PublicDB.render(d, kids.get(i), {
        ctx,
        href,
        view: mine ? pick : vid,
        month: mine ? q.get('m') : null,
        link: (x, m) => `${at}?v=${encodeURIComponent(x)}${m ? '&m=' + m : ''}#db-${i}`,
        title: i !== pg.id,
      });
    };
    const date = a => V.fday(a, '', String(a).length > 10),
      tex = (t, display) =>
        katex.renderToString(String(t || ''), {
          output: 'mathml',
          displayMode: display,
          throwOnError: false,
          trust: false,
          maxSize: 20,
          maxExpand: 200,
        }),
      o = {
        frags: blocks.frags,
        tex,
        date,
        person: ctx.person,
        page: i => {
          const x = cache.get(i);
          return x ? { title: x.title || '제목 없음', icon: x.icon?.startsWith('/') ? '' : x.icon, href: href(i) } : null;
        },
        database: table,
        synced: (src, f) => Render.html(synced[src]?.[f], { tex, date, person: ctx.person, page: o.page }),
      };
    S.seen(pg.id, 'public');
    const par = pg.parent && (await S.get(pg.parent)),
      rowProps =
        par?.def && pg.id !== root.id
          ? par.def.props
              .filter(x => !['title', 'button'].includes(x.type))
              .map(x => [
                x.name,
                V.fmt(pg, x, par.def, ctx),
                x.options && x.type !== 'multi' ? x.options.find(o => o.id === pg.props[x.id])?.color : null,
              ])
              .filter(x => x[1])
          : [],
      navs = [];
    if (root.pub.nav !== false && root.pub.kids !== false)
      for (const c of (
        await db.all(
          "SELECT id, title, icon FROM pages WHERE parent_id = ? AND trashed_at IS NULL AND (kind = 'page' OR (kind = 'database' AND inline_db = 0)) AND template = 0 ORDER BY ord",
          [root.id],
        )
      )
        .filter(x => !hidden(x.id))
        .slice(0, 12))
        navs.push({ href: href(c.id), title: c.title });
    return {
      index: root.pub.index === true,
      html: pages.published({
        ws: await wsName(),
        root,
        page: pg,
        body: (pg.kind === 'database' ? table(pg.id) : '') + Render.html(blocks.main, o),
        rowProps,
        navs,
        home: '/p/' + slug,
      }),
    };
  }
  // 공개 양식: 데이터베이스의 양식 보기에서 공개를 켜면 /f/{데이터베이스}/{열쇠} 로 받는다
  async function publicForm(req, res, dbId, key, get) {
    const d = ID.test(dbId || '') && (await S.get(dbId)),
      v = d && !S.dead(d.id) && d.def?.views.find(x => x.type === 'form' && x.open && x.key && x.key === key),
      name = await wsName();
    if (!v) return html(res, 404, pages.message(name, '닫힌 양식이에요', '이 양식은 더 이상 응답을 받지 않습니다.'));
    const qs = (v.questions || d.def.props.map(p => ({ p: p.id })))
      .map(q => ({ ...q, prop: d.def.props.find(p => p.id === q.p) }))
      .filter(q => q.prop && !q.off && FORM.includes(q.prop.type));
    if (get) return html(res, 200, pages.form(d, v, qs));
    if (limited('form:' + ipOf(req), 60))
      return html(res, 429, pages.message(name, '잠시 뒤 다시 보내 주세요', '짧은 시간에 너무 많은 응답이 왔어요.'));
    const f = new URLSearchParams((await read(req, 500_000)).toString('utf8')),
      props = {};
    let title = '',
      err = '';
    for (const q of qs) {
      const p = q.prop,
        a = f
          .getAll(p.id)
          .map(x => x.slice(0, 5000))
          .filter(Boolean);
      const hidden = q.when && !f.getAll(q.when.p).includes(String(q.when.v));
      if (hidden) continue;
      if (!a.length) {
        if (q.req) err = `‘${q.label || p.name}’ 항목을 채워 주세요.`;
        continue;
      }
      if (p.type === 'title') title = a[0].slice(0, 500);
      else if (p.type === 'number') {
        const n = Number(a[0]);
        if (Number.isFinite(n)) props[p.id] = n;
      } else if (['select', 'status'].includes(p.type)) {
        if (p.options?.some(o => o.id === a[0])) props[p.id] = a[0];
      } else if (p.type === 'multi') props[p.id] = a.filter(x => p.options?.some(o => o.id === x));
      else if (p.type === 'checkbox') props[p.id] = true;
      else if (p.type === 'date') {
        if (/^\d{4}-\d\d-\d\d$/.test(a[0])) props[p.id] = { s: a[0] };
      } else props[p.id] = a[0];
    }
    if (err) return html(res, 400, pages.form(d, v, qs, err, f));
    const owner =
      (await db.get('SELECT id, name, role FROM users WHERE id = ?', [d.by])) ||
      (await db.get("SELECT id, name, role FROM users WHERE role = 'admin' AND active = 1"));
    const row = await S.create(
      { ...owner, role: 'admin' },
      { id: auth.newId('p'), parent: d.id, title: title || '새 응답', props },
    );
    await onPage(owner, { before: null, page: row });
    if (v.notify !== false) await sendNotif(owner.id, 'form', row.id, null, d.title);
    return html(res, 200, pages.message(name, v.thanks || '보냈어요. 고맙습니다!', ''));
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader('content-security-policy', CSP);
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'same-origin');
    try {
      await route(req, res);
    } catch (e) {
      const fk = /FOREIGN KEY|foreign key/.test(e.message || ''),
        b =
          e instanceof Bad
            ? e
            : e instanceof URIError
              ? new Bad('invalid_argument', '주소가 올바르지 않습니다')
              : fk
                ? new Bad('invalid_argument', '연결된 문서나 팀원을 찾을 수 없습니다')
                : null;
      if (!b) console.error(req.method, req.url.split('?')[0], e);
      if (res.headersSent) return res.destroy();
      json(
        res,
        { code: b ? b.code : 'unavailable', message: b ? b.message : '서버 오류가 났습니다', ...(b?.extra || {}) },
        b ? b.status : 500,
      );
    }
  });
  return {
    server,
    db,
    S,
    engine,
    setupKey: () => setupKey,
    close: async () => {
      clearInterval(ping);
      clearInterval(minute);
      await S.flush();
      clearInterval(daily);
      clearTimeout(peerT);
      for (const c of conns.values()) c.res.end();
      server.closeAllConnections();
      await new Promise(r => server.close(r));
      await db.close();
    },
  };
}
module.exports = { createApp };

if (require.main === module)
  (async () => {
    try {
      process.loadEnvFile(path.join(__dirname, '.env'));
      if (process.env.TZ) process.env.TZ = String(process.env.TZ); // 파일에서 읽은 시간대를 바로 적용한다
    } catch {}
    const E = process.env,
      port = Number(E.PORT) || 3000,
      app = await createApp({
        databaseUrl: E.DATABASE_URL || undefined,
        uploadDir: E.UPLOAD_DIR || undefined,
        baseUrl: E.BASE_URL || '',
        trustProxy: E.TRUST_PROXY === '1',
      });
    app.server.listen(port, () => {
      const at = E.BASE_URL || `http://localhost:${port}`;
      console.log(`팀 노트가 켜졌어요: ${at}  (DB: ${app.db.kind})`);
      // 도메인을 연결하기 전이라도 같은 와이파이에 있는 기기는 이 주소로 들어올 수 있다
      if (!E.BASE_URL)
        for (const n of Object.values(os.networkInterfaces())
          .flat()
          .filter(n => n.family === 'IPv4' && !n.internal))
          console.log(`  같은 와이파이의 다른 기기에서는: http://${n.address}:${port}`);
      if (app.setupKey()) console.log(`\n처음 한 번, 이 주소에서 관리자 계정을 만드세요:\n  ${at}/setup?key=${app.setupKey()}\n`);
    });
    const save = () =>
      daily(app.db, E.DATABASE_URL).then(
        f => f && console.log('백업했어요:', path.relative(process.cwd(), f)),
        e => console.error('저절로 백업하지 못했어요:', e.message),
      );
    if (E.BACKUP !== '0') {
      save();
      setInterval(save, 6 * 3600e3).unref();
    }
    for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.close().then(() => process.exit(0)));
  })().catch(e => {
    console.error('시작하지 못했어요:', e.message);
    process.exit(1);
  });
