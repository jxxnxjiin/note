'use strict';
/* 자동화, 버튼, 반복, 미리 알림. 버튼은 누른 사람의 권한으로, 자동화는 만든 사람의 권한으로 움직인다. */
const V = require('./public/js/values.js'),
  Report = require('./public/js/report.js'),
  { newId } = require('./auth'),
  { request, inner } = require('./net-safe');
const two = n => String(n).padStart(2, '0'),
  ymd = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
async function hook(url, data) {
  const r = await request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
    max: 10_000,
    only: 'https',
  });
  if (r.status >= 400) throw new Error('받는 쪽 응답 ' + r.status);
}
function createEngine(S, { cast, sendNotif, onPage }) {
  const userById = id => S.db.get('SELECT id, name, role FROM users WHERE id = ? AND active = 1', [id]);
  // 주간 보고: 만든 사람이 볼 수 있는 데이터베이스만 모아 새 페이지로 쓴다
  async function report(user, a, every) {
    const days = every === 'month' ? 29 : every === 'day' ? 0 : 6,
      to = ymd(),
      from = ymd(V.add(new Date(), -days, 'd')),
      since = +V.toDate(from),
      names = new Map((await S.db.all('SELECT id, name FROM users')).map(u => [u.id, u.name])),
      list = [];
    for (const id of (a.dbs || []).slice(0, 50)) {
      const d = S.level(user, id) && !S.dead(id) && (await S.get(id));
      if (!d?.def) continue;
      const rows = (
        await S.db.all('SELECT * FROM pages WHERE parent_id = ? AND trashed_at IS NULL AND template = 0 ORDER BY ord', [id])
      ).map(S.toPage);
      list.push({ d, rows: rows.filter(r => S.level(user, r.id) && !Report.shut(r)) });
    }
    if (!list.length) throw new Error('모을 데이터베이스가 없습니다');
    const acts = (await S.feed(user, since, 3000)).filter(x => x.kind === 'prop'),
      r = Report.build({ list, acts, from, to, by: a.by, name: i => names.get(i) || '알 수 없음' }),
      parent = a.parent && S.level(user, a.parent) >= 3 && !S.dead(a.parent) ? a.parent : null,
      page = await S.create(user, { id: newId('p'), parent, title: r.title, icon: '📈' });
    await onPage(user, { before: null, page }, false);
    const w = await S.addBody(user, page.id, r.blocks);
    await onPage(user, { before: { ...page }, page: w.page }, false);
    const who =
      a.who === '$all'
        ? (await S.db.all("SELECT id FROM users WHERE active = 1 AND role <> 'guest'")).map(u => u.id)
        : a.who === 'none'
          ? []
          : [user.id];
    for (const u of who) await sendNotif(u, 'auto', page.id, user.id, '주간 보고가 나왔어요. ' + r.sum);
    return w.page;
  }
  async function run(user, actions, page, every) {
    for (const a of (actions || []).slice(0, 20)) {
      if (a.type === 'report') {
        page = await report(user, a, every);
        continue;
      }
      const val = v =>
          v === '$me'
            ? user.id
            : v === '$today'
              ? { s: ymd() }
              : v === '$now'
                ? { s: `${ymd()}T${two(new Date().getHours())}:${two(new Date().getMinutes())}`, t: 1 }
                : v,
        txt = s =>
          String(s || '')
            .replaceAll('{제목}', page?.title || '')
            .replaceAll('{이름}', user.name || '')
            .replaceAll('{날짜}', ymd());
      if (a.type === 'set' && page) {
        const db = page.parent && (await S.get(page.parent)),
          p = db?.def?.props?.find(x => x.id === a.prop);
        if (!p) continue;
        let v = val(a.value);
        if ((p.type === 'person' || p.type === 'multi') && !Array.isArray(v)) v = v ? [v] : [];
        const r = await S.patch(user, page.id, { props: { [a.prop]: v } });
        page = r.page;
        await onPage(user, r, false);
      } else if (a.type === 'add' && a.db) {
        const db = await S.get(a.db);
        if (!db?.def) continue;
        const t = a.template && (await S.get(a.template));
        const props = { ...(t?.props || {}) };
        for (const k in a.props || {}) props[k] = val(a.props[k]);
        const n = await S.create(user, {
          id: newId('p'),
          parent: a.db,
          title: txt(a.title) || t?.title || '',
          icon: t?.icon ?? null,
          props,
          doc: t?.id,
        });
        await onPage(user, { before: null, page: n }, false);
      } else if (a.type === 'notify') {
        const who = a.who === '$me' ? [user.id] : a.prop ? [].concat(page?.props?.[a.prop] || []) : [a.who];
        for (const w of who) if (w) await sendNotif(w, 'auto', page?.id || null, user.id, txt(a.text));
      } else if (a.type === 'webhook' && a.url)
        hook(a.url, {
          text: txt(a.text),
          page: page && { id: page.id, title: page.title, props: page.props },
          by: user.name,
        }).catch(e => S.audit(user, '웹훅 실패', `${a.url.slice(0, 80)} ${e.message}`));
    }
    return page;
  }
  // 줄이 생기거나 속성이 바뀌었을 때. 자동화가 만든 변경은 다른 자동화를 부르지 않는다.
  async function changed(user, { before, page }) {
    if (!page?.parent || page.template) return;
    const db = await S.get(page.parent);
    if (!db?.def?.automations?.length) return;
    for (const a of db.def.automations) {
      if (a.off || !a.actions?.length) continue;
      const t = a.trigger || {};
      let hit = false;
      if (t.type === 'added') hit = !before;
      else if (t.type === 'edited' && before) {
        const ch = k => JSON.stringify(before.props[k] ?? null) !== JSON.stringify(page.props[k] ?? null);
        hit = t.prop
          ? ch(t.prop) &&
            (t.to == null || t.to === '' || [].concat(page.props[t.prop] ?? []).includes(t.to) || page.props[t.prop] === t.to)
          : Object.keys({ ...before.props, ...page.props }).some(ch);
      }
      if (hit) {
        const owner = (await userById(a.by || db.by)) || user;
        if (a.when && !V.test(a.when, page, db.def, { page: () => null, person: () => '', me: owner.id })) continue;
        await run(owner, a.actions, page).catch(e => S.audit(owner, '자동화 실패', `${a.name || ''} ${e.message}`));
      }
    }
  }
  // 1분마다: 예약 자동화, 미리 알림, 날짜 속성 알림
  function due(t, now) {
    const d = new Date(now);
    d.setHours(Number(t.hour) || 0, 0, 0, 0);
    if (d > now) d.setDate(d.getDate() - 1);
    if (t.every === 'week') while (d.getDay() !== (Number(t.dow) || 0)) d.setDate(d.getDate() - 1);
    if (t.every === 'month') {
      const m = Math.min(28, Number(t.dom) || 1);
      while (d.getDate() !== m) d.setDate(d.getDate() - 1);
    }
    return +d;
  }
  async function tick(now = Date.now()) {
    for (const r of await S.db.all('SELECT * FROM reminders WHERE at <= ?', [now])) {
      await S.db.run('DELETE FROM reminders WHERE id = ?', [r.id]);
      await sendNotif(r.user_id, 'remind', r.page_id, null, r.note);
    }
    for (const r of await S.db.all('SELECT * FROM pages WHERE def LIKE \'%"schedule"%\' AND trashed_at IS NULL')) {
      const db = S.toPage(r);
      if (S.dead(db.id)) continue;
      for (const a of db.def?.automations || [])
        if (!a.off && a.trigger?.type === 'schedule') {
          const at = due(a.trigger, new Date(now)),
            last = db.settings.auto?.[a.id] ?? a.at ?? now;
          if (at > last) {
            db.settings.auto = { ...db.settings.auto, [a.id]: now };
            await S.db.run('UPDATE pages SET settings = ? WHERE id = ?', [JSON.stringify(db.settings), db.id]);
            const u = await userById(a.by || db.by);
            if (u) await run(u, a.actions, null, a.trigger.every).catch(e => S.audit(u, '예약 실패', e.message));
          }
        }
    }
  }
  return { run, changed, tick, due };
}
module.exports = { createEngine, inner };
