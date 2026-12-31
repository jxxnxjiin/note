/* 홈(내 할 일, 팀 진행상황, 소식), 변경 기록, 주간 보고 */
'use strict';
const Home = (() => {
  const { el, ic, P, api, tell, quiet, title, icon, gone, rows, rel, nameOf, face, set, create, toast, ctx, canEdit } = TN;
  const today = () => V.ymd(new Date()),
    plus = n => V.ymd(V.add(new Date(), n, 'd')),
    chip = o => DB.tag(o);

  /* ---------- 데이터베이스에서 일 모으기 ---------- */
  const { due, group, stuck } = Report,
    boards = () =>
      [...P.values()]
        .filter(d => d.kind === 'database' && d.def && !gone(d))
        .map(Report.parts)
        .filter(Boolean);

  /* ---------- 변경 기록을 글로 ---------- */
  const defOf = p => P.get(p?.parent)?.def;
  function value(def, prop, v) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return el('span.sub', {}, '비움');
    if (prop.options)
      return el(
        'span',
        {},
        []
          .concat(v)
          .map(i => prop.options.find(o => o.id === i))
          .filter(Boolean)
          .map(chip),
      );
    return V.fmt({ props: { [prop.id]: v } }, prop, def, ctx).slice(0, 120) || '값';
  }
  function change(a) {
    const p = P.get(a.page),
      def = defOf(p);
    switch (a.kind) {
      case 'created':
        return el('p', {}, '만들었어요');
      case 'title':
        return el('p', {}, `이름을 ‘${a.now || '제목 없음'}’으로 바꿨어요`);
      case 'body':
        return el('p', {}, '내용을 고쳤어요');
      case 'trash':
        return el('p', {}, '휴지통으로 옮겼어요');
      case 'restore':
        return el('p', {}, '되살렸어요');
      case 'moved':
        return el('p', {}, '다른 곳으로 옮겼어요');
      case 'comment':
        return el('p', {}, el('q', {}, a.now));
      case 'prop': {
        const x = def?.props.find(q => q.id === a.prop);
        if (!x) return el('p.sub', {}, '지워진 속성을 바꿨어요');
        if (x.type === 'checkbox') return el('p', {}, x.name, a.now ? ' 체크함' : ' 체크 해제');
        const one = ['text', 'relation', 'files', 'multi', 'person'].includes(x.type) || a.was == null;
        return el(
          'p',
          {},
          el('span.sub', {}, x.name),
          ' ',
          one ? null : [value(def, x, a.was), el('span.sub', {}, ' → ')],
          value(def, x, a.now),
        );
      }
    }
    return el('p', {}, '바꿨어요');
  }
  // 같은 사람이 이어서 한 일을 묶는다
  function bundle(l) {
    const out = [];
    for (const a of l) {
      const o = out.at(-1),
        par = P.get(a.page)?.parent;
      if (o && o.by === a.by && o.at - a.at < 36e5 && a.kind !== 'comment' && o.kind !== 'comment') {
        if (o.page === a.page) {
          if (!(a.kind === 'created' && o.items.length) || o.items.length < 2) o.items.push(a);
          continue;
        }
        if (a.kind === 'created' && par && o.items.every(x => x.kind === 'created') && P.get(o.page)?.parent === par) {
          o.more = (o.more || 1) + 1;
          continue;
        }
      }
      out.push({ ...a, items: [a] });
    }
    return out;
  }
  const entry = (o, named) => {
    const p = P.get(o.page),
      par = P.get(p?.parent);
    return el(
      'div.news',
      {},
      o.by ? face(o.by, 28) : el('span.face', { style: '--s:28px' }, ic('bolt')),
      el(
        'div',
        {},
        el(
          'div.nh',
          {},
          el('b', {}, o.by ? nameOf(o.by) : '자동화'),
          named && !o.more ? el('button.nt', { onclick: () => App.peek(o.page) }, title(p)) : null,
          el('small', {}, rel(o.at)),
        ),
        o.more
          ? el('p', {}, el('a', { href: '#' + par.id }, title(par)), `에 ${o.more}개를 만들었어요`)
          : o.items
              .filter(a => a.kind !== 'body' || !o.items.some(x => x.kind === 'created')) // 새로 만들며 쓴 글은 따로 적지 않는다
              .reverse()
              .slice(-4)
              .map(change),
      ),
    );
  };

  /* ---------- 팀 소식: 홈에 들어올 때와 무언가 바뀌었을 때 다시 읽는다 ---------- */
  let news = null,
    t = 0,
    box = null;
  const load = () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      if (!box?.isConnected) return;
      try {
        news = await api('GET', 'activity?limit=120');
        fill();
      } catch {}
    }, 400);
  };
  const fill = () => {
    if (!box) return;
    const l = bundle((news || []).filter(a => P.has(a.page) && !P.get(a.page).template)).slice(0, box.dataset.all ? 60 : 8);
    box.replaceChildren(
      ...(l.length
        ? [
            ...l.map(o => entry(o, true)),
            !box.dataset.all && news.length > 12
              ? el(
                  'button.btn.quiet.sm',
                  {
                    onclick: () => {
                      box.dataset.all = '1';
                      fill();
                    },
                  },
                  '소식 더 보기',
                )
              : '',
          ]
        : [el('p.sub', {}, news ? '팀이 고치고 댓글을 달면 여기에 모여요.' : '불러오는 중이에요…')]),
    );
  };
  addEventListener('tn-comment', load);

  /* ---------- 홈 ---------- */
  const early = () => {
    if (TN.me.role === 'guest' || TN.prefs.started) return null;
    const n = [...P.values()].filter(p => !p.trash).length;
    if (n > 6) return null;
    const act = (i, l, s, f) => el('button.stc', { onclick: f }, ic(i), el('b', {}, l), el('span', {}, s));
    return el(
      'section.wide.start',
      {},
      el(
        'div.sh',
        {},
        el('h2', {}, '이렇게 시작해 보세요'),
        el('button.btn.quiet.sm', { onclick: () => TN.setPrefs({ started: 1 }) }, '숨기기'),
      ),
      el(
        'div.stg',
        {},
        act(
          'eye',
          '예시로 둘러보기',
          '프로젝트, 할 일, 회의록이 채워진 예시를 넣어요. 나중에 한 번에 지울 수 있어요.',
          async e => {
            const b = e.currentTarget;
            b.disabled = true;
            toast('예시를 만드는 중이에요…');
            try {
              App.go(await (await import('/js/demo.js')).fill());
            } catch (x) {
              tell(x);
              b.disabled = false;
            }
          },
        ),
        act('copy', '템플릿으로 시작', '할 일, 프로젝트 진행상황, 회의록 같은 틀을 골라요.', () => App.gallery()),
        TN.me.role === 'admin' && act('team', '팀원 초대', '링크를 보내면 바로 가입할 수 있어요.', () => App.settings('team')),
        act('in', '노션에서 가져오기', '노션, 옵시디언, 엑셀에서 쓰던 자료를 옮겨요.', () => App.importDlg(null)),
      ),
    );
  };
  function mine() {
    const me = TN.me.id,
      l = [];
    for (const x of boards())
      if (x.w.length)
        for (const r of rows(x.d.id))
          if (x.w.some(p => (r.props[p.id] || []).includes(me)) && group(r, x.s) !== 'done') l.push({ ...x, r, k: due(r, x.t) });
    l.sort((a, b) => (a.k || '9').localeCompare(b.k || '9'));
    const day = today(),
      wk = plus(7),
      G = [
        ['지난 일', l.filter(x => x.k && x.k < day), 'late'],
        ['오늘', l.filter(x => x.k === day)],
        ['7일 안', l.filter(x => x.k > day && x.k <= wk)],
        ['나중에', l.filter(x => !x.k || x.k > wk)],
      ].filter(g => g[1].length);
    const row = ({ r, d, s, t }) =>
      el(
        'div.hrow',
        {},
        el('input', {
          type: 'checkbox',
          'aria-label': title(r) + ' 완료',
          disabled: canEdit(r.id) ? null : true,
          onchange: () => {
            const f = s.options.find(x => x.group === 'done');
            if (!f) return;
            const was = r.props[s.id];
            set(r.id, { props: { [s.id]: f.id } });
            toast('완료했어요', '되돌리기', () => set(r.id, { props: { [s.id]: was || null } }));
          },
        }),
        el('button', { onclick: () => App.peek(r.id) }, title(r)),
        el(
          'span.hm',
          {},
          s.options.find(o => o.id === r.props[s.id]) ? chip(s.options.find(o => o.id === r.props[s.id])) : null,
          t && r.props[t.id] ? el('small' + (V.late(r, t, d.def) ? '.late' : ''), {}, V.fday(due(r, t), 'rel')) : null,
          el('small.hd-db', {}, title(d)),
        ),
      );
    let left = 14;
    // 바로 적기: 담당자를 나로 해서 고른 데이터베이스에 넣는다
    const to = boards().filter(x => x.w.length && canEdit(x.d.id)),
      pick = to.find(x => x.d.id === TN.prefs.quick) || to.find(x => /할 ?일|작업|task|todo/i.test(title(x.d))) || to[0],
      quick = pick
        ? el(
            'form.quick',
            {
              onsubmit: async e => {
                e.preventDefault();
                const i = e.target.querySelector('input'),
                  t = i.value.trim();
                if (!t) return;
                i.value = '';
                await quiet(
                  create({ parent: pick.d.id, title: t, props: { [pick.w[0].id]: [me], [pick.s.id]: pick.s.options[0]?.id } }),
                );
                toast(`‘${title(pick.d)}’에 넣었어요`);
                const b = document.getElementById('view');
                if (b.querySelector('.home')) {
                  draw(b);
                  b.querySelector('.quick input')?.focus();
                }
              },
            },
            ic('plus'),
            el('input', {
              id: 'quickin',
              placeholder: '할 일을 적고 Enter',
              'aria-label': '새 할 일',
              autocomplete: 'off',
              enterkeyhint: 'done',
            }),
            to.length > 1
              ? el(
                  'button.qd',
                  {
                    type: 'button',
                    'aria-label': '넣을 곳 바꾸기',
                    onclick: e =>
                      TN.openMenu(
                        e.currentTarget,
                        to.map(x => ({
                          label: title(x.d),
                          icon: 'db',
                          on: x === pick,
                          run: () => TN.setPrefs({ quick: x.d.id }),
                        })),
                      ),
                  },
                  title(pick.d),
                  ic('down'),
                )
              : el('small', {}, title(pick.d)),
          )
        : null;
    return el(
      'section.wide',
      {},
      el('div.sh', {}, el('h2', {}, '내 할 일', l.length ? el('i', {}, l.length) : null)),
      quick,
      G.length
        ? G.map(([n, a, c]) => {
            const s = a.slice(0, Math.max(0, left));
            left -= s.length;
            return s.length ? [el('h3.hg' + (c ? '.' + c : ''), {}, n), s.map(row)] : null;
          })
        : el('p.sub', {}, '내가 담당자인 일이 여기에 모여요. 지금은 남은 일이 없어요.'),
      l.length > 14 ? el('p.sub', {}, `${l.length - 14}개가 더 있어요.`) : null,
    );
  }
  function progress() {
    const l = boards()
      .map(x => {
        const rs = rows(x.d.id),
          n = { done: 0, doing: 0, stuck: 0, todo: 0 };
        for (const r of rs) n[group(r, x.s) === 'done' ? 'done' : stuck(r, x.s) ? 'stuck' : group(r, x.s)]++;
        return {
          ...x,
          n,
          all: rs.length,
          late: x.t ? rs.filter(r => V.late(r, x.t, x.d.def)).length : 0,
          at: Math.max(x.d.uat, ...rs.map(r => r.uat)),
        };
      })
      .filter(x => x.all)
      .sort((a, b) => b.at - a.at)
      .slice(0, 6);
    if (!l.length) return null;
    return el(
      'section',
      {},
      el(
        'div.sh',
        {},
        el('h2', {}, '팀 진행상황'),
        TN.me.role !== 'guest' ? el('button.btn.quiet.sm', { onclick: report }, '주간 보고 만들기') : null,
      ),
      l.map(({ d, n, all, late }) =>
        el(
          'a.prog',
          { href: '#' + d.id },
          el('b', {}, icon(d), title(d)),
          el('span.pn', {}, `${n.done}/${all} 완료`),
          el(
            'span.pbar',
            { role: 'img', 'aria-label': `완료 ${n.done}, 진행 중 ${n.doing}, 막힘 ${n.stuck}, 시작 전 ${n.todo}` },
            [
              ['done', n.done],
              ['doing', n.doing],
              ['stuck', n.stuck],
              ['todo', n.todo],
            ].map(([k, v]) => (v ? el('i.' + k, { style: `flex:${v}` }) : null)),
          ),
          el(
            'span.pl2',
            {},
            [
              n.doing && el('span.doing', {}, `진행 중 ${n.doing}`),
              n.stuck && el('span.stuck', {}, `막힘 ${n.stuck}`),
              n.todo && el('span.todo', {}, `시작 전 ${n.todo}`),
              late && el('span.late', {}, `기한 지남 ${late}`),
            ].filter(Boolean),
          ),
        ),
      ),
    );
  }
  function draw(b) {
    const h = new Date().getHours(),
      rec = (TN.prefs.recent || [])
        .map(i => P.get(i))
        .filter(p => p && !gone(p))
        .slice(0, 6),
      g = TN.me.role === 'guest',
      first = !box?.isConnected;
    if (first) {
      box = el('div');
      fill();
    }
    b.replaceChildren(
      el(
        'div.home',
        {},
        el(
          'div.hero',
          {},
          el('p.date', {}, V.fday(today(), 'full')),
          el(
            'h1',
            {},
            `${h < 5 ? '늦은 밤이에요' : h < 12 ? '좋은 아침이에요' : h < 18 ? '좋은 오후예요' : '좋은 저녁이에요'}, ${TN.me.name}님`,
          ),
          g
            ? null
            : el(
                'div.acts',
                {},
                el('button.btn.go', { onclick: () => App.newPage({}) }, ic('plus'), '새 페이지'),
                el('button.btn', { onclick: () => App.today() }, ic('clock'), '오늘 노트'),
                el(
                  'button.btn',
                  { onclick: async () => App.go(await create({ kind: 'database', def: DB.newDef() })) },
                  ic('db'),
                  '데이터베이스',
                ),
                el('button.btn', { onclick: () => App.gallery() }, ic('copy'), '템플릿'),
              ),
        ),
        rec.length
          ? el(
              'nav.recs',
              { 'aria-label': '최근에 본 페이지' },
              rec.map(p => el('a', { href: '#' + p.id }, icon(p), el('b', {}, title(p)), el('small', {}, rel(p.uat)))),
            )
          : null,
        el('div.hgrid', {}, early(), mine(), progress(), el('section', {}, el('div.sh', {}, el('h2', {}, '팀 소식')), box)),
      ),
    );
    load();
  }

  /* ---------- 페이지 하나의 변경 기록 ---------- */
  async function log(id) {
    const l = await api('GET', `pages/${id}/activity`);
    return l.length
      ? bundle(l).map(o => entry(o, false))
      : [el('p.sub', {}, '아직 기록이 없어요. 속성을 바꾸거나 글을 고치면 누가 언제 했는지 남아요.')];
  }

  /* ---------- 주간 보고 ---------- */
  const folder = async () =>
    [...P.values()].find(
      p => p.kind === 'page' && !gone(p) && !p.parent && p.title === Report.FOLDER && p.access?.team !== 'none' && canEdit(p.id),
    )?.id || create({ title: Report.FOLDER, icon: '📈', access: null }); // 팀이 함께 보는 곳
  function report() {
    const l = boards().filter(x => rows(x.d.id).length),
      mon = k => {
        const d = new Date();
        return V.ymd(V.add(d, -((d.getDay() + 6) % 7) - k * 7, 'd'));
      },
      from = el('input.field', { type: 'date', id: 'rf', value: mon(0) }),
      to = el('input.field', { type: 'date', id: 'rt', value: V.ymd(V.add(V.toDate(mon(0)), 6, 'd')) }),
      closed = d => TN.path(d).some(Report.shut),
      on = new Set(l.filter(x => !closed(x.d)).map(x => x.d.id)),
      by = el(
        'select.field',
        { id: 'rb' },
        el('option', { value: 'kind' }, '상태별로'),
        el('option', { value: 'who' }, '사람별로'),
      ),
      pick = k => {
        from.value = mon(k);
        to.value = V.ymd(V.add(V.toDate(mon(k)), 6, 'd'));
      },
      auto = l.flatMap(x =>
        (x.d.def.automations || []).filter(a => !a.off && a.actions?.some(q => q.type === 'report')).map(a => ({ d: x.d, a })),
      )[0],
      host = l.find(x => canEdit(x.d.id) && !x.d.settings.locked),
      dow = el(
        'select.field',
        { 'aria-label': '요일' },
        [...'월화수목금토일'].map((x, i) => el('option', { value: String((i + 1) % 7) }, x + '요일')),
      ),
      hour = el(
        'select.field',
        { 'aria-label': '시각' },
        Array.from({ length: 24 }, (_, i) => el('option', { value: String(i) }, `${i}시`)),
      ),
      busy = f => async e => {
        if (!on.size) return toast('모을 곳을 하나 이상 골라 주세요');
        const b = e.currentTarget;
        b.disabled = true;
        try {
          await f();
        } catch (x) {
          tell(x);
          b.disabled = false;
        }
      };
    dow.value = '5';
    hour.value = '17';
    TN.dialog(
      '주간 보고 만들기',
      el(
        'p.sub',
        {},
        '고른 기간에 끝낸 일, 진행 중인 일, 막힌 일을 모아 새 페이지로 정리해요. 만든 뒤에 마음대로 고칠 수 있어요.',
      ),
      el(
        'div.chips',
        { style: 'margin-top:12px' },
        el('button.chip', { onclick: () => pick(0) }, '이번 주'),
        el('button.chip', { onclick: () => pick(1) }, '지난주'),
      ),
      el(
        'div.two',
        {},
        el('div', {}, el('label', { for: 'rf' }, '시작'), from),
        el('div', {}, el('label', { for: 'rt' }, '끝'), to),
      ),
      el('label', { for: 'rb' }, '묶는 방법'),
      by,
      el('label', {}, '모을 곳'),
      l.map(x =>
        el(
          'label.chk',
          {},
          el('input', {
            type: 'checkbox',
            checked: on.has(x.d.id) ? true : null,
            onchange: e => (e.target.checked ? on.add(x.d.id) : on.delete(x.d.id)),
          }),
          el(
            'span',
            {},
            icon(x.d),
            ' ',
            title(x.d),
            closed(x.d) ? el('small.sub', {}, ' 일부만 볼 수 있는 곳. 넣으면 팀 모두가 제목을 보게 돼요') : null,
          ),
        ),
      ),
      el(
        'div.acts',
        {},
        el(
          'button.btn.go',
          {
            onclick: busy(async () => {
              if (!from.value || !to.value || from.value > to.value) throw { message: '기간을 확인해 주세요' };
              const acts = await api('GET', `activity?since=${+V.toDate(from.value)}&limit=3000`),
                r = Report.build({
                  list: l.filter(x => on.has(x.d.id)).map(x => ({ d: x.d, rows: rows(x.d.id).filter(r => !Report.shut(r)) })),
                  acts,
                  from: from.value,
                  to: to.value,
                  by: by.value,
                  name: nameOf,
                }),
                id = await create({ parent: await folder(), title: r.title, icon: '📈', blocks: r.blocks });
              TN.closeDlg();
              App.go(id);
            }),
          },
          '지금 만들기',
        ),
      ),
      el('h3.h3', {}, '매주 저절로 만들기'),
      auto
        ? [
            el(
              'p',
              {},
              `${{ day: '매일', month: '매월' }[auto.a.trigger.every] || '매주 ' + '일월화수목금토'[auto.a.trigger.dow ?? 1] + '요일'} ${auto.a.trigger.hour}시에 만들고 있어요.`,
            ),
            canEdit(auto.d.id)
              ? el(
                  'div.acts',
                  { style: 'justify-content:flex-start' },
                  el('button.btn.quiet', { onclick: () => DB.autoDlg(auto.d.id) }, '고치거나 끄기'),
                )
              : null,
          ]
        : host
          ? [
              el('p.sub', {}, '정한 때마다 지난 7일을 모아 ‘주간 보고 모음’에 넣고, 팀 모두에게 알려요.'),
              el(
                'div.two',
                {},
                dow,
                hour,
                el(
                  'button.btn',
                  {
                    onclick: busy(async () => {
                      const d = structuredClone(host.d.def);
                      (d.automations ||= []).push({
                        id: TN.rid(6),
                        name: '주간 보고',
                        by: TN.me.id,
                        at: Date.now(),
                        trigger: { type: 'schedule', every: 'week', dow: +dow.value, hour: +hour.value },
                        actions: [{ type: 'report', dbs: [...on], by: by.value, parent: await folder(), who: '$all' }],
                      });
                      await TN.patch(host.d.id, { def: d });
                      toast(`이제 매주 ${'일월화수목금토'[+dow.value]}요일 ${hour.value}시에 만들어요`);
                      report();
                    }),
                  },
                  '켜기',
                ),
              ),
            ]
          : el('p.sub', {}, '편집할 수 있는 데이터베이스가 있어야 켤 수 있어요.'),
    );
  }
  return { draw, log, report, boards };
})();
