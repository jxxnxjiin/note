'use strict';
/* 페이지, 권한, 본문, 댓글, 알림. 본문은 D1에, 지난 버전의 본문은 R2에 둔다.
   권한 단계: 0 없음, 1 보기, 2 댓글, 3 편집, 4 전체(공유 설정까지) */
const Y = require('yjs'),
  ydoc = require('./ydoc'),
  Render = require('./public/js/render.js'),
  V = require('./public/js/values.js'),
  { newId } = require('./auth');
class Bad extends Error {
  constructor(code, message, status = 400, extra) {
    super(message);
    Object.assign(this, { code, status, extra });
  }
}
const bad = (m, s = 400) => new Bad('invalid_argument', m, s),
  deny = () => new Bad('forbidden', '권한이 없습니다', 403),
  none = () => new Bad('not_found', '없는 페이지입니다', 404);
const ID = /^[\w-]{4,64}$/,
  SLUG = /^[a-z0-9][a-z0-9-]{1,59}$/,
  LV = { none: 0, view: 1, comment: 2, edit: 3, full: 4 };
const str = (v, max, nul) => {
  if (v == null && nul) return null;
  if (typeof v !== 'string' || v.length > max) throw bad('값이 올바르지 않습니다');
  return v.replace(/\u0000/g, '');
};
const obj = (v, max, nul) => {
  if (v == null && nul) return null;
  if (typeof v !== 'object') throw bad('값이 올바르지 않습니다');
  const s = JSON.stringify(v).replace(/\\u0000/g, '');
  if (s.length > max) throw new Bad('too_large', '너무 큽니다', 413);
  return s;
};
const parse = (s, d) => {
  try {
    return s == null ? d : JSON.parse(s);
  } catch {
    return d;
  }
};

// 화면 필드 -> [DB 칸, 변환]
const F = {
  title: ['title', v => str(v, 1000)],
  icon: ['icon', v => str(v, 300, true)],
  cover: ['cover', v => str(v, 500, true)],
  ord: [
    'ord',
    v => {
      if (!Number.isFinite(v)) throw bad('순서가 올바르지 않습니다');
      return v;
    },
  ],
  def: ['def', v => obj(v, 1_000_000, true)],
  settings: ['settings', v => obj(v, 20_000)],
  links: ['links', v => obj(v, 100_000)],
  snippet: ['snippet', v => str(v, 400)],
  inline: ['inline_db', v => (v ? 1 : 0)],
  template: ['template', v => (v ? 1 : 0)],
  trash: ['trashed_at', v => (v == null ? null : Math.round(Number(v)) || null)],
};
const toPage = r => ({
  id: r.id,
  parent: r.parent_id,
  kind: r.kind,
  title: r.title,
  icon: r.icon,
  cover: r.cover,
  ord: r.ord,
  props: parse(r.props, {}),
  def: parse(r.def, null),
  settings: parse(r.settings, {}),
  access: parse(r.access, null),
  pub: parse(r.pub, null),
  uid: r.uid == null ? null : Number(r.uid),
  inline: !!r.inline_db,
  template: !!r.template,
  links: parse(r.links, []),
  snippet: r.snippet,
  trash: r.trashed_at,
  by: r.created_by,
  at: r.created_at,
  uby: r.updated_by,
  uat: r.updated_at,
});

// 긴 글을 D1 한 행(2MB)에 들어가게 나눈다. 이모지 하나가 둘로 갈라지지 않게 한다
const PART = 500_000;
function split(s) {
  const out = [];
  for (let i = 0; i < s.length || !out.length;) {
    let e = Math.min(s.length, i + PART);
    if (e < s.length && (s.charCodeAt(e) & 0xfc00) === 0xdc00) e--;
    out.push(s.slice(i, e));
    i = e;
  }
  return out;
}

async function createStore(db, files) {
  /* 권한 계산용 나무: 페이지마다 상위와 권한만 메모리에 둔다 */
  const tree = new Map();
  for (const r of await db.all('SELECT id, parent_id, access, trashed_at, created_by FROM pages'))
    tree.set(r.id, { parent: r.parent_id, access: parse(r.access, null), trash: !!r.trashed_at, by: r.created_by });
  function level(user, id) {
    let n = tree.get(id),
      i = 0;
    if (!n) return 0;
    for (; n && i < 300; i++, n = tree.get(n.parent))
      if (n.access) {
        const a = n.access,
          own = n.by === user.id && user.role !== 'guest' ? 4 : (LV[a.users?.[user.id]] ?? 0),
          team = user.role === 'guest' ? 0 : (LV[a.team] ?? 0);
        return Math.max(own, team);
      }
    return user.role === 'guest' ? 0 : 4; // 권한을 정하지 않은 맨 위 페이지는 팀 모두의 것
  }
  const need = (user, id, lv) => {
    const l = level(user, id);
    if (!l) throw none();
    if (l < lv) throw deny();
    return l;
  };
  const inside = (id, root) => {
    for (let p = id, i = 0; p && i < 300; i++, p = tree.get(p)?.parent) if (p === root) return true;
    return false;
  };
  const under = id => {
    const out = [],
      by = new Map();
    for (const [k, v] of tree) if (v.parent) by.set(v.parent, [...(by.get(v.parent) || []), k]);
    const walk = x => {
      for (const c of by.get(x) || []) {
        out.push(c);
        walk(c);
      }
    };
    walk(id);
    return out;
  };
  const get = async id => {
    const r = await db.get('SELECT * FROM pages WHERE id = ?', [id]);
    return r && toPage(r);
  };
  const all = async user => (await db.all('SELECT * FROM pages')).filter(r => level(user, r.id)).map(toPage);

  function cols(d) {
    const c = {};
    for (const k in F) if (k in d) c[F[k][0]] = F[k][1](d[k]);
    return c;
  }
  async function create(user, d) {
    if (!ID.test(d.id || '')) throw bad('페이지 번호가 올바르지 않습니다');
    if (tree.has(d.id)) throw new Bad('conflict', '이미 있는 페이지입니다', 409);
    if (d.parent) need(user, d.parent, 3);
    else if (user.role === 'guest') throw deny();
    if (!['page', 'database', 'space'].includes(d.kind || 'page')) throw bad('없는 종류입니다');
    const now = Date.now(),
      up = d.parent && !d.template ? await get(d.parent) : null,
      c = {
        title: '',
        ord: now / 1000,
        ...cols(d),
        id: d.id,
        parent_id: d.parent || null,
        kind: d.kind || 'page',
        props: obj(d.props || {}, 500_000),
        access: obj(d.access, 50_000, true),
        created_by: user.id,
        created_at: now,
        updated_by: user.id,
        updated_at: now,
      };
    // 데이터베이스의 줄이면 번호를 붙인다. 넣는 문장 안에서 세므로 동시에 만들어도 겹치지 않는다
    const k = Object.keys(c),
      uid = up?.def ? '(SELECT COALESCE(MAX(uid), 0) + 1 FROM pages WHERE parent_id = ?)' : 'NULL';
    await db.run(`INSERT INTO pages (${k.join(', ')}, uid) VALUES (${k.map(() => '?').join(', ')}, ${uid})`, [
      ...Object.values(c),
      ...(up?.def ? [d.parent] : []),
    ]);
    tree.set(d.id, { parent: d.parent || null, access: d.access || null, by: user.id });
    if (d.doc) await copyDoc(d.doc, d.id, user);
    return get(d.id);
  }
  // 속성은 읽어서 합친 뒤 쓰므로, 같은 페이지를 고치는 일은 차례로 한다
  const patch = (user, id, d) => db.lock('page:' + id, () => patchNow(user, id, d));
  async function patchNow(user, id, d) {
    const l = need(user, id, 3),
      before = await get(id);
    if (!before) throw none();
    const c = cols(d);
    if ('settings' in d) c.settings = obj({ ...d.settings, auto: before.settings.auto }, 20_000); // 예약을 마지막으로 돌린 때는 화면에서 바꿀 수 없다
    if ('access' in d) {
      if (l < 4 && before.by !== user.id) throw deny();
      c.access = obj(d.access, 50_000, true);
    }
    if ('parent' in d) {
      if (d.parent) {
        need(user, d.parent, 3);
        if (inside(d.parent, id)) throw bad('자기 안으로는 옮길 수 없습니다');
      } else if (user.role === 'guest') throw deny();
      else if (before.parent && !before.access && !('access' in d)) {
        // 맨 위로 꺼내면 따르던 권한이 사라진다. 그대로 적어 두어 보는 사람이 저절로 늘지 않게 한다
        let up = tree.get(before.parent);
        for (let i = 0; up && !up.access && i < 300; i++) up = tree.get(up.parent);
        if (up) {
          d = { ...d, access: { ...up.access, users: { ...up.access.users, ...(up.by ? { [up.by]: 'full' } : {}) } } };
          c.access = obj(d.access, 50_000, true);
        }
      }
      c.parent_id = d.parent || null;
    }
    if (before.settings.locked && !('settings' in d) && ['title', 'def', 'icon', 'cover'].some(k => k in d))
      throw new Bad('locked', '잠긴 페이지입니다', 423);
    const quiet = Object.keys(d).every(k => ['links', 'snippet', 'ord', 'access'].includes(k));
    if (!quiet) {
      c.updated_by = user.id;
      c.updated_at = Date.now();
    }
    if (d.props) {
      const cur = { ...before.props };
      for (const k in d.props) d.props[k] == null ? delete cur[k] : (cur[k] = d.props[k]);
      c.props = obj(cur, 500_000);
    }
    const k = Object.keys(c);
    if (k.length) await db.run(`UPDATE pages SET ${k.map(x => x + ' = ?').join(', ')} WHERE id = ?`, [...Object.values(c), id]);
    const n = tree.get(id);
    if ('access' in d) n.access = d.access || null;
    if ('parent' in d) n.parent = d.parent || null;
    if ('trash' in d) n.trash = !!d.trash;
    return { before, page: await get(id), moved: 'access' in d || 'parent' in d };
  }
  async function publish(user, id, pub) {
    need(user, id, 4);
    if (pub) {
      if (!SLUG.test(pub.slug || '')) throw bad('주소는 영문 소문자, 숫자, - 로 2~60자까지 쓸 수 있어요.');
      const o = await db.get('SELECT id FROM pages WHERE slug = ?', [pub.slug]);
      if (o && o.id !== id) throw new Bad('taken', '다른 페이지가 이미 쓰는 주소예요.', 409);
    }
    await db.run('UPDATE pages SET pub = ?, slug = ? WHERE id = ?', [obj(pub, 5000, true), pub ? pub.slug : null, id]);
    return get(id);
  }
  async function purge(user, id) {
    need(user, id, 4);
    const ids = [id, ...under(id)],
      old = [];
    for (let i = 0; i < ids.length; i += 100) {
      const l = ids.slice(i, i + 100); // D1은 한 문장에 값을 100개까지 받는다
      old.push(...(await db.all(`SELECT id FROM page_versions WHERE page_id IN (${l.map(() => '?').join(', ')})`, l)));
    }
    await db.run('DELETE FROM pages WHERE id = ?', [id]);
    await dropVersions(old).catch(e => console.error('버전 파일 지우기 실패:', e.message));
    for (const x of ids) {
      tree.delete(x);
      docs.delete(x);
    }
    return ids;
  }

  /* 본문: 메모리의 Yjs 문서에 합치고 DB에 쓴다. 글자 단위로 합쳐지므로 동시 편집에서 잃는 내용이 없다.
     DB에 쓴 다음에 '저장됨'이라고 답한다. 서버가 갑자기 꺼져도 화면이 답을 못 받은 변경을 다시 보낸다. */
  const docs = new Map(),
    b64 = u => Buffer.from(u).toString('base64'),
    un = s => new Uint8Array(Buffer.from(String(s), 'base64'));
  const parts = async (id, kind) =>
      (await db.all('SELECT data FROM doc_parts WHERE page_id = ? AND kind = ? ORDER BY n', [id, kind]))
        .map(r => r.data)
        .join(''),
    putParts = (id, kind, s) => {
      const l = split(s);
      return [
        ...l.map((x, n) => [
          'INSERT INTO doc_parts (page_id, kind, n, data) VALUES (?, ?, ?, ?) ON CONFLICT (page_id, kind, n) DO UPDATE SET data = excluded.data',
          [id, kind, n, x],
        ]),
        ['DELETE FROM doc_parts WHERE page_id = ? AND kind = ? AND n >= ?', [id, kind, l.length]],
      ];
    },
    putBlocks = (id, blocks, body) => [
      ...putParts(id, 'blocks', blocks),
      [
        'INSERT INTO page_docs (page_id, body, updated_at) VALUES (?, ?, ?) ON CONFLICT (page_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at',
        [id, body.slice(0, 600_000), Date.now()], // 검색은 앞쪽 60만 자까지
      ],
    ],
    dropVersions = async l => {
      for (let i = 0; i < l.length; i += 1000) await files.delete(l.slice(i, i + 1000).map(x => 'versions/' + x.id));
    };
  async function version(id) {
    const v = await db.get('SELECT * FROM page_versions WHERE id = ?', [id]),
      f = v && (await files.get('versions/' + id));
    return f ? { ...v, state: await f.text() } : null;
  }
  async function open(id) {
    let d = docs.get(id);
    if (!d) {
      d = { doc: new Y.Doc(), saving: null, by: null, last: 0, ready: null };
      docs.set(id, d);
      d.ready = (async () => {
        const s = await parts(id, 'state');
        if (s) Y.applyUpdate(d.doc, un(s));
        d.last = Number((await db.get('SELECT MAX(created_at) AS t FROM page_versions WHERE page_id = ?', [id]))?.t) || 0;
      })();
    }
    try {
      await d.ready;
    } catch (e) {
      if (docs.get(id) === d) docs.delete(id); // 읽지 못했으면 다음에 다시 읽는다. 빈 문서로 덮어쓰지 않는다
      throw e;
    }
    d.used = Date.now();
    return d;
  }
  const write = (id, d) => db.lock('doc:' + id, () => writeNow(id, d));
  async function writeNow(id, d) {
    if (!d.dirty || !tree.has(id)) return;
    d.dirty = false;
    try {
      const now = Date.now(),
        old = now - d.last > 10 * 60e3 && (await parts(id, 'state'));
      if (old) {
        const v = newId('v'),
          p = await db.get('SELECT title FROM pages WHERE id = ?', [id]);
        await files.put('versions/' + v, old);
        await db.run('INSERT INTO page_versions (id, page_id, title, author_id, created_at) VALUES (?, ?, ?, ?, ?)', [
          v,
          id,
          p.title,
          d.by,
          now,
        ]);
        d.last = now;
        const l = (await db.all('SELECT id FROM page_versions WHERE page_id = ? ORDER BY created_at DESC', [id])).slice(50);
        if (l.length) {
          await db.batch(l.map(x => ['DELETE FROM page_versions WHERE id = ?', [x.id]]));
          await dropVersions(l);
        }
      }
      await db.batch(putParts(id, 'state', b64(Y.encodeStateAsUpdate(d.doc))));
    } catch (e) {
      d.dirty = true;
      throw e;
    }
  }
  // 잠깐 모았다가 한 번에 쓴다. 그 사이에 온 변경은 같은 저장을 함께 기다린다
  const save = (id, d) =>
    (d.saving ||= new Promise(r => setTimeout(r, 300)).then(() => {
      d.saving = null;
      return write(id, d);
    }));
  // 메모리에 합치고, DB에 다 쓰면 끝나는 saved를 돌려준다. 다른 화면에는 기다리지 않고 바로 보낼 수 있다
  async function applyDoc(user, id, u) {
    need(user, id, 3);
    const d = await open(id);
    try {
      Y.applyUpdate(d.doc, un(u));
    } catch {
      throw bad('본문 변경을 읽지 못했습니다');
    }
    d.by = user.id;
    d.dirty = true;
    return { saved: save(id, d) };
  }
  async function syncDoc(user, id, sv) {
    need(user, id, 1);
    const d = await open(id);
    return { u: b64(Y.encodeStateAsUpdate(d.doc, sv ? un(sv) : undefined)), sv: b64(Y.encodeStateVector(d.doc)) };
  }
  async function setBlocks(user, id, { blocks, body, links, snippet }) {
    need(user, id, 3);
    await write(id, await open(id));
    await db.batch(putBlocks(id, obj(blocks, 5_000_000), str(body, 2_000_000)));
    return patch(user, id, { links, snippet });
  }
  // 서버에서 본문 쓰기. 열려 있는 화면에 보낼 변경분을 함께 돌려준다
  async function addBody(user, id, blocks, replace) {
    need(user, id, 3);
    const p = await get(id);
    if (!p || p.kind === 'database') throw bad('글을 쓸 수 없는 페이지입니다');
    if (p.settings.locked) throw new Bad('locked', '잠긴 페이지입니다', 423);
    const d = await open(id),
      sv = Y.encodeStateVector(d.doc),
      old = (await blocksOf(id)).blocks,
      l = ydoc.write(d.doc, blocks, replace),
      u = b64(Y.encodeStateAsUpdate(d.doc, sv)),
      all = { main: [...(replace ? [] : old.main || []), ...l], frags: replace ? {} : old.frags || {} },
      body = Render.text([...all.main, ...Object.values(all.frags).flat()]),
      links = new Set(replace ? [] : p.links);
    (function w(a) {
      for (const b of a || []) {
        for (const c of Array.isArray(b.content) ? b.content : []) if (c.type === 'pageref') links.add(c.props.page);
        w(b.children);
      }
    })(l);
    d.by = user.id;
    d.dirty = true;
    const r = await setBlocks(user, id, {
      blocks: all,
      body,
      links: [...links].filter(x => ID.test(x)),
      snippet: body.replace(/\s+/g, ' ').slice(0, 160),
    });
    return { u, page: r.page };
  }
  const blocksOf = async id => {
    const r = await db.get('SELECT body FROM page_docs WHERE page_id = ?', [id]);
    return { blocks: parse((await parts(id, 'blocks')) || null, {}), body: r?.body || '' };
  };
  async function copyDoc(from, to, user) {
    need(user, from, 1);
    const d = await open(from),
      n = await open(to),
      r = await blocksOf(from);
    Y.applyUpdate(n.doc, Y.encodeStateAsUpdate(d.doc));
    n.dirty = true;
    await write(to, n);
    await db.batch(putBlocks(to, JSON.stringify(r.blocks), r.body));
  }
  const sweep = () => {
    for (const [id, d] of docs) if (!d.dirty && Date.now() - d.used > 10 * 60e3) docs.delete(id);
  };

  async function search(user, q, { by, since, title } = {}) {
    // LIKE는 D1에서 찾는 말이 50바이트(한글 16자)를 넘으면 오류가 나서 instr을 쓴다
    const s = String(q).toLowerCase(),
      rows = await db.all(
        `SELECT p.id, p.title, d.body, p.updated_at, p.created_by FROM pages p LEFT JOIN page_docs d ON d.page_id = p.id WHERE p.trashed_at IS NULL AND p.template = 0 AND (instr(LOWER(p.title), ?) ${title ? '' : "OR instr(LOWER(COALESCE(d.body, '')), ?) OR instr(LOWER(p.props), ?)"}) ORDER BY p.updated_at DESC LIMIT 400`,
        title ? [s] : [s, s, s],
      );
    return rows
      .filter(r => level(user, r.id) && !dead(r.id) && (!by || r.created_by === by) && (!since || r.updated_at >= since))
      .sort((a, b) => b.title.toLowerCase().includes(s) - a.title.toLowerCase().includes(s))
      .slice(0, 40)
      .map(r => {
        const i = (r.body || '').toLowerCase().indexOf(s);
        return { id: r.id, text: i < 0 ? '' : (i > 20 ? '…' : '') + r.body.slice(Math.max(0, i - 20), i + 100) };
      });
  }

  // 이 페이지를 연결한 글(linked)과, 연결은 없지만 이름이 나오는 글(loose). 볼 수 있는 페이지만
  async function mentions(user, id) {
    need(user, id, 1);
    const p = await get(id),
      name = p.title.trim(),
      find = async (where, q) => {
        const l = new Map();
        for (const r of await db.all(
          `SELECT p.id, p.links, b.data FROM pages p LEFT JOIN page_docs d ON d.page_id = p.id LEFT JOIN doc_parts b ON b.page_id = p.id AND b.kind = 'blocks' WHERE p.trashed_at IS NULL AND p.template = 0 AND p.id <> ? AND instr(${where}, ?) ORDER BY p.updated_at DESC, p.id, b.n LIMIT 300`,
          [id, q],
        ))
          l.set(r.id, { links: r.links, data: (l.get(r.id)?.data || '') + (r.data || '') });
        return [...l]
          .filter(([x]) => level(user, x) && !dead(x))
          .map(([x, r]) => ({ id: x, links: parse(r.links, []), blocks: parse(r.data || null, {}) }));
      },
      cut = (t, i) => (i > 50 ? '…' : '') + t.slice(Math.max(0, i - 50), i + 110).replace(/\s+/g, ' '),
      // 블록마다 글 조각 목록을 넘긴다. 표는 칸마다
      lines = (blocks, f) => {
        const out = [];
        (function w(a) {
          for (const b of a || []) {
            const parts =
              b.type === 'codeBlock'
                ? []
                : b.type === 'table'
                  ? (b.content?.rows || []).flatMap(r => r.cells.map(c => c.content ?? c))
                  : [b.content];
            for (const c of parts) {
              const t = out.length < 5 && Array.isArray(c) && f(c);
              if (t) out.push({ block: b.id, text: t });
            }
            w(b.children);
          }
        })([...(blocks.main || []), ...Object.values(blocks.frags || {}).flat()]);
        return out;
      },
      isRef = x => x.type === 'pageref' && x.props.page === id;
    const linked = (await find('p.links', `"${id}"`))
        .filter(r => r.links.includes(id))
        .map(r => ({
          id: r.id,
          lines: lines(r.blocks, c => {
            const k = c.findIndex(isRef);
            if (k < 0) return '';
            const s = l => Render.plainOf(l.map(x => (isRef(x) ? { type: 'text', text: name || x.props.label } : x)));
            return cut(s(c), s(c.slice(0, k)).length);
          }),
        })),
      loose =
        name.length < 2
          ? []
          : (await find("LOWER(COALESCE(d.body, ''))", name.toLowerCase()))
              .filter(r => !r.links.includes(id))
              .map(r => ({
                id: r.id,
                lines: lines(r.blocks, c => {
                  // 이미 링크이거나 코드인 글자는 건너뛴다
                  const t = c.map(x => (x.type === 'text' && !x.styles?.code ? x.text : '\n')).join(''),
                    i = V.mention(t, name);
                  return i < 0 ? '' : cut(t, i);
                }),
              }))
              .filter(r => r.lines.length)
              .slice(0, 30);
    return { linked, loose };
  }

  /* 댓글과 알림 */
  const toC = r => ({
    id: r.id,
    page: r.page_id,
    thread: r.thread_id,
    anchor: parse(r.anchor, null),
    body: r.body,
    mentions: parse(r.mentions, []),
    reactions: parse(r.reactions, {}),
    by: r.author_id,
    at: r.created_at,
    edited: r.edited_at,
    resolved: r.resolved_at,
  });
  const comments = async (user, page) => {
    need(user, page, 1);
    return (await db.all('SELECT * FROM comments WHERE page_id = ? ORDER BY created_at', [page])).map(toC);
  };
  const comment = async id => {
    const r = await db.get('SELECT * FROM comments WHERE id = ?', [id]);
    return r && toC(r);
  };
  async function addComment(user, page, d) {
    need(user, page, 2);
    const id = newId('c');
    if (!String(d.body || '').trim()) throw bad('내용을 적어 주세요');
    await db.run(
      'INSERT INTO comments (id, page_id, thread_id, anchor, body, mentions, author_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        id,
        page,
        d.thread || id,
        obj(d.anchor, 5000, true),
        str(d.body, 20_000),
        obj(
          (d.mentions || []).filter(x => ID.test(x)),
          5000,
        ),
        user.id,
        Date.now(),
      ],
    );
    return comment(id);
  }
  async function editComment(user, id, d) {
    const c = await comment(id);
    if (!c) throw none();
    need(user, c.page, 2);
    if ('body' in d) {
      if (c.by !== user.id) throw deny();
      await db.run('UPDATE comments SET body = ?, edited_at = ? WHERE id = ?', [str(d.body, 20_000), Date.now(), id]);
    }
    if ('resolved' in d)
      await db.run('UPDATE comments SET resolved_at = ? WHERE thread_id = ?', [d.resolved ? Date.now() : null, c.thread]);
    if (d.react) {
      const e = str(d.react, 16),
        l = new Set(c.reactions[e] || []);
      l.has(user.id) ? l.delete(user.id) : l.add(user.id);
      l.size ? (c.reactions[e] = [...l]) : delete c.reactions[e];
      await db.run('UPDATE comments SET reactions = ? WHERE id = ?', [JSON.stringify(c.reactions), id]);
    }
    return comment(id);
  }
  async function delComment(user, id) {
    const c = await comment(id);
    if (!c) throw none();
    if (c.by !== user.id && user.role !== 'admin') throw deny();
    await db.run(c.id === c.thread ? 'DELETE FROM comments WHERE thread_id = ?' : 'DELETE FROM comments WHERE id = ?', [id]);
    return c;
  }
  async function notify(to, kind, page, actor, body = '') {
    const u = await db.get('SELECT id, role FROM users WHERE id = ? AND active = 1', [to]);
    if (!u || (page && !level(u, page))) return null;
    const n = { id: newId('n'), kind, page, actor, body: String(body).slice(0, 300), at: Date.now(), read: null };
    await db.run(
      'INSERT INTO notifications (id, user_id, kind, page_id, actor_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [n.id, to, kind, page, actor, n.body, n.at],
    );
    return n;
  }
  // 소식 받기: 아직 안 읽은 같은 페이지의 소식이 있으면 새로 쌓지 않고 고쳐 쓴다
  const watchers = async (...pages) =>
    (await db.all(`SELECT DISTINCT user_id FROM watchers WHERE page_id IN (${pages.map(() => '?').join(', ')})`, pages)).map(
      r => r.user_id,
    );
  const watched = async user => (await db.all('SELECT page_id FROM watchers WHERE user_id = ?', [user.id])).map(r => r.page_id);
  async function watch(user, page, on) {
    need(user, page, 1);
    await db.run('DELETE FROM watchers WHERE page_id = ? AND user_id = ?', [page, user.id]);
    if (on) await db.run('INSERT INTO watchers (page_id, user_id) VALUES (?, ?)', [page, user.id]);
  }
  async function fold(to, page, actor, body) {
    const o = await db.get(
      "SELECT id, body FROM notifications WHERE user_id = ? AND page_id = ? AND kind = 'update' AND actor_id = ? AND read_at IS NULL AND created_at > ? ORDER BY created_at DESC LIMIT 1",
      [to, page, actor, Date.now() - 36e5],
    );
    if (!o) return null;
    const l = [...o.body.split(', ').filter(x => x.split(': ')[0] !== body.split(': ')[0]), body]
        .slice(-4)
        .join(', ')
        .slice(0, 300),
      at = Date.now();
    await db.run('UPDATE notifications SET body = ?, created_at = ? WHERE id = ?', [l, at, o.id]);
    return { id: o.id, kind: 'update', page, actor, body: l, at, read: null, fold: true };
  }
  const inbox = async user =>
    (await db.all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 200', [user.id]))
      .filter(r => !r.page_id || level(user, r.page_id))
      .map(r => ({
        id: r.id,
        kind: r.kind,
        page: r.page_id,
        actor: r.actor_id,
        body: r.body,
        at: r.created_at,
        read: r.read_at,
      }));
  const audit = (user, action, target = '') =>
    db
      .run('INSERT INTO audit_log (id, user_id, action, target, created_at) VALUES (?, ?, ?, ?, ?)', [
        newId('a'),
        user?.id || null,
        action,
        String(target).slice(0, 300),
        Date.now(),
      ])
      .catch(() => {});
  /* 변경 기록. 같은 사람이 5분 안에 같은 것을 또 바꾸면 한 줄로 합친다. */
  const cut = v => {
    const s = v == null ? null : JSON.stringify(v);
    return s && s.length > 2000 ? JSON.stringify(typeof v === 'string' ? v.slice(0, 600) + '…' : null) : s;
  };
  async function log(user, page, kind, prop = null, was, now) {
    const t = Date.now(),
      a = cut(was),
      b = cut(now),
      o = await db.get('SELECT * FROM activity WHERE page_id = ? ORDER BY at DESC, id DESC LIMIT 1', [page]);
    if (
      o &&
      o.user_id === (user?.id || null) &&
      o.kind === kind &&
      (o.prop || null) === prop &&
      t - o.at < 5 * 60e3 &&
      kind !== 'created'
    ) {
      if (kind !== 'body' && o.was === b) return db.run('DELETE FROM activity WHERE id = ?', [o.id]);
      return db.run('UPDATE activity SET now = ?, at = ? WHERE id = ?', [b, t, o.id]);
    }
    await db.run('INSERT INTO activity (id, page_id, user_id, kind, prop, was, now, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
      newId('a'),
      page,
      user?.id || null,
      kind,
      prop,
      a,
      b,
      t,
    ]);
  }
  const toA = r => ({
    id: r.id,
    page: r.page_id,
    by: r.user_id,
    kind: r.kind,
    prop: r.prop,
    was: parse(r.was, null),
    now: parse(r.now, null),
    at: r.at,
  });
  const history = async (user, page) => {
    need(user, page, 1);
    return (await db.all('SELECT * FROM activity WHERE page_id = ? ORDER BY at DESC, id DESC LIMIT 200', [page])).map(toA);
  };
  const dead = id => {
    for (let p = tree.get(id), i = 0; p && i < 300; i++, p = tree.get(p.parent)) if (p.trash) return true;
    return false;
  };
  // 팀 소식: 내가 볼 수 있는 페이지의 변경과 댓글
  async function feed(user, since, limit) {
    const a = (await db.all('SELECT * FROM activity WHERE at >= ? ORDER BY at DESC, id DESC LIMIT ?', [since, limit * 3])).map(
        toA,
      ),
      c = (
        await db.all(
          'SELECT id, page_id, author_id, body, created_at FROM comments WHERE created_at >= ? ORDER BY created_at DESC LIMIT ?',
          [since, limit],
        )
      ).map(r => ({ id: r.id, page: r.page_id, by: r.author_id, kind: 'comment', now: r.body.slice(0, 200), at: r.created_at }));
    return [...a, ...c]
      .filter(x => level(user, x.page) && !dead(x.page))
      .sort((x, y) => y.at - x.at)
      .slice(0, limit);
  }
  const bodyAt = new Map();
  const logBody = (user, page) => {
    const k = user.id + page,
      t = Date.now();
    if (t - (bodyAt.get(k) || 0) < 30 * 60e3) return;
    if (bodyAt.size > 5000) bodyAt.clear();
    bodyAt.set(k, t);
    log(user, page, 'body').catch(() => {});
  };
  const seen = (page, viewer) =>
    db
      .run(
        'INSERT INTO page_views (page_id, day, viewer, n) VALUES (?, ?, ?, 1) ON CONFLICT (page_id, day, viewer) DO UPDATE SET n = page_views.n + 1',
        [page, new Date().toISOString().slice(0, 10), viewer],
      )
      .catch(() => {});
  return {
    db,
    tree,
    level,
    need,
    inside,
    under,
    get,
    all,
    create,
    patch,
    publish,
    purge,
    open,
    applyDoc,
    syncDoc,
    setBlocks,
    blocksOf,
    addBody,
    version,
    sweep,
    search,
    mentions,
    comments,
    addComment,
    editComment,
    delComment,
    notify,
    fold,
    watch,
    watched,
    watchers,
    inbox,
    audit,
    log,
    logBody,
    history,
    feed,
    dead,
    seen,
    toPage,
  };
}
module.exports = { createStore, Bad, bad, deny, none, ID, SLUG, LV, parse };
