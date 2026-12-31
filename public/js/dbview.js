/* 데이터베이스: 표, 보드, 캘린더, 타임라인, 갤러리, 목록, 차트, 피드, 양식, 대시보드와 속성·필터·정렬·그룹·계산·자동화 */
'use strict';
const DB = (() => {
  const { el, ic, openMenu, dialog, closeDlg, ask, askText, toast, P, set, create, ctx, title, icon, person, face, HOVER } = TN;
  const COLORS = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'],
    CN = {
      gray: '회색',
      brown: '갈색',
      orange: '주황',
      yellow: '노랑',
      green: '초록',
      blue: '파랑',
      purple: '보라',
      pink: '분홍',
      red: '빨강',
    };
  const VT = {
    table: ['표', 'table'],
    board: ['보드', 'board'],
    list: ['목록', 'bullet'],
    calendar: ['캘린더', 'week'],
    timeline: ['타임라인', 'line'],
    gallery: ['갤러리', 'img'],
    chart: ['차트', 'chart'],
    feed: ['피드', 'feed'],
    form: ['양식', 'edit'],
    dash: ['대시보드', 'home'],
  };
  const NF = { num: '쉼표', plain: '숫자 그대로', won: '원', dollar: '달러', euro: '유로', yen: '엔', percent: '퍼센트' },
    DF = { rel: '오늘·내일', full: '전체 날짜', iso: '년-월-일' };
  const uid = () => TN.rid(6),
    copy = x => structuredClone(x),
    today = () => V.ymd(new Date());
  const statusOpts = () => [
    { id: uid(), name: '시작 전', color: 'gray', group: 'todo' },
    { id: uid(), name: '진행 중', color: 'blue', group: 'doing' },
    { id: uid(), name: '완료', color: 'green', group: 'done' },
  ];
  function newDef(type = 'table') {
    const st = { id: uid(), name: '상태', type: 'status', options: statusOpts() },
      d = { id: uid(), name: '날짜', type: 'date' };
    return {
      props: [{ id: 'title', name: '이름', type: 'title' }, st, { id: uid(), name: '담당', type: 'person' }, d],
      views: [newView(type, { props: [st, d] })],
      automations: [],
    };
  }
  function newView(type, def) {
    const v = { id: uid(), name: VT[type][0], type },
      f = (...t) => def.props.find(p => t.includes(p.type))?.id;
    if (type === 'board') v.group = f('status', 'select', 'person', 'multi');
    if (['calendar', 'timeline'].includes(type)) v.date = f('date', 'ctime');
    if (type === 'chart') {
      v.chart = { kind: 'bar', x: f('status', 'select', 'multi', 'person'), fn: 'count' };
    }
    if (type === 'form') {
      v.key = TN.rid(16);
      v.open = false;
    }
    if (type === 'dash') v.widgets = [];
    return v;
  }
  const FORMQ = ['title', 'text', 'number', 'select', 'multi', 'status', 'date', 'checkbox', 'url', 'email', 'phone', 'place'],
    isDate = p => ['date', 'ctime', 'etime'].includes(p.type),
    RO = ['formula', 'rollup', 'ctime', 'etime', 'cby', 'eby', 'uid'];
  const tag = o => el('span.tag.bg-' + (o.color || 'gray'), {}, o.name);

  /* ---------- 칸 보여 주기 ---------- */
  function cell(row, p, def, o = {}) {
    const v = row.props[p.id],
      opt = i => p.options?.find(x => x.id === i);
    switch (p.type) {
      case 'title':
        return el('span.ttl', {}, row.icon ? icon(row) : null, title(row));
      case 'select':
      case 'status': {
        const x = opt(v);
        return x ? tag(x) : '';
      }
      case 'multi':
        return el('span.tags', {}, (v || []).map(opt).filter(Boolean).map(tag));
      case 'person':
        return el(
          'span.tags',
          {},
          (v || []).map(i => (o.small ? face(i) : person(i))),
        );
      case 'cby':
        return person(row.by);
      case 'eby':
        return person(row.uby);
      case 'checkbox':
        return el('input', {
          type: 'checkbox',
          checked: v ? true : null,
          disabled: o.ro,
          'aria-label': p.name,
          onclick: e => {
            e.stopPropagation();
            set(row.id, { props: { [p.id]: e.target.checked || null } });
          },
        });
      case 'files':
        return el(
          'span.tags',
          {},
          (v || []).map(f =>
            /\.(png|jpe?g|gif|webp)$/i.test(f.name)
              ? el('img.thumb', { src: '/_blob/' + f.id, alt: f.name })
              : el('a.fl', { href: '/_blob/' + f.id, target: '_blank', onclick: e => e.stopPropagation() }, f.name),
          ),
        );
      case 'url':
        return v
          ? el(
              'a',
              {
                href: Render.okUrl(v) ? v : /^[\w.-]+\.\w+/.test(v) ? 'https://' + v : null,
                target: '_blank',
                rel: 'noopener noreferrer',
                onclick: e => e.stopPropagation(),
              },
              v.replace(/^https?:\/\/(www\.)?/, ''),
            )
          : '';
      case 'email':
        return v ? el('a', { href: 'mailto:' + v, onclick: e => e.stopPropagation() }, v) : '';
      case 'phone':
        return v ? el('a', { href: 'tel:' + v, onclick: e => e.stopPropagation() }, v) : '';
      case 'relation':
        return el(
          'span.tags',
          {},
          (v || [])
            .map(i => P.get(i))
            .filter(x => x && !x.trash)
            .map(x =>
              el(
                'a.rel',
                {
                  href: '#' + x.id,
                  onclick: e => {
                    e.preventDefault();
                    e.stopPropagation();
                    App.peek(x.id);
                  },
                },
                icon(x),
                title(x),
              ),
            ),
        );
      case 'button':
        return el(
          'button.btn.sm',
          {
            onclick: async e => {
              e.stopPropagation();
              if (p.confirm && !(await ask(p.label || p.name, '실행할까요?', '실행'))) return;
              TN.quiet(TN.api('POST', `pages/${row.id}/run`, { actions: p.actions || [] })).then(() => toast('실행했어요'));
            },
          },
          p.label || p.name,
        );
      case 'number':
        if (p.bar && typeof v === 'number') {
          const w = Math.max(0, Math.min(100, (v / (p.fmt === 'percent' ? 1 : p.max || 100)) * 100));
          return el('span.nbar', {}, V.fnum(v, p.fmt), el('i', {}, el('b', { style: `width:${w}%` })));
        }
        return V.fmt(row, p, def, ctx);
      case 'rollup': {
        const r = V.raw(row, p, def, ctx);
        if (typeof r === 'string' && r.endsWith('%'))
          return el('span.nbar', {}, r, el('i', {}, el('b', { style: `width:${parseFloat(r)}%` })));
        return V.fmt(row, p, def, ctx);
      }
      case 'date': {
        const t = V.fmt(row, p, def, ctx);
        return t && V.late(row, p, def) ? el('span.late', { title: '기한이 지났어요' }, t) : t;
      }
      default:
        return V.fmt(row, p, def, ctx);
    }
  }
  const relTargets = p => TN.rows(p.db).filter(x => !x.trash);

  /* ---------- 칸 고치기 ---------- */
  function editCell(at, row, p, db) {
    if (RO.includes(p.type) || p.type === 'button')
      return p.type === 'formula' || p.type === 'rollup' ? toast('수식과 롤업은 자동으로 계산돼요') : 0;
    const put = v => set(row.id, { props: { [p.id]: v === '' || (Array.isArray(v) && !v.length) ? null : v } }),
      v = row.props[p.id];
    if (p.type === 'title') return;
    if (p.type === 'checkbox') return put(!v || null);
    if (['select', 'status', 'multi'].includes(p.type)) {
      const multi = p.type === 'multi',
        cur = multi ? v || [] : v ? [v] : [];
      return openMenu(at, [], {
        placeholder: '찾거나 새로 만들기',
        search: async q => {
          const l = (p.options || []).filter(o => V.hit(o.name, q)),
            out = l.map(o => ({
              node: tag(o),
              on: cur.includes(o.id),
              run: () => {
                put(
                  multi
                    ? cur.includes(o.id)
                      ? cur.filter(x => x !== o.id)
                      : [...cur, o.id]
                    : cur[0] === o.id && p.type !== 'status'
                      ? null
                      : o.id,
                );
                if (multi) setTimeout(() => document.body.contains(at) && editCell(at, P.get(row.id), p, db), 30);
              },
            }));
          if (q.trim() && !l.some(o => o.name === q.trim()))
            out.push({
              label: `‘${q.trim()}’ 만들기`,
              icon: 'plus',
              run: () => {
                const o = {
                  id: uid(),
                  name: q.trim(),
                  color: COLORS[(p.options?.length || 0) % COLORS.length],
                  ...(p.type === 'status' ? { group: 'doing' } : {}),
                };
                editProp(db.id, p.id, { options: [...(p.options || []), o] });
                put(multi ? [...cur, o.id] : o.id);
              },
            });
          return out;
        },
      });
    }
    if (p.type === 'person') {
      const cur = v || [];
      return openMenu(at, [], {
        placeholder: '팀원 이름',
        search: async q =>
          TN.members
            .filter(m => (m.active || cur.includes(m.id)) && V.hit(m.name, q))
            .map(m => ({
              node: el('span.pick', {}, person(m.id), cur.includes(m.id) ? ic('check') : null),
              run: () => put(cur.includes(m.id) ? cur.filter(x => x !== m.id) : p.one ? [m.id] : [...cur, m.id]),
            })),
      });
    }
    if (p.type === 'relation') {
      const cur = v || [],
        tgt = P.get(p.db);
      if (!tgt) return toast('연결된 데이터베이스가 없어요. 속성 설정에서 골라 주세요.');
      const back = p.pair,
        link = (id, on) => {
          put(on ? [...(p.one ? [] : cur), id] : cur.filter(x => x !== id));
          if (back) {
            const o = P.get(id);
            if (o)
              set(id, {
                props: {
                  [back]: on ? [...new Set([...(o.props[back] || []), row.id])] : (o.props[back] || []).filter(x => x !== row.id),
                },
              });
          }
        };
      return openMenu(at, [], {
        placeholder: `${title(tgt)}에서 찾기`,
        search: async q => [
          ...relTargets(p)
            .filter(x => x.id !== row.id && V.hit(title(x), q))
            .sort((a, b) => cur.includes(b.id) - cur.includes(a.id))
            .slice(0, 30)
            .map(x => ({ label: title(x), icon: 'page', on: cur.includes(x.id), run: () => link(x.id, !cur.includes(x.id)) })),
          ...(q.trim()
            ? [
                {
                  label: `‘${q.trim()}’ 새로 만들기`,
                  icon: 'plus',
                  run: async () => link(await create({ parent: p.db, title: q.trim() }), true),
                },
              ]
            : []),
        ],
      });
    }
    if (p.type === 'date') return datePick(p.name, v, put, row.id);
    if (p.type === 'files')
      return dialog(
        p.name,
        el(
          'div',
          {},
          (v || []).map(f =>
            el(
              'div.li',
              {},
              el('a', { href: '/_blob/' + f.id, target: '_blank' }, f.name),
              el(
                'button.ib',
                {
                  'aria-label': '지우기',
                  onclick: () => {
                    put((v || []).filter(x => x !== f));
                    closeDlg();
                  },
                },
                ic('x'),
              ),
            ),
          ),
        ),
        el(
          'div.acts',
          {},
          el(
            'button.btn.go',
            {
              onclick: async () => {
                const fs = await TN.pickFile('', true);
                try {
                  const out = [];
                  for (const f of fs) {
                    const r = await TN.upload(f, row.id);
                    out.push({ id: r.id, name: r.name });
                  }
                  put([...(P.get(row.id).props[p.id] || []), ...out]);
                  closeDlg();
                } catch (e) {
                  TN.tell(e);
                }
              },
            },
            '파일 올리기',
          ),
        ),
      );
    const num = p.type === 'number',
      long = p.type === 'text',
      i = long
        ? el('textarea.cellin', { rows: 1 })
        : el('input.cellin', {
            type: num ? 'text' : { url: 'url', email: 'email', phone: 'tel' }[p.type] || 'text',
            inputmode: num ? 'decimal' : null,
          }),
      r = at.getBoundingClientRect();
    i.value = v == null ? '' : num && p.fmt === 'percent' ? Math.round(v * 1e6) / 1e4 : v;
    let done = false;
    const save = ok => {
      if (done) return;
      done = true;
      i.remove();
      if (!ok) return;
      const x = i.value.trim();
      if (num) {
        const n = Number(x.replace(/[,₩$€¥%\s]/g, ''));
        if (x && !Number.isFinite(n)) return toast('숫자를 적어 주세요');
        put(x ? (p.fmt === 'percent' ? n / 100 : n) : null);
      } else if (x !== (v ?? '')) put(x);
    };
    i.style.cssText = `left:${Math.min(r.left, innerWidth - 240)}px;top:${r.top}px;width:${Math.max(r.width, 230)}px;min-height:${r.height}px`;
    (TN.dlg.open ? TN.dlg : document.body).append(i);
    i.focus();
    i.select?.();
    const g = () => {
      if (long) {
        i.style.height = 'auto';
        i.style.height = i.scrollHeight + 2 + 'px';
      }
    };
    g();
    i.oninput = g;
    i.onblur = () => save(true);
    i.onkeydown = e => {
      if (e.isComposing) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        save(true);
      }
      if (e.key === 'Escape') {
        e.stopPropagation();
        save(false);
      }
    };
  }
  function datePick(name, v, put, pageId) {
    const s = el('input.field', { type: 'date', id: 'd-s', value: v?.s?.slice(0, 10) || today() }),
      st = el('input.field', { type: 'time', id: 'd-st', value: v?.t ? v.s.slice(11, 16) : '09:00' }),
      e = el('input.field', { type: 'date', id: 'd-e', value: v?.e?.slice(0, 10) }),
      et = el('input.field', { type: 'time', id: 'd-et', value: v?.t && v.e ? v.e.slice(11, 16) : '10:00' }),
      T = el('input', { type: 'checkbox', id: 'd-t', checked: v?.t ? true : null }),
      E = el('input', { type: 'checkbox', id: 'd-x', checked: v?.e ? true : null }),
      R = el(
        'select.field',
        { id: 'd-r' },
        [
          ['', '알림 없음'],
          ['0', '정한 시각에'],
          ['30', '30분 전'],
          ['60', '1시간 전'],
          ['1440', '하루 전'],
          ['10080', '일주일 전'],
        ].map(([x, l]) => el('option', { value: x }, l)),
      ),
      er = el('div.two', {}, e, et),
      sr = el('div.two', {}, s, st);
    const f = () => {
      st.hidden = et.hidden = !T.checked;
      er.hidden = !E.checked;
    };
    T.onchange = E.onchange = f;
    f();
    R.value = v?.r ?? '';
    dialog(
      name,
      sr,
      er,
      el('label.chk', {}, E, '끝나는 날'),
      el('label.chk', {}, T, '시각 넣기'),
      el('label', { for: 'd-r' }, '미리 알림 (나에게)'),
      R,
      el(
        'div.acts',
        {},
        v
          ? el(
              'button.btn.quiet',
              {
                onclick: () => {
                  put(null);
                  closeDlg();
                },
              },
              '지우기',
            )
          : null,
        el(
          'button.btn.go',
          {
            onclick: () => {
              if (!s.value) return;
              let a = s.value,
                b = E.checked && e.value ? e.value : null;
              if (b && b < a) [a, b] = [b, a];
              const t = T.checked,
                n = {
                  s: t ? `${a}T${st.value || '09:00'}` : a,
                  ...(b ? { e: t ? `${b}T${et.value || '10:00'}` : b } : {}),
                  ...(t ? { t: 1 } : {}),
                  ...(R.value !== '' ? { r: R.value } : {}),
                };
              put(n);
              closeDlg();
              if (R.value !== '' && pageId) {
                const at = +V.toDate(t ? n.s : a + 'T09:00') - R.value * 6e4;
                if (at > Date.now())
                  TN.quiet(TN.api('POST', `pages/${pageId}/remind`, { at, note: name })).then(() => toast('알림을 맞췄어요'));
                else toast('이미 지난 시각이라 알림은 맞추지 않았어요');
              }
            },
          },
          '저장',
        ),
      ),
    );
  }

  /* ---------- 정의 바꾸기 ---------- */
  const save = (id, f) => {
    const d = copy(P.get(id).def);
    f(d);
    return set(id, { def: d });
  };
  const editProp = (id, pid, x) =>
      save(id, d => {
        Object.assign(
          d.props.find(p => p.id === pid),
          x,
        );
      }),
    editView = (id, vid, x) =>
      save(id, d => {
        Object.assign(
          d.views.find(v => v.id === vid),
          x,
        );
      });
  function addProp(at, db, after) {
    const T = V.TYPES;
    openMenu(
      at,
      Object.keys(T)
        .filter(t => t !== 'title')
        .map(t => ({
          label: T[t],
          run: async () => {
            const p = { id: uid(), name: T[t], type: t };
            let n = 2;
            while (P.get(db.id).def.props.some(x => x.name === p.name)) p.name = `${T[t]} ${n++}`;
            if (['select', 'multi'].includes(t)) p.options = [];
            if (t === 'status') p.options = statusOpts();
            if (t === 'button') {
              p.label = '실행';
              p.actions = [];
            }
            if (t === 'formula') p.expr = '';
            await save(db.id, d => {
              const i = after ? d.props.findIndex(x => x.id === after) + 1 : d.props.length;
              d.props.splice(i, 0, p);
            });
            propDlg(db.id, p.id);
          },
        })),
    );
  }
  function propDlg(dbId, pid) {
    const db = P.get(dbId),
      p = copy(db.def.props.find(x => x.id === pid));
    if (!p) return;
    const box = el('div'),
      nm = el('input.field', { id: 'pname', value: p.name }),
      sel = (id, label, opts, v, on) => [
        el('label', { for: id }, label),
        (() => {
          const s = el(
            'select.field',
            { id, onchange: e => on(e.target.value) },
            opts.map(([x, l]) => el('option', { value: x }, l)),
          );
          s.value = v ?? '';
          return s;
        })(),
      ];
    const draw = () => {
      const out = [];
      const dbs = [...P.values()].filter(x => x.kind === 'database' && !TN.gone(x));
      if (p.options)
        out.push(
          el('label', {}, '선택지'),
          ...p.options.map((o, i) =>
            el(
              'div.optrow',
              {},
              el('input.field', { value: o.name, 'aria-label': '선택지 이름', oninput: e => (o.name = e.target.value) }),
              el(
                'select.field',
                {
                  'aria-label': '색',
                  onchange: e => {
                    o.color = e.target.value;
                  },
                },
                COLORS.map(c => el('option', { value: c, selected: c === o.color ? true : null }, CN[c])),
              ),
              p.type === 'status'
                ? el(
                    'select.field',
                    { 'aria-label': '단계', onchange: e => (o.group = e.target.value) },
                    [
                      ['todo', '할 일'],
                      ['doing', '진행'],
                      ['done', '완료'],
                    ].map(([g, l]) => el('option', { value: g, selected: g === o.group ? true : null }, l)),
                  )
                : null,
              el(
                'button.ib',
                {
                  'aria-label': '위로',
                  onclick: () => {
                    if (i) {
                      p.options.splice(i - 1, 0, p.options.splice(i, 1)[0]);
                      draw();
                    }
                  },
                },
                '↑',
              ),
              el(
                'button.ib',
                {
                  'aria-label': '지우기',
                  onclick: () => {
                    p.options.splice(i, 1);
                    draw();
                  },
                },
                ic('x'),
              ),
            ),
          ),
          el(
            'button.btn.quiet',
            {
              onclick: () => {
                p.options.push({
                  id: uid(),
                  name: '새 선택지',
                  color: COLORS[p.options.length % 9],
                  ...(p.type === 'status' ? { group: 'todo' } : {}),
                });
                draw();
              },
            },
            '선택지 추가',
          ),
        );
      if (p.type === 'number')
        out.push(
          ...sel('pfmt', '표시 형식', Object.entries(NF), p.fmt || 'num', v => (p.fmt = v)),
          el(
            'label.chk',
            {},
            el('input', { type: 'checkbox', checked: p.bar ? true : null, onchange: e => (p.bar = e.target.checked) }),
            '막대로 보여 주기',
          ),
        );
      if (isDate(p)) out.push(...sel('pfmt', '표시 형식', [['', '기본'], ...Object.entries(DF)], p.fmt, v => (p.fmt = v)));
      if (p.type === 'uid') {
        out.push(
          el('label', { for: 'ppre' }, '앞에 붙일 글자'),
          el('input.field', { id: 'ppre', value: p.prefix, oninput: e => (p.prefix = e.target.value.trim()) }),
        );
      }
      if (['person', 'relation'].includes(p.type))
        out.push(
          el(
            'label.chk',
            {},
            el('input', { type: 'checkbox', checked: p.one ? true : null, onchange: e => (p.one = e.target.checked) }),
            '하나만 고르기',
          ),
        );
      if (p.type === 'relation') {
        out.push(
          ...sel(
            'prel',
            '연결할 데이터베이스',
            [['', '고르세요'], ...dbs.map(x => [x.id, title(x) + (x.id === dbId ? ' (이 데이터베이스)' : '')])],
            p.db,
            v => {
              p.db = v;
              draw();
            },
          ),
        );
        if (p.db && !p.pair)
          out.push(
            el(
              'label.chk',
              {},
              el('input', { type: 'checkbox', checked: p.two ? true : null, onchange: e => (p.two = e.target.checked) }),
              '상대 데이터베이스에도 속성을 만들어 양쪽에서 연결',
            ),
          );
        if (p.db === dbId)
          out.push(
            el(
              'label.chk',
              {},
              el('input', {
                type: 'checkbox',
                checked: p.sub ? true : null,
                onchange: e => {
                  p.sub = e.target.checked;
                },
              }),
              '하위 항목으로 쓰기 (고른 항목이 이 항목 아래에 보임)',
            ),
            el(
              'label.chk',
              {},
              el('input', {
                type: 'checkbox',
                checked: p.dep ? true : null,
                onchange: e => {
                  p.dep = e.target.checked;
                },
              }),
              '선행 작업으로 쓰기 (타임라인에 선으로 보임)',
            ),
          );
      }
      if (p.type === 'rollup') {
        const rels = db.def.props.filter(x => x.type === 'relation'),
          r = rels.find(x => x.id === p.rel),
          t = r && P.get(r.db)?.def;
        out.push(
          ...sel('prl', '관계형 속성', [['', '고르세요'], ...rels.map(x => [x.id, x.name])], p.rel, v => {
            p.rel = v;
            draw();
          }),
        );
        if (t)
          out.push(
            ...sel(
              'prt',
              '가져올 속성',
              [['', '고르세요'], ...t.props.filter(x => x.type !== 'button').map(x => [x.id, x.name])],
              p.target,
              v => (p.target = v),
            ),
            ...sel('prf', '계산', Object.entries(V.FNS), p.fn || 'show', v => (p.fn = v)),
          );
        if (!rels.length) out.push(el('p.sub', {}, '먼저 관계형 속성을 만들어 주세요.'));
      }
      if (p.type === 'formula') {
        const res = el('p.sub', {}),
          ta = el(
            'textarea.field.mono',
            {
              id: 'pexp',
              rows: 4,
              spellcheck: 'false',
              oninput: () => {
                p.expr = ta.value;
                const r = TN.rows(dbId)[0] || {
                  props: {},
                  at: Date.now(),
                  uat: Date.now(),
                  title: '',
                  by: TN.me.id,
                  uby: TN.me.id,
                  id: 'x',
                  parent: dbId,
                };
                try {
                  V.compile(p.expr || '""');
                  const x = V.raw(r, p, { ...db.def, props: db.def.props.map(y => (y.id === p.id ? p : y)) }, ctx);
                  res.textContent =
                    x instanceof Error ? x.message : `‘${title(r)}’ 결과: ${V.fmt(r, p, db.def, ctx) || '(빈 값)'}`;
                } catch (e) {
                  res.textContent = e.message;
                }
              },
            },
            p.expr,
          ),
          ins = t => {
            ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end');
            ta.focus();
            ta.dispatchEvent(new Event('input'));
          };
        out.push(
          el('label', { for: 'pexp' }, '수식'),
          ta,
          res,
          el(
            'div.chips',
            {},
            db.def.props
              .filter(x => x.id !== p.id && x.type !== 'button')
              .map(x => el('button.chip', { type: 'button', onclick: () => ins(`prop("${x.name}")`) }, x.name)),
          ),
          el(
            'details',
            {},
            el('summary', {}, '함수 목록'),
            el(
              'div.chips',
              {},
              V.FN.map(f => el('button.chip', { type: 'button', onclick: () => ins(f + '(') }, f)),
            ),
          ),
          el('p.sub', {}, '예: if(prop("상태") == "완료", "끝", dateBetween(prop("날짜"), now(), "days") + "일 남음")'),
        );
        setTimeout(() => ta.dispatchEvent(new Event('input')), 0);
      }
      if (p.type === 'button')
        out.push(
          el('label', { for: 'pbl' }, '버튼 이름'),
          el('input.field', { id: 'pbl', value: p.label, oninput: e => (p.label = e.target.value) }),
          el(
            'label.chk',
            {},
            el('input', { type: 'checkbox', checked: p.confirm ? true : null, onchange: e => (p.confirm = e.target.checked) }),
            '누르면 한 번 더 확인',
          ),
          actionsUI((p.actions ||= []), db, draw),
        );
      box.replaceChildren(...out);
    };
    draw();
    dialog(
      V.TYPES[p.type] + ' 속성',
      el('label', { for: 'pname' }, '이름'),
      nm,
      box,
      el(
        'div.acts',
        {},
        p.type !== 'title' ? el('button.btn.quiet', { onclick: () => delProp(dbId, pid) }, '삭제') : null,
        el(
          'button.btn.go',
          {
            onclick: async () => {
              const nn = nm.value.trim() || p.name,
                old = p.name;
              if (db.def.props.some(x => x.id !== pid && x.name === nn)) return toast('같은 이름의 속성이 있어요');
              p.name = nn;
              const two = p.two && p.db && !p.pair;
              delete p.two;
              if (two) {
                p.pair = uid();
                if (p.db === dbId) p.pairNew = true;
              }
              await save(dbId, d => {
                d.props[d.props.findIndex(x => x.id === pid)] = p;
                if (old !== nn)
                  for (const x of d.props) if (x.expr) x.expr = x.expr.replaceAll(`prop("${old}")`, `prop("${nn}")`);
                if (p.pairNew) {
                  delete p.pairNew;
                  d.props.push({ id: p.pair, name: nn + ' (반대쪽)', type: 'relation', db: dbId, pair: pid });
                }
              });
              if (two && p.db !== dbId)
                save(p.db, d => {
                  d.props.push({ id: p.pair, name: title(P.get(dbId)), type: 'relation', db: dbId, pair: pid });
                });
              closeDlg();
            },
          },
          '저장',
        ),
      ),
    );
  }
  async function delProp(dbId, pid) {
    const p = P.get(dbId).def.props.find(x => x.id === pid);
    if (await ask('속성을 삭제할까요?', `‘${p.name}’ 속성과 모든 행의 값이 보이지 않게 됩니다.`, '삭제'))
      save(dbId, d => {
        d.props = d.props.filter(x => x.id !== pid);
        for (const v of d.views) {
          v.sorts = v.sorts?.filter(s => s.p !== pid);
          if (v.group === pid) v.group = null;
        }
      });
  }
  const TYPE_TO = ['text', 'number', 'select', 'multi', 'status', 'date', 'checkbox', 'url', 'email', 'phone', 'place'];
  function convert(db, p, to) {
    const rs = TN.rows(db.id),
      opts = [],
      oid = n => {
        n = n.trim();
        let o = opts.find(x => x.name === n);
        if (!o)
          opts.push((o = { id: uid(), name: n, color: COLORS[opts.length % 9], ...(to === 'status' ? { group: 'todo' } : {}) }));
        return o.id;
      };
    const val = r => {
      const t = V.fmt(r, p, db.def, ctx).trim();
      if (!t) return null;
      if (to === 'number') {
        const n = Number(t.replace(/[^\d.-]/g, ''));
        return Number.isFinite(n) && /\d/.test(t) ? n : null;
      }
      if (to === 'select' || to === 'status') return oid(t.split(',')[0]);
      if (to === 'multi')
        return t
          .split(',')
          .filter(x => x.trim())
          .map(oid);
      if (to === 'checkbox') return /^(✓|true|yes|예|네|1)$/i.test(t) || null;
      if (to === 'date') {
        const d = V.toDate(r.props[p.id]?.s || t.replace(/[./]/g, '-'));
        return d ? { s: V.ymd(d) } : null;
      }
      return t;
    };
    const vs = rs.map(r => [r.id, val(r)]);
    save(db.id, d => {
      const x = d.props.find(y => y.id === p.id);
      x.type = to;
      delete x.fmt;
      if (['select', 'multi', 'status'].includes(to)) x.options = opts.length ? opts : to === 'status' ? statusOpts() : [];
      else delete x.options;
    }).then(() => vs.forEach(([i, v]) => set(i, { props: { [p.id]: v } })));
  }

  /* ---------- 동작 편집 (버튼, 자동화) ---------- */
  const AT = {
    set: '속성 바꾸기',
    add: '행 추가',
    notify: '알림 보내기',
    webhook: '웹훅·슬랙으로 보내기',
    insert: '블록 넣기',
    report: '주간 보고 만들기',
  };
  function valueUI(p, get, put) {
    if (['select', 'status', 'multi'].includes(p.type)) {
      const s = el(
        'select.field',
        { 'aria-label': '값', onchange: e => put(p.type === 'multi' ? [e.target.value] : e.target.value) },
        el('option', { value: '' }, '고르세요'),
        p.options.map(o => el('option', { value: o.id }, o.name)),
      );
      s.value = [].concat(get() ?? '')[0];
      return s;
    }
    if (p.type === 'person') {
      const s = el(
        'select.field',
        { 'aria-label': '값', onchange: e => put(e.target.value) },
        el('option', { value: '$me' }, '누른 사람'),
        TN.members.filter(m => m.active).map(m => el('option', { value: m.id }, m.name)),
      );
      s.value = get() || '$me';
      if (!get()) put('$me');
      return s;
    }
    if (p.type === 'date') {
      const s = el(
        'select.field',
        { 'aria-label': '값', onchange: e => put(e.target.value || null) },
        [
          ['$today', '오늘'],
          ['$now', '지금'],
          ['', '비우기'],
        ].map(([v, l]) => el('option', { value: v }, l)),
      );
      s.value = get() ?? '$today';
      if (get() === undefined) put('$today');
      return s;
    }
    if (p.type === 'checkbox') {
      const s = el(
        'select.field',
        { 'aria-label': '값', onchange: e => put(e.target.value === '1' ? true : null) },
        el('option', { value: '1' }, '체크'),
        el('option', { value: '' }, '해제'),
      );
      s.value = get() === null ? '' : '1';
      if (get() === undefined) put(true);
      return s;
    }
    return el('input.field', {
      'aria-label': '값',
      value: get(),
      type: p.type === 'number' ? 'number' : 'text',
      oninput: e => put(p.type === 'number' ? Number(e.target.value) : e.target.value),
    });
  }
  function actionsUI(list, db, redraw, types = ['set', 'add', 'notify', 'webhook']) {
    const dbs = [...P.values()].filter(x => x.kind === 'database' && !TN.gone(x)),
      S = (label, opts, v, on) => {
        const s = el(
          'select.field',
          {
            'aria-label': label,
            onchange: e => {
              on(e.target.value);
              redraw();
            },
          },
          opts.map(([x, l]) => el('option', { value: x }, l)),
        );
        s.value = v ?? '';
        return s;
      },
      I = (ph, k, a, area) =>
        el(
          area ? 'textarea.field' : 'input.field',
          { placeholder: ph, 'aria-label': ph, rows: 3, value: area ? null : a[k], oninput: e => (a[k] = e.target.value) },
          area ? a[k] : null,
        );
    return el(
      'div.actions',
      {},
      list.map((a, i) =>
        el(
          'div.act',
          {},
          el(
            'div.acth',
            {},
            el('b', {}, `${i + 1}. ${AT[a.type]}`),
            el(
              'button.ib',
              {
                'aria-label': '동작 지우기',
                onclick: () => {
                  list.splice(i, 1);
                  redraw();
                },
              },
              ic('x'),
            ),
          ),
          a.type === 'set'
            ? (() => {
                const ps = (db?.def.props || []).filter(
                    p => !RO.includes(p.type) && !['title', 'button', 'files', 'relation'].includes(p.type),
                  ),
                  p = ps.find(x => x.id === a.prop);
                return [
                  S('속성', [['', '속성 고르기'], ...ps.map(x => [x.id, x.name])], a.prop, v => {
                    a.prop = v;
                    delete a.value;
                  }),
                  p
                    ? valueUI(
                        p,
                        () => a.value,
                        v => (a.value = v),
                      )
                    : null,
                ];
              })()
            : a.type === 'add'
              ? [
                  S('데이터베이스', [['', '데이터베이스 고르기'], ...dbs.map(x => [x.id, title(x)])], a.db, v => {
                    a.db = v;
                    delete a.template;
                  }),
                  I('제목. {날짜} {이름} {제목}을 쓸 수 있어요', 'title', a),
                  a.db
                    ? S(
                        '템플릿',
                        [
                          ['', '템플릿 없음'],
                          ...TN.kids(a.db)
                            .filter(x => x.template)
                            .map(x => [x.id, title(x)]),
                        ],
                        a.template,
                        v => (a.template = v),
                      )
                    : null,
                ]
              : a.type === 'notify'
                ? [
                    S(
                      '받는 사람',
                      [
                        ['$me', '누른 사람'],
                        ...(db?.def.props || [])
                          .filter(p => p.type === 'person')
                          .map(p => ['p:' + p.id, `‘${p.name}’에 있는 사람`]),
                        ...TN.members.filter(m => m.active).map(m => [m.id, m.name]),
                      ],
                      a.prop ? 'p:' + a.prop : a.who,
                      v => {
                        delete a.prop;
                        delete a.who;
                        v.startsWith('p:') ? (a.prop = v.slice(2)) : (a.who = v);
                      },
                    ),
                    I('내용. {제목} {이름} {날짜}', 'text', a),
                  ]
                : a.type === 'report'
                  ? [
                      S(
                        '묶는 방법',
                        [
                          ['kind', '상태별로 묶기'],
                          ['who', '사람별로 묶기'],
                        ],
                        a.by || 'kind',
                        v => (a.by = v),
                      ),
                      S(
                        '알릴 사람',
                        [
                          ['$all', '팀 모두에게 알리기'],
                          ['me', '나에게만 알리기'],
                          ['none', '알리지 않기'],
                        ],
                        a.who || 'me',
                        v => (a.who = v),
                      ),
                      dbs
                        .filter(x => x.def?.props.some(p => p.type === 'status'))
                        .map(x =>
                          el(
                            'label.chk',
                            {},
                            el('input', {
                              type: 'checkbox',
                              checked: (a.dbs ||= [db?.id].filter(Boolean)).includes(x.id) ? true : null,
                              onchange: e => (a.dbs = e.target.checked ? [...a.dbs, x.id] : a.dbs.filter(q => q !== x.id)),
                            }),
                            title(x),
                          ),
                        ),
                    ]
                  : a.type === 'insert'
                    ? [I('넣을 내용. 한 줄에 한 블록. - [ ] 할 일, - 목록, # 제목', 'text', a, true)]
                    : [I('https:// 웹훅 주소 (슬랙 수신 웹훅 가능)', 'url', a), I('보낼 글. {제목} {이름} {날짜}', 'text', a)],
        ),
      ),
      el(
        'button.btn.quiet',
        {
          onclick: e =>
            openMenu(
              e.currentTarget,
              types.map(t => ({
                label: AT[t],
                run: () => {
                  list.push({ type: t, ...(t === 'notify' ? { who: '$me' } : t === 'report' ? { who: '$all' } : {}) });
                  redraw();
                },
              })),
            ),
        },
        ic('plus'),
        '동작 추가',
      ),
    );
  }
  function autoDlg(dbId) {
    const db = P.get(dbId),
      list = copy(db.def.automations || []),
      box = el('div'),
      ps = db.def.props;
    const S = (label, opts, v, on) => {
      const s = el(
        'select.field',
        {
          'aria-label': label,
          onchange: e => {
            on(e.target.value);
            draw();
          },
        },
        opts.map(([x, l]) => el('option', { value: x }, l)),
      );
      s.value = v ?? '';
      return s;
    };
    const draw = () =>
      box.replaceChildren(
        ...list.map((a, i) => {
          for (const q of a.actions || []) if (q.type === 'report') q.dbs ||= [dbId];
          const t = (a.trigger ||= { type: 'added' }),
            p = ps.find(x => x.id === t.prop);
          return el(
            'details.auto',
            { open: a.fresh ? true : null },
            el('summary', {}, a.name || '자동화 ' + (i + 1), a.off ? ' (꺼짐)' : ''),
            el('input.field', {
              'aria-label': '이름',
              placeholder: '이름',
              value: a.name,
              oninput: e => (a.name = e.target.value),
            }),
            el('label', {}, '언제'),
            S(
              '언제',
              [
                ['added', '행이 추가되면'],
                ['edited', '속성이 바뀌면'],
                ['schedule', '정한 때마다 반복'],
              ],
              t.type,
              v => {
                a.trigger = { type: v, ...(v === 'schedule' ? { every: 'day', hour: 9 } : {}) };
              },
            ),
            t.type === 'edited'
              ? [
                  S(
                    '속성',
                    [
                      ['', '아무 속성이나'],
                      ...ps
                        .filter(x => !RO.includes(x.type) && x.type !== 'button' && x.type !== 'title')
                        .map(x => [x.id, x.name]),
                    ],
                    t.prop,
                    v => {
                      t.prop = v || undefined;
                      delete t.to;
                    },
                  ),
                  p?.options
                    ? S(
                        '값',
                        [['', '아무 값이나'], ...p.options.map(o => [o.id, `‘${o.name}’(으)로 바뀌면`])],
                        t.to,
                        v => (t.to = v),
                      )
                    : null,
                ]
              : null,
            t.type === 'schedule'
              ? el(
                  'div.two',
                  {},
                  S(
                    '주기',
                    [
                      ['day', '매일'],
                      ['week', '매주'],
                      ['month', '매월'],
                    ],
                    t.every,
                    v => (t.every = v),
                  ),
                  t.every === 'week'
                    ? S(
                        '요일',
                        [...'일월화수목금토'].map((x, n) => [String(n), x + '요일']),
                        String(t.dow ?? 1),
                        v => (t.dow = +v),
                      )
                    : null,
                  t.every === 'month'
                    ? S(
                        '날짜',
                        Array.from({ length: 28 }, (_, n) => [String(n + 1), `${n + 1}일`]),
                        String(t.dom ?? 1),
                        v => (t.dom = +v),
                      )
                    : null,
                  S(
                    '시각',
                    Array.from({ length: 24 }, (_, n) => [String(n), `${n}시`]),
                    String(t.hour ?? 9),
                    v => (t.hour = +v),
                  ),
                )
              : null,
            t.type === 'schedule'
              ? null
              : el(
                  'details.cond',
                  { open: count(a.when) ? true : null },
                  el('summary', {}, `조건에 맞는 행만${count(a.when) ? ` (${count(a.when)}개)` : ''}`),
                  filterUI(
                    (a.when ||= { all: [] }),
                    ps.filter(x => !['button', 'formula', 'rollup'].includes(x.type)),
                  ),
                ),
            el('label', {}, '무엇을'),
            actionsUI(
              (a.actions ||= []),
              t.type === 'schedule' ? null : db,
              draw,
              t.type === 'schedule' ? ['report', 'add', 'notify', 'webhook'] : undefined,
            ),
            el(
              'div.acts',
              {},
              el(
                'button.btn.quiet',
                {
                  onclick: () => {
                    a.off = !a.off;
                    draw();
                  },
                },
                a.off ? '켜기' : '끄기',
              ),
              el(
                'button.btn.quiet',
                {
                  onclick: () => {
                    list.splice(i, 1);
                    draw();
                  },
                },
                '지우기',
              ),
            ),
          );
        }),
        el(
          'button.btn',
          {
            onclick: () => {
              list.push({ id: uid(), trigger: { type: 'added' }, actions: [], by: TN.me.id, at: Date.now(), fresh: true });
              draw();
            },
          },
          ic('plus'),
          '자동화 추가',
        ),
      );
    draw();
    dialog(
      '자동화',
      el('p.sub', {}, '만든 사람의 권한으로 실행돼요. 자동화가 바꾼 내용은 다른 자동화를 부르지 않습니다.'),
      box,
      el(
        'div.acts',
        {},
        el(
          'button.btn.go',
          {
            onclick: () => {
              for (const a of list) {
                delete a.fresh;
                if (!count(a.when)) delete a.when;
                if (a.trigger.type === 'schedule') a.at ||= Date.now();
              }
              save(dbId, d => {
                d.automations = list;
              });
              closeDlg();
            },
          },
          '저장',
        ),
      ),
    );
  }

  /* ---------- 필터 ---------- */
  // 조건을 고르는 화면. f를 그 자리에서 고친다
  function filterUI(f, ps) {
    const box = el('div');
    const S = (label, opts, val, on) => {
      const s = el(
        'select.field',
        {
          'aria-label': label,
          onchange: e => {
            on(e.target.value);
            draw();
          },
        },
        opts.map(([x, l]) => el('option', { value: x }, l)),
      );
      s.value = val ?? '';
      return s;
    };
    const val = c => {
      const p = ps.find(x => x.id === c.p);
      if (!p || ['empty', 'filled'].includes(c.op)) return null;
      if (p.type === 'checkbox')
        return S(
          '값',
          [
            ['1', '체크됨'],
            ['0', '체크 안 됨'],
          ],
          c.v === false ? '0' : '1',
          x => (c.v = x === '1'),
        );
      if (p.options)
        return S(
          '값',
          [
            ['', '고르세요'],
            ...(p.type === 'status'
              ? [
                  ['~todo', '할 일 단계 전체'],
                  ['~doing', '진행 단계 전체'],
                  ['~done', '완료 단계 전체'],
                ]
              : []),
            ...p.options.map(o => [o.id, o.name]),
          ],
          c.v,
          x => (c.v = x),
        );
      if (['person', 'cby', 'eby'].includes(p.type))
        return S('값', [['', '고르세요'], ['$me', '나'], ...TN.members.map(m => [m.id, m.name])], c.v, x => (c.v = x));
      if (p.type === 'relation')
        return S('값', [['', '고르세요'], ...relTargets(p).map(x => [x.id, title(x)])], c.v, x => (c.v = x));
      if (isDate(p))
        return c.op === 'within'
          ? S('기간', Object.entries(V.RANGE), (c.v ||= 'week'), x => (c.v = x))
          : [
              S(
                '날짜',
                [
                  ['today', '오늘'],
                  ['tomorrow', '내일'],
                  ['yesterday', '어제'],
                  ['x', '정한 날짜'],
                ],
                V.RANGE[c.v] ? c.v : 'x',
                x => (c.v = x === 'x' ? today() : x),
              ),
              V.RANGE[c.v]
                ? null
                : el('input.field', { type: 'date', 'aria-label': '날짜', value: c.v, onchange: e => (c.v = e.target.value) }),
            ];
      return el('input.field', { 'aria-label': '값', value: c.v, oninput: e => (c.v = e.target.value) });
    };
    const node = (g, depth, drop) => {
      const k = g.any ? 'any' : 'all',
        l = g[k];
      return el(
        'div.fgroup',
        {},
        el(
          'div.fh',
          {},
          S(
            '조건 묶는 법',
            [
              ['all', '모두 맞으면'],
              ['any', '하나라도 맞으면'],
            ],
            k,
            x => {
              if (x !== k) {
                g[x] = g[k];
                delete g[k];
              }
            },
          ),
          drop ? el('button.ib', { 'aria-label': '묶음 지우기', onclick: drop }, ic('x')) : null,
        ),
        l.map((c, i) =>
          c.any || c.all
            ? node(c, depth + 1, () => {
                l.splice(i, 1);
                draw();
              })
            : el(
                'div.frow',
                {},
                S(
                  '속성',
                  ps.map(p => [p.id, p.name]),
                  c.p,
                  x => {
                    c.p = x;
                    const t = ps.find(p => p.id === x).type;
                    c.op = V.opsFor(t)[0];
                    delete c.v;
                  },
                ),
                S(
                  '조건',
                  V.opsFor(ps.find(p => p.id === c.p)?.type).map(o => [o, V.OPS[o]]),
                  c.op,
                  x => (c.op = x),
                ),
                val(c),
                el(
                  'button.ib',
                  {
                    'aria-label': '조건 지우기',
                    onclick: () => {
                      l.splice(i, 1);
                      draw();
                    },
                  },
                  ic('x'),
                ),
              ),
        ),
        el(
          'div.chips',
          {},
          el(
            'button.chip',
            {
              onclick: () => {
                const p = ps.find(x => ['status', 'select', 'person'].includes(x.type)) || ps[0];
                l.push({ p: p.id, op: V.opsFor(p.type)[0] });
                draw();
              },
            },
            '+ 조건',
          ),
          depth < 2
            ? el(
                'button.chip',
                {
                  onclick: () => {
                    l.push({ any: [] });
                    draw();
                  },
                },
                '+ 묶음',
              )
            : null,
        ),
      );
    };
    const draw = () => box.replaceChildren(node(f, 0));
    draw();
    return box;
  }
  const mineOf = v => TN.prefs.mf?.[v.id],
    setMine = (v, f) => {
      const m = { ...TN.prefs.mf };
      f ? (m[v.id] = f) : delete m[v.id];
      TN.setPrefs({ mf: m });
    };
  function filterDlg(db, v, only) {
    const can = TN.canEdit(db.id) && !db.settings.locked,
      ps = db.def.props.filter(p => p.type !== 'button');
    let me = only || !can || (!!mineOf(v) && !count(v.filter));
    const show = () => {
      const f = copy((me ? mineOf(v) : v.filter) || { all: [] }),
        put = x => {
          me ? setMine(v, x) : editView(db.id, v.id, { filter: x });
          closeDlg();
        };
      dialog(
        '필터',
        el(
          'div.chips',
          { style: 'margin-top:2px' },
          [
            [false, '모두에게 적용'],
            [true, '나만 보기'],
          ].map(([k, l]) =>
            k === false && !can
              ? null
              : el(
                  'button.chip' + (k === me ? '.on' : ''),
                  {
                    onclick: () => {
                      me = k;
                      show();
                    },
                  },
                  l,
                ),
          ),
        ),
        el(
          'p.sub',
          { style: 'margin:8px 0 0' },
          me ? '내 화면에서만 걸러져요. 다른 팀원에게는 그대로 보입니다.' : '이 보기를 여는 팀원 모두에게 똑같이 걸러져요.',
        ),
        filterUI(f, ps),
        el(
          'div.acts',
          {},
          el('button.btn.quiet', { onclick: () => put(null) }, '모두 지우기'),
          el('button.btn.go', { onclick: () => put((f.all || f.any).length ? f : null) }, '적용'),
        ),
      );
    };
    show();
  }
  const count = f => (!f ? 0 : (f.all || f.any).reduce((n, x) => n + (x.any || x.all ? count(x) : 1), 0));
  function sortDlg(db, v) {
    const l = copy(v.sorts || []),
      box = el('div'),
      ps = db.def.props.filter(p => p.type !== 'button'),
      draw = () =>
        box.replaceChildren(
          ...l.map((s, i) => {
            const a = el(
                'select.field',
                { 'aria-label': '속성', onchange: e => (s.p = e.target.value) },
                ps.map(p => el('option', { value: p.id }, p.name)),
              ),
              b = el(
                'select.field',
                { 'aria-label': '방향', onchange: e => (s.desc = e.target.value === '1') },
                el('option', { value: '' }, '오름차순'),
                el('option', { value: '1' }, '내림차순'),
              );
            a.value = s.p;
            b.value = s.desc ? '1' : '';
            return el(
              'div.frow',
              {},
              a,
              b,
              el(
                'button.ib',
                {
                  'aria-label': '위로',
                  onclick: () => {
                    if (i) {
                      l.splice(i - 1, 0, l.splice(i, 1)[0]);
                      draw();
                    }
                  },
                },
                '↑',
              ),
              el(
                'button.ib',
                {
                  'aria-label': '지우기',
                  onclick: () => {
                    l.splice(i, 1);
                    draw();
                  },
                },
                ic('x'),
              ),
            );
          }),
          el(
            'button.chip',
            {
              onclick: () => {
                l.push({ p: ps[0].id });
                draw();
              },
            },
            '+ 정렬',
          ),
        );
    draw();
    dialog(
      '정렬',
      box,
      el(
        'div.acts',
        {},
        el(
          'button.btn.go',
          {
            onclick: () => {
              editView(db.id, v.id, { sorts: l });
              closeDlg();
            },
          },
          '적용',
        ),
      ),
    );
  }

  /* ---------- 보기 설정 ---------- */
  function viewDlg(db, v) {
    const x = copy(v),
      ps = db.def.props,
      box = el('div'),
      S = (id, label, opts, val, on) => [
        el('label', { for: id }, label),
        (() => {
          const s = el(
            'select.field',
            {
              id,
              onchange: e => {
                on(e.target.value);
                draw();
              },
            },
            opts.map(([a, l]) => el('option', { value: a }, l)),
          );
          s.value = val ?? '';
          return s;
        })(),
      ],
      C = (label, val, on) =>
        el(
          'label.chk',
          {},
          el('input', {
            type: 'checkbox',
            checked: val ? true : null,
            onchange: e => {
              on(e.target.checked);
              draw();
            },
          }),
          label,
        ),
      by = (...t) => ps.filter(p => t.includes(p.type)).map(p => [p.id, p.name]),
      G = by('status', 'select', 'multi', 'person', 'checkbox', 'relation', 'date', 'text', 'formula', 'number', 'cby');
    const draw = () => {
      const t = x.type,
        o = [];
      o.push(
        el('label', { for: 'vn' }, '이름'),
        el('input.field', { id: 'vn', value: x.name, oninput: e => (x.name = e.target.value) }),
        ...S(
          'vt',
          '모양',
          Object.entries(VT).map(([k, n]) => [k, n[0]]),
          t,
          k => {
            const n = newView(k, db.def);
            for (const a in n) if ((!['id', 'name'].includes(a) && x[a] == null) || a === 'type') x[a] = n[a];
            x.type = k;
            if (Object.values(VT).some(y => y[0] === x.name)) x.name = VT[k][0];
          },
        ),
      );
      if (['calendar', 'timeline'].includes(t))
        o.push(...S('vd', '날짜 속성', by('date', 'ctime', 'etime'), x.date, a => (x.date = a)));
      if (t === 'timeline')
        o.push(
          ...S(
            'vz',
            '눈금',
            [
              ['day', '일'],
              ['week', '주'],
              ['month', '월'],
              ['quarter', '분기'],
            ],
            x.zoom || 'week',
            a => (x.zoom = a),
          ),
        );
      if (t === 'calendar')
        o.push(
          ...S(
            'vw',
            '범위',
            [
              ['month', '한 달'],
              ['week', '한 주'],
            ],
            x.range || 'month',
            a => (x.range = a),
          ),
        );
      if (['board', 'table', 'list', 'gallery', 'timeline', 'feed'].includes(t))
        o.push(
          ...S('vg', '그룹', [['', t === 'board' ? '고르세요' : '묶지 않음'], ...G], x.group, a => (x.group = a || null)),
          x.group ? C('빈 그룹 숨기기', x.hideEmpty, a => (x.hideEmpty = a)) : '',
        );
      if (t === 'board' && x.group)
        o.push(...S('vs', '하위 그룹', [['', '없음'], ...G.filter(g => g[0] !== x.group)], x.sub, a => (x.sub = a || null)));
      if (t === 'gallery')
        o.push(
          ...S(
            'vc',
            '카드 그림',
            [['cover', '페이지 커버'], ['', '없음'], ...by('files')],
            x.cover ?? 'cover',
            a => (x.cover = a),
          ),
        );
      if (t === 'chart') {
        const c = (x.chart ||= { kind: 'bar', fn: 'count' }),
          nums = by('number', 'formula', 'rollup');
        o.push(
          ...S(
            'ck',
            '차트',
            [
              ['bar', '세로 막대'],
              ['hbar', '가로 막대'],
              ['line', '선'],
              ['donut', '도넛'],
              ['number', '숫자'],
            ],
            c.kind,
            a => (c.kind = a),
          ),
          ...S(
            'cf',
            '값',
            [
              ['count', '행 개수'],
              ['sum', '합계'],
              ['avg', '평균'],
              ['median', '중앙값'],
              ['min', '최소'],
              ['max', '최대'],
            ],
            c.fn,
            a => (c.fn = a),
          ),
          ...(c.fn !== 'count' ? S('cy', '계산할 속성', [['', '고르세요'], ...nums], c.y, a => (c.y = a)) : []),
          ...(c.kind !== 'number' ? S('cx', '나누는 기준', [['', '고르세요'], ...G, ...by('ctime')], c.x, a => (c.x = a)) : []),
          ...(['bar', 'hbar', 'line'].includes(c.kind)
            ? S(
                'cs',
                '색으로 한 번 더 나누기',
                [['', '안 나눔'], ...by('status', 'select', 'person')],
                c.s,
                a => (c.s = a || null),
              )
            : []),
        );
      }
      if (t === 'dash')
        o.push(
          el('label', {}, '넣을 보기'),
          ...db.def.views
            .filter(y => y.id !== x.id && !['dash', 'form'].includes(y.type))
            .map(y =>
              C(
                `${y.name} (${VT[y.type][0]})`,
                x.widgets?.includes(y.id),
                a => (x.widgets = a ? [...(x.widgets || []), y.id] : x.widgets.filter(z => z !== y.id)),
              ),
            ),
        );
      if (!['chart', 'form', 'dash'].includes(t))
        o.push(
          el('label', {}, '보여 줄 속성'),
          el(
            'div.chips',
            {},
            ps
              .filter(p => p.type !== 'title')
              .map(p =>
                el(
                  'button.chip',
                  {
                    'aria-pressed': String(!shown(x, p)),
                    class: 'chip' + (shown(x, p) ? ' on' : ''),
                    onclick: () => {
                      if (t === 'table')
                        x.hide = shown(x, p) ? [...(x.hide || []), p.id] : (x.hide || []).filter(a => a !== p.id);
                      else {
                        const c = ps.filter(a => a.type !== 'title' && shown(x, a)).map(a => a.id);
                        x.show = shown(x, p) ? c.filter(a => a !== p.id) : [...c, p.id];
                      }
                      draw();
                    },
                  },
                  p.name,
                ),
              ),
          ),
          ...S(
            'vo',
            '페이지 여는 법',
            [
              ['side', '옆에서'],
              ['center', '가운데에서'],
              ['full', '전체 화면'],
            ],
            x.openIn || (['gallery', 'calendar'].includes(t) ? 'center' : 'side'),
            a => (x.openIn = a),
          ),
          ...S(
            'vl',
            '한 번에 보여 줄 개수',
            [
              ['25', '25개'],
              ['50', '50개'],
              ['100', '100개'],
              ['500', '500개'],
            ],
            String(x.limit || 50),
            a => (x.limit = +a),
          ),
        );
      if (t === 'table')
        o.push(
          C('긴 내용 줄바꿈', x.wrap, a => (x.wrap = a)),
          C('이름 열 고정', x.freeze !== false, a => (x.freeze = a)),
          C('행 번호', x.nums, a => (x.nums = a)),
        );
      if (!['chart', 'form', 'dash'].includes(t)) {
        const c = (x.color ||= []);
        o.push(
          el('label', {}, '조건부 색'),
          ...c.map((r, i) => {
            const p = ps.find(a => a.id === r.p),
              mk = (l, opts, val, on) => {
                const s = el(
                  'select.field',
                  {
                    'aria-label': l,
                    onchange: e => {
                      on(e.target.value);
                      draw();
                    },
                  },
                  opts.map(([a, b]) => el('option', { value: a }, b)),
                );
                s.value = val ?? '';
                return s;
              };
            return el(
              'div.frow',
              {},
              mk('속성', by('status', 'select', 'multi', 'checkbox'), r.p, a => {
                r.p = a;
                delete r.v;
              }),
              p?.options ? mk('값', [['', '고르세요'], ...p.options.map(a => [a.id, a.name])], r.v, a => (r.v = a)) : null,
              mk(
                '색',
                COLORS.map(a => [a, CN[a]]),
                r.color,
                a => (r.color = a),
              ),
              el(
                'button.ib',
                {
                  'aria-label': '지우기',
                  onclick: () => {
                    c.splice(i, 1);
                    draw();
                  },
                },
                ic('x'),
              ),
            );
          }),
          by('status', 'select', 'multi', 'checkbox').length
            ? el(
                'button.chip',
                {
                  onclick: () => {
                    c.push({ p: by('status', 'select', 'multi', 'checkbox')[0][0], color: 'yellow' });
                    draw();
                  },
                },
                '+ 색 규칙',
              )
            : '',
        );
      }
      box.replaceChildren(...o.flat().filter(Boolean));
    };
    draw();
    dialog(
      '보기 설정',
      box,
      el(
        'div.acts',
        {},
        db.def.views.length > 1
          ? el(
              'button.btn.quiet',
              {
                onclick: () => {
                  save(db.id, d => {
                    d.views = d.views.filter(a => a.id !== v.id);
                  });
                  closeDlg();
                },
              },
              '보기 삭제',
            )
          : null,
        el(
          'button.btn.quiet',
          {
            onclick: () => {
              save(db.id, d => {
                d.views.push({ ...copy(x), id: uid(), name: x.name + ' 사본' });
              });
              closeDlg();
            },
          },
          '복제',
        ),
        el(
          'button.btn.go',
          {
            onclick: () => {
              x.name = x.name.trim() || VT[x.type][0];
              editView(db.id, v.id, x);
              closeDlg();
            },
          },
          '저장',
        ),
      ),
    );
  }
  const { shown, tint } = V;

  /* ---------- 그룹 ---------- */
  function groups(rows, p, def, v) {
    if (!p) return [{ key: '', rows }];
    const g = new Map(),
      put = (k, label, val, r, node) => {
        if (!g.has(k)) g.set(k, { key: k, label, val, rows: [], node });
        if (r) g.get(k).rows.push(r);
      };
    if (p.options) for (const o of p.options) put(o.id, o.name, p.type === 'multi' ? [o.id] : o.id, null, () => tag(o));
    if (p.type === 'checkbox') {
      put('1', '체크됨', true);
      put('', '체크 안 됨', null);
    }
    for (const r of rows) {
      const a = r.props[p.id];
      if (p.options || ['person', 'relation'].includes(p.type)) {
        const l = [].concat(a ?? []).filter(x => (p.options ? p.options.some(o => o.id === x) : true));
        if (!l.length) put('', p.name + ' 없음', null, r);
        else
          for (const x of l)
            p.type === 'person'
              ? put(x, TN.nameOf(x), [x], r, () => person(x))
              : p.type === 'relation'
                ? put(x, title(P.get(x)), [x], r)
                : put(x, '', x, r);
      } else if (p.type === 'checkbox') put(a ? '1' : '', '', a ? true : null, r);
      else if (isDate(p)) {
        const d = V.raw(r, p, def, ctx);
        d
          ? put(V.ymd(d).slice(0, 7), `${d.getFullYear()}년 ${d.getMonth() + 1}월`, { s: V.ymd(d).slice(0, 7) + '-01' }, r)
          : put('', '날짜 없음', null, r);
      } else {
        const t = V.fmt(r, p, def, ctx);
        t ? put(t, t, RO.includes(p.type) ? undefined : a, r) : put('', p.name + ' 없음', null, r);
      }
    }
    let l = [...g.values()];
    if (isDate(p)) l.sort((a, b) => !a.key - !b.key || (a.key < b.key ? -1 : 1));
    if (v.hideEmpty) l = l.filter(x => x.rows.length);
    return l;
  }
  function move(row, p, from, to) {
    if (!p || RO.includes(p.type)) return;
    if (['multi', 'person', 'relation'].includes(p.type)) {
      const cur = row.props[p.id] || [];
      set(row.id, { props: { [p.id]: [...new Set([...cur.filter(x => x !== from), ...(to.val || [])])] } });
    } else set(row.id, { props: { [p.id]: to.val ?? null } });
  }

  /* ---------- 붙이기 ---------- */
  function mount(host, dbId, o = {}) {
    const st = {
      view: o.view && o.view !== 'new' ? o.view : store('v' + dbId),
      q: '',
      sel: new Set(),
      open: new Set(),
      more: {},
      date: new Date(),
      find: false,
    };
    let off,
      dead = false,
      sig = '',
      busy = false;
    host.classList.add('db');
    function store(k, v) {
      return v === undefined ? TN.store.get(k, null) : TN.store.set(k, v);
    }
    const draw = force => {
      if (dead) return;
      const db = P.get(dbId);
      if (!db || !db.def)
        return host.replaceChildren(
          el('p.sub', {}, db ? '데이터베이스를 여는 중이에요…' : '이 데이터베이스를 볼 수 없어요. 지워졌거나 권한이 없습니다.'),
        );
      if (o.view === 'new' && TN.canEdit(dbId)) {
        o.view = null;
        const v = newView('table', db.def);
        v.name = '연결된 보기';
        save(dbId, d => {
          d.views.push(v);
        });
        st.view = v.id;
        o.onView?.(v.id);
        return;
      }
      const all = TN.rows(dbId),
        s =
          JSON.stringify([
            db.uat,
            db.title,
            db.def,
            st.view,
            st.q,
            [...st.sel],
            st.more,
            [...st.open],
            +st.date,
            st.find,
            all.map(r => [r.id, r.uat, r.ord, r.title, r.icon, r.props]),
            TN.members.length,
            db.settings.locked,
            TN.prefs.mf,
          ]) + relSig(db);
      if (!force && s === sig) return;
      if (busy && host.contains(document.activeElement) && document.activeElement.matches('input[type=search]') && !force) return;
      sig = s;
      const v = db.def.views.find(x => x.id === st.view) || db.def.views[0],
        ed = TN.canEdit(dbId),
        lock = db.settings.locked,
        foc = document.activeElement?.id,
        sc = host.querySelector('.dbbody')?.scrollLeft || 0,
        own = mineOf(v),
        rs = V.query(
          (st.q
            ? all.filter(r =>
                [title(r), ...db.def.props.map(p => (p.type === 'title' ? '' : V.fmt(r, p, db.def, ctx)))]
                  .join(' ')
                  .toLowerCase()
                  .includes(st.q.toLowerCase()),
              )
            : all
          ).filter(r => !own || V.test(own, r, db.def, ctx)),
          v,
          db.def,
          ctx,
        );
      const c = {
        db,
        def: db.def,
        v,
        rows: rs,
        all,
        ed,
        lock,
        st,
        draw,
        open: id => App.openRow(id, v.openIn || (['gallery', 'calendar'].includes(v.type) ? 'center' : 'side')),
        add: (props = {}, extra = {}) => addRow(db, v, props, extra, c),
      };
      host.replaceChildren(
        ...[
          !o.full &&
            el(
              'div.dbt',
              {},
              el(
                'a',
                {
                  href: '#' + dbId,
                  onclick: e => {
                    e.preventDefault();
                    App.go(dbId);
                  },
                },
                icon(db),
                title(db),
              ),
              TN.gone(db) ? el('span.sub', {}, '휴지통에 있음') : null,
            ),
          bar(c, o),
          st.sel.size ? bulk(c) : null,
          count(own)
            ? el(
                'div.mybar',
                {},
                ic('filter'),
                el('span', {}, `나만 보는 필터 ${count(own)}개. ${all.length}개 중 ${rs.length}개가 보여요.`),
                el('button', { onclick: () => filterDlg(db, v, true) }, '고치기'),
                el('button', { onclick: () => setMine(v, null) }, '끄기'),
              )
            : null,
          el('div.dbbody.v-' + v.type, {}, (VIEW[v.type] || VIEW.table)(c)),
        ].filter(Boolean),
      );
      const b = host.querySelector('.dbbody');
      if (b) b.scrollLeft = sc;
      const tb = host.querySelector('.tabs'),
        ac = tb?.querySelector('[aria-selected=true]');
      if (ac && ac.offsetLeft + ac.offsetWidth > tb.offsetLeft + tb.clientWidth)
        tb.scrollLeft = ac.offsetLeft - tb.offsetLeft - 40;
      if (foc) {
        const n = document.getElementById(foc);
        if (n && host.contains(n)) {
          n.focus({ preventScroll: true });
          if (n.setSelectionRange && n.type === 'search') n.setSelectionRange(n.value.length, n.value.length);
        }
      }
    };
    const relSig = db =>
      db.def.props.some(p => ['relation', 'rollup', 'formula'].includes(p.type))
        ? db.def.props
            .filter(p => p.type === 'relation')
            .map(p =>
              TN.rows(p.db)
                .map(r => r.uat)
                .join(),
            )
            .join('|')
        : '';
    function bar(c) {
      const { db, v } = c,
        pick = id => {
          st.view = id;
          store('v' + dbId, id);
          o.onView?.(id);
          st.sel.clear();
          draw(true);
        };
      return el(
        'div.dbbar',
        {},
        el(
          'div.tabs',
          { role: 'tablist' },
          db.def.views.map(x =>
            el(
              'button',
              {
                role: 'tab',
                'aria-selected': String(x.id === v.id),
                onclick: () => pick(x.id),
                ondblclick: () => c.ed && !c.lock && viewDlg(db, x),
              },
              ic(VT[x.type]?.[1] || 'table'),
              x.name,
            ),
          ),
          c.ed && !c.lock
            ? el(
                'button.ib',
                {
                  'aria-label': '보기 추가',
                  onclick: e =>
                    openMenu(
                      e.currentTarget,
                      Object.entries(VT).map(([t, n]) => ({
                        label: n[0],
                        icon: n[1],
                        run: () => {
                          const nv = newView(t, db.def);
                          st.view = nv.id;
                          save(dbId, d => {
                            d.views.push(nv);
                          });
                          store('v' + dbId, nv.id);
                          if (['chart', 'dash'].includes(t))
                            viewDlg({ ...db, def: { ...db.def, views: [...db.def.views, nv] } }, nv);
                        },
                      })),
                    ),
                },
                ic('plus'),
              )
            : null,
        ),
        el(
          'div.dbtools',
          {},
          st.find
            ? el('input.field.srch', {
                type: 'search',
                id: 'dbq-' + dbId,
                value: st.q,
                placeholder: '이 안에서 찾기',
                oninput: e => {
                  st.q = e.target.value;
                  draw(true);
                },
                onblur: () => {
                  if (!st.q) {
                    st.find = false;
                    draw(true);
                  }
                },
              })
            : el(
                'button.ib',
                {
                  'aria-label': '찾기',
                  onclick: () => {
                    st.find = true;
                    draw(true);
                    host.querySelector('.srch').focus();
                  },
                },
                ic('search'),
              ),
          el(
            'button.ib' + (count(v.filter) ? '.on' : ''),
            { 'aria-label': `필터 ${count(v.filter) || ''}`, onclick: () => filterDlg(db, v) },
            ic('filter'),
            count(v.filter) ? el('sup', {}, count(v.filter)) : null,
          ),
          c.ed && !c.lock
            ? [
                el(
                  'button.ib' + (v.sorts?.length ? '.on' : ''),
                  { 'aria-label': '정렬', onclick: () => sortDlg(db, v) },
                  ic('sort'),
                ),
                el(
                  'button.ib' + (db.def.automations?.some(a => !a.off) ? '.on' : ''),
                  { 'aria-label': '자동화', onclick: () => autoDlg(dbId) },
                  ic('bolt'),
                ),
                el('button.ib', { 'aria-label': '보기 설정', onclick: () => viewDlg(db, v) }, ic('gear')),
              ]
            : null,
          el(
            'button.ib',
            {
              'aria-label': '데이터베이스 메뉴',
              onclick: e =>
                openMenu(
                  e.currentTarget,
                  [
                    {
                      label: 'CSV로 내보내기',
                      icon: 'out',
                      run: () => TN.download(title(db) + '.csv', '\uFEFF' + toCSV(db, c.rows)),
                    },
                    c.ed && {
                      label: 'CSV 가져와 합치기',
                      icon: 'in',
                      run: async () => {
                        const [f] = await TN.pickFile('.csv,text/csv');
                        if (f) importCSV(await f.text(), { db: dbId });
                      },
                    },
                    c.ed && !c.lock && { label: '속성 추가', icon: 'plus', run: () => addProp(e.target, db) },
                    c.ed && {
                      label: '템플릿 관리',
                      icon: 'page',
                      run: () => tplMenu(host.querySelector('.newb') || host, db, c),
                    },
                    { label: '보기 링크 복사', icon: 'link', run: () => TN.copyText(`${location.origin}/#${dbId}/${v.id}`) },
                    TN.level(dbId) >= 3 && {
                      label: c.lock ? '잠금 풀기' : '보기와 속성 잠그기',
                      icon: 'lock',
                      run: () => set(dbId, { settings: { ...db.settings, locked: !c.lock } }),
                    },
                  ].filter(Boolean),
                ),
            },
            ic('dots'),
          ),
          c.ed
            ? el(
                'span.split',
                {},
                el('button.btn.go.newb', { onclick: () => c.add() }, '새로 만들기'),
                el('button.btn.go', { 'aria-label': '템플릿', onclick: e => tplMenu(e.currentTarget, db, c) }, ic('down')),
              )
            : null,
        ),
      );
    }
    draw(true);
    off = TN.onChange(() => draw());
    busy = true;
    return () => {
      dead = true;
      off();
    };
  }
  function tplMenu(at, db, c) {
    const t = TN.kids(db.id).filter(x => x.template);
    openMenu(
      at,
      [
        ...t.map(x => ({
          label: title(x) + (db.def.tpl === x.id ? ' (기본)' : ''),
          icon: 'page',
          run: () =>
            openMenu(at, [
              { label: '이 템플릿으로 만들기', icon: 'plus', run: () => c.add({}, { tpl: x.id }) },
              { label: '템플릿 고치기', icon: 'edit', run: () => App.openRow(x.id, 'center') },
              {
                label: db.def.tpl === x.id ? '기본에서 빼기' : '기본으로 쓰기',
                icon: 'star',
                run: () =>
                  save(db.id, d => {
                    d.tpl = d.tpl === x.id ? null : x.id;
                  }),
              },
              { label: '지우기', icon: 'trash', run: () => set(x.id, { trash: Date.now() }) },
            ]),
        })),
        t.length ? '-' : null,
        { label: '빈 페이지', icon: 'page', run: () => c.add({}, { tpl: null }) },
        {
          label: '새 템플릿',
          icon: 'plus',
          run: async () => App.openRow(await create({ parent: db.id, template: true, title: '새 템플릿' }), 'center'),
        },
      ].filter(Boolean),
    );
  }
  async function addRow(db, v, props, x, c) {
    // 필터와 그룹에 맞는 값을 미리 채워, 만든 행이 바로 사라지지 않게 한다
    const p = {};
    for (const f of v.filter?.all || []) {
      const q = db.def.props.find(y => y.id === f.p);
      if (!q || RO.includes(q.type) || f.v == null || f.v === '') continue;
      if (['select', 'status'].includes(q.type) && f.op === 'is' && f.v[0] !== '~') p[q.id] = f.v;
      else if (['multi', 'person', 'relation'].includes(q.type) && f.op === 'has') p[q.id] = [f.v === '$me' ? TN.me.id : f.v];
      else if (q.type === 'checkbox' && f.v) p[q.id] = true;
    }
    const s = db.def.props.find(q => q.type === 'status');
    const tpl = x.tpl === undefined ? P.get(db.def.tpl) : P.get(x.tpl),
      all = { ...(s ? { [s.id]: s.options.find(o => o.group === 'todo')?.id } : {}), ...(tpl?.props || {}), ...p, ...props };
    for (const k in all) if (all[k] == null) delete all[k];
    try {
      const id = await create({
        parent: db.id,
        title: x.title || (tpl ? (title(tpl) === '새 템플릿' ? '' : tpl.title) : ''),
        icon: tpl?.icon ?? null,
        props: all,
        ...(tpl && !TN.gone(tpl) ? { doc: tpl.id } : {}),
      });
      if (!x.quiet) c.open(id);
      return id;
    } catch {}
  }
  function rowMenu(at, row, c) {
    openMenu(at, [
      { label: '열기', icon: 'side', run: () => c.open(row.id) },
      { label: '전체 화면으로 열기', icon: 'full', run: () => App.go(row.id) },
      { label: '링크 복사', icon: 'link', run: () => TN.copyText(`${location.origin}/#${row.id}`) },
      ...(c.ed
        ? [
            '-',
            {
              label: '복제',
              icon: 'copy',
              run: () =>
                create({ parent: row.parent, title: title(row) + ' 사본', icon: row.icon, props: copy(row.props), doc: row.id }),
            },
            {
              label: '선택',
              icon: 'check',
              run: () => {
                c.st.sel.add(row.id);
                c.draw(true);
              },
            },
            { label: '휴지통으로', icon: 'trash', run: () => App.trash(row.id) },
          ]
        : []),
    ]);
  }
  function bulk(c) {
    const ids = [...c.st.sel];
    return el(
      'div.bulk',
      {},
      el('b', {}, `${ids.length}개 선택`),
      el(
        'button.btn.quiet',
        {
          onclick: e => {
            const at = e.currentTarget;
            openMenu(
              at,
              c.def.props
                .filter(p => !RO.includes(p.type) && !['title', 'button', 'files'].includes(p.type))
                .map(p => ({ label: p.name, run: () => editBulk(at, p, c.db, ids) })),
            );
          },
        },
        '속성 바꾸기',
      ),
      el(
        'button.btn.quiet',
        {
          onclick: async () => {
            if (await ask('휴지통으로 옮길까요?', `행 ${ids.length}개를 옮깁니다.`, '옮기기')) {
              ids.forEach(i => set(i, { trash: Date.now() }));
              c.st.sel.clear();
              c.draw(true);
            }
          },
        },
        '휴지통으로',
      ),
      el(
        'button.btn.quiet',
        {
          onclick: () => {
            c.st.sel.clear();
            c.draw(true);
          },
        },
        '선택 풀기',
      ),
    );
  }
  function editBulk(at, p, db, ids) {
    const put = v => ids.forEach(i => set(i, { props: { [p.id]: v } }));
    if (p.options)
      return openMenu(at, [
        ...p.options.map(o => ({ node: tag(o), run: () => put(p.type === 'multi' ? [o.id] : o.id) })),
        '-',
        { label: '비우기', icon: 'x', run: () => put(null) },
      ]);
    if (p.type === 'person')
      return openMenu(at, [
        ...TN.members.filter(m => m.active).map(m => ({ node: person(m.id), run: () => put([m.id]) })),
        '-',
        { label: '비우기', icon: 'x', run: () => put(null) },
      ]);
    if (p.type === 'checkbox')
      return openMenu(at, [
        { label: '체크', run: () => put(true) },
        { label: '해제', run: () => put(null) },
      ]);
    if (p.type === 'date') return datePick(p.name, null, put);
    if (p.type === 'relation')
      return openMenu(
        at,
        relTargets(p)
          .slice(0, 40)
          .map(x => ({ label: title(x), run: () => put([x.id]) })),
      );
    askText(p.name, '값', '', '모두 바꾸기').then(v => {
      if (v !== undefined) put(v === '' ? null : p.type === 'number' ? Number(v) || 0 : v);
    });
  }

  /* ---------- 보기 그리기 ---------- */
  const more = (c, key, total, lim) =>
      total > lim
        ? el(
            'button.btn.quiet.more',
            {
              onclick: () => {
                c.st.more[key] = lim + 100;
                c.draw(true);
              },
            },
            `${total - lim}개 더 보기`,
          )
        : null,
    lim = (c, k) => c.st.more[k] || c.v.limit || 50,
    dnd = { id: null, from: null };
  const card = (c, r, g, x = {}) => {
    const ps = c.def.props
        .filter(p => p.type !== 'title' && shown(c.v, p))
        .map(p => [
          p,
          r.props[p.id] != null || RO.includes(p.type) || p.type === 'button'
            ? cell(r, p, c.def, { small: true, ro: !c.ed })
            : null,
        ])
        .filter(y => y[1] && (y[1].nodeType ? y[1].childNodes.length || y[1].tagName === 'INPUT' : true)),
      cv = x.cover ? coverOf(c, r) : null;
    return el(
      'div.card' + tint(r, c.v, c.def),
      {
        'data-id': r.id,
        tabindex: '0',
        draggable: HOVER && c.ed ? 'true' : null,
        ondragstart: e => {
          dnd.id = r.id;
          dnd.from = g?.key;
          e.dataTransfer.setData('text/plain', r.id);
        },
        onkeydown: e => {
          if (e.key === 'Enter' && e.target === e.currentTarget) c.open(r.id);
        },
        onclick: e => {
          if (!e.target.closest('button,a,input')) c.open(r.id);
        },
      },
      cv,
      el(
        'div.ct',
        {},
        r.icon ? icon(r) : null,
        el('b', {}, title(r)),
        el('button.ib', { 'aria-label': title(r) + ' 메뉴', onclick: e => rowMenu(e.currentTarget, r, c) }, ic('dots')),
      ),
      ps.length
        ? el(
            'div.cp',
            {},
            ps.map(([p, n]) =>
              el(
                'div',
                {
                  title: p.name,
                  onclick: e => {
                    // 휴대폰에서는 카드 어디를 눌러도 열리게 한다
                    if (c.ed && HOVER && !e.target.closest('a,button,input')) {
                      e.stopPropagation();
                      editCell(e.currentTarget, r, p, c.db);
                    }
                  },
                },
                n,
              ),
            ),
          )
        : null,
    );
  };
  const coverOf = (c, r) => {
    const k = c.v.cover ?? 'cover';
    if (!k) return null;
    const u = k === 'cover' ? r.cover : (r.props[k] || []).find(f => /\.(png|jpe?g|gif|webp)$/i.test(f.name));
    return el(
      'div.cv',
      { style: u ? (typeof u === 'string' ? App.coverCss(u) : `background-image:url(/_blob/${u.id})`) : null },
      u ? null : r.snippet || '',
    );
  };
  // 표에서 화살표로 옆 칸, 위아래 칸으로 간다
  const step = e => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!d) return;
    const td = e.currentTarget,
      tr = td.parentNode,
      to = d[0]
        ? (d[0] < 0 ? tr.previousElementSibling : tr.nextElementSibling)?.children[td.cellIndex]
        : tr.children[td.cellIndex + d[1]],
      f = to?.matches('[tabindex]') ? to : to?.querySelector('input:not([type=checkbox])');
    if (!f) return;
    e.preventDefault();
    f.focus();
    f.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const VIEW = {
    table(c) {
      const { v, def } = c,
        ps = def.props.filter(p => p.type === 'title' || shown(v, p)).sort((a, b) => (b.type === 'title') - (a.type === 'title')),
        gp = def.props.find(p => p.id === v.group),
        sub = def.props.find(p => p.sub),
        kidsOf = r => (sub ? (r.props[sub.id] || []).map(i => c.rows.find(x => x.id === i)).filter(Boolean) : []),
        isKid = new Set(sub ? c.rows.flatMap(r => kidsOf(r).map(x => x.id)) : []);
      const phone = TN.PHONE(),
        W = p =>
          p.type === 'title' && phone
            ? 170
            : v.widths?.[p.id] || (p.type === 'title' ? 280 : p.type === 'checkbox' ? 80 : p.type === 'date' ? 190 : 160),
        full = ps.reduce((a, p) => a + W(p), 86),
        tr = (r, i, d) => {
          const ks = kidsOf(r),
            op = c.st.open.has(r.id);
          return [
            el(
              'tr' + tint(r, v, def),
              {
                'data-id': r.id,
                draggable: null,
                ondragover: e => {
                  if (dnd.row && !v.sorts?.length) {
                    e.preventDefault();
                    e.currentTarget.classList.add('up');
                  }
                },
                ondragleave: e => e.currentTarget.classList.remove('up'),
                ondrop: e => {
                  e.currentTarget.classList.remove('up');
                  if (!dnd.row || dnd.row === r.id) return;
                  e.preventDefault();
                  const l = c.rows.filter(x => x.id !== dnd.row),
                    k = l.findIndex(x => x.id === r.id);
                  set(dnd.row, { ord: k ? (l[k - 1].ord + r.ord) / 2 : r.ord - 1 });
                  dnd.row = null;
                },
              },
              el(
                'td.sel',
                {
                  draggable: HOVER && c.ed && !v.sorts?.length ? 'true' : null,
                  ondragstart: e => {
                    dnd.row = r.id;
                    e.dataTransfer.setData('text/plain', r.id);
                  },
                },
                el(
                  'label',
                  {},
                  el('input', {
                    type: 'checkbox',
                    checked: c.st.sel.has(r.id) ? true : null,
                    'aria-label': title(r) + ' 선택',
                    onchange: e => {
                      e.target.checked ? c.st.sel.add(r.id) : c.st.sel.delete(r.id);
                      c.draw(true);
                    },
                  }),
                  v.nums ? el('small', {}, i + 1) : null,
                ),
              ),
              ps.map(p =>
                p.type === 'title'
                  ? el(
                      'td.tt',
                      { style: d ? `padding-left:${d * 20 + 8}px` : null },
                      el(
                        'div',
                        {},
                        sub
                          ? el(
                              'button.tw',
                              {
                                'aria-label': '하위 항목',
                                'aria-expanded': String(op),
                                style: ks.length ? null : 'visibility:hidden',
                                onclick: () => {
                                  op ? c.st.open.delete(r.id) : c.st.open.add(r.id);
                                  c.draw(true);
                                },
                              },
                              ic('chev'),
                            )
                          : null,
                        r.icon ? icon(r) : null,
                        phone ? el('button.tn', { onclick: () => c.open(r.id) }, title(r)) : null,
                        phone
                          ? null
                          : el('input', {
                              id: 't-' + r.id + v.id,
                              value: r.title,
                              placeholder: '제목 없음',
                              readonly: c.ed ? null : true,
                              'aria-label': '이름',
                              onchange: e => set(r.id, { title: e.target.value }),
                              onkeydown: e => {
                                if (e.key === 'Enter' && !e.isComposing) {
                                  e.preventDefault();
                                  e.target.blur();
                                }
                              },
                            }),
                        phone ? null : el('button.opn', { onclick: () => c.open(r.id) }, '열기'),
                        phone
                          ? null
                          : el(
                              'button.ib',
                              { 'aria-label': title(r) + ' 메뉴', onclick: e => rowMenu(e.currentTarget, r, c) },
                              ic('dots'),
                            ),
                      ),
                    )
                  : el(
                      'td' + (v.wrap ? '.wrap' : '') + (['number'].includes(p.type) ? '.num' : ''),
                      {
                        tabindex: c.ed ? '0' : null,
                        onkeydown: e => {
                          if (e.target === e.currentTarget) step(e);
                          if (e.key === 'Enter' && e.target === e.currentTarget && c.ed) {
                            e.preventDefault();
                            editCell(e.currentTarget, r, p, c.db);
                          }
                        },
                        onclick: e => {
                          if (c.ed && !e.target.closest('a,button,input')) editCell(e.currentTarget, r, p, c.db);
                        },
                      },
                      el('div', {}, cell(r, p, def, { ro: !c.ed })),
                    ),
              ),
              el('td'),
            ),
            ...(op ? ks.flatMap((k, j) => tr(k, j, d + 1)) : []),
          ];
        };
      const head = el(
        'thead',
        {},
        el(
          'tr',
          {},
          el(
            'th.sel',
            {},
            el('input', {
              type: 'checkbox',
              'aria-label': '모두 선택',
              checked: c.rows.length && c.st.sel.size === c.rows.length ? true : null,
              onchange: e => {
                c.st.sel = new Set(e.target.checked ? c.rows.map(r => r.id) : []);
                c.draw(true);
              },
            }),
          ),
          ps.map(p =>
            el(
              'th',
              {
                style: `width:${W(p)}px`,
                draggable: HOVER && c.ed && !c.lock && p.type !== 'title' ? 'true' : null,
                ondragstart: e => {
                  dnd.col = p.id;
                  e.dataTransfer.setData('text/plain', p.id);
                },
                ondragover: e => {
                  if (dnd.col) e.preventDefault();
                },
                ondrop: e => {
                  if (!dnd.col || dnd.col === p.id) return;
                  e.preventDefault();
                  const k = dnd.col;
                  dnd.col = null;
                  save(c.db.id, d => {
                    const a = d.props.splice(
                      d.props.findIndex(x => x.id === k),
                      1,
                    )[0];
                    d.props.splice(d.props.findIndex(x => x.id === p.id) + (p.type === 'title' ? 1 : 0), 0, a);
                  });
                },
              },
              el('button', { onclick: e => c.ed && !c.lock && colMenu(e.currentTarget, p, c) }, p.name),
              c.ed && !c.lock
                ? el('i.rs', {
                    onpointerdown: e => {
                      e.preventDefault();
                      const x = e.clientX,
                        th = e.target.parentNode,
                        w = th.offsetWidth,
                        mv = a => (th.style.width = Math.max(70, w + a.clientX - x) + 'px'),
                        up = () => {
                          removeEventListener('pointermove', mv);
                          removeEventListener('pointerup', up);
                          editView(c.db.id, v.id, { widths: { ...v.widths, [p.id]: th.offsetWidth } });
                        };
                      addEventListener('pointermove', mv);
                      addEventListener('pointerup', up);
                    },
                  })
                : null,
            ),
          ),
          el(
            'th.addp',
            {},
            c.ed && !c.lock
              ? el('button.ib', { 'aria-label': '속성 추가', onclick: e => addProp(e.currentTarget, c.db) }, ic('plus'))
              : null,
          ),
        ),
      );
      const calc = rs =>
        el(
          'tr.calc',
          {},
          el('td.sel'),
          ps.map(p => {
            const f = v.calc?.[p.id],
              x = f
                ? V.agg(
                    f,
                    rs.map(r => V.raw(r, p, def, ctx)),
                    p,
                  )
                : null;
            return el(
              'td',
              {},
              el(
                'button',
                {
                  onclick: e =>
                    c.ed &&
                    openMenu(e.currentTarget, [
                      { label: '계산 안 함', run: () => editView(c.db.id, v.id, { calc: { ...v.calc, [p.id]: undefined } }) },
                      ...Object.entries(V.FNS)
                        .filter(
                          ([k]) =>
                            k !== 'show' &&
                            (!['sum', 'avg', 'median', 'min', 'max', 'range'].includes(k) ||
                              ['number', 'formula', 'rollup'].includes(p.type)) &&
                            (!['checked', 'pchecked'].includes(k) || ['checkbox', 'status'].includes(p.type)) &&
                            (!['earliest', 'latest'].includes(k) || isDate(p)),
                        )
                        .map(([k, l]) => ({
                          label: l,
                          on: f === k,
                          run: () => editView(c.db.id, v.id, { calc: { ...v.calc, [p.id]: k } }),
                        })),
                    ]),
                },
                f
                  ? [
                      el('small', {}, V.FNS[f]),
                      ' ',
                      x instanceof Date
                        ? V.fday(V.ymd(x))
                        : typeof x === 'number'
                          ? V.fnum(x, ['count', 'values', 'unique', 'empty', 'filled', 'checked'].includes(f) ? 'num' : p.fmt)
                          : (x ?? '-'),
                    ]
                  : el('small.ghost', {}, '계산'),
              ),
            );
          }),
          el('td'),
        );
      const body = (rs, key, g) => {
          const tops = rs.filter(r => !isKid.has(r.id)),
            n = lim(c, key);
          return el(
            'div.tw' + (v.freeze !== false ? '.frz' : ''),
            {},
            el(
              'table.dbtable',
              { style: `width:${full}px` },
              key === '' ? head : theadCopy(),
              el(
                'tbody',
                {},
                tops.slice(0, n).flatMap((r, i) => tr(r, i, 0)),
                c.ed
                  ? el(
                      'tr.addr',
                      {},
                      el(
                        'td',
                        { colspan: ps.length + 2 },
                        el(
                          'button',
                          {
                            onclick: async () => {
                              const id = await c.add(g ? { [gp.id]: g.val } : {}, phone ? {} : { quiet: true });
                              if (!phone) setTimeout(() => document.getElementById('t-' + id + v.id)?.focus(), 60);
                            },
                          },
                          ic('plus'),
                          '새 행',
                        ),
                      ),
                    )
                  : null,
              ),
              el('tfoot', {}, calc(rs)),
            ),
            more(c, key, tops.length, n),
          );
        },
        theadCopy = () =>
          el(
            'thead',
            {},
            el(
              'tr',
              {},
              el('th.sel'),
              ps.map(p =>
                el(
                  'th',
                  { style: `width:${W(p)}px` },
                  el('button', { onclick: e => c.ed && !c.lock && colMenu(e.currentTarget, p, c) }, p.name),
                ),
              ),
              el('th.addp'),
            ),
          );
      return gp ? groups(c.rows, gp, def, v).map(g => fold(c, g, () => body(g.rows, 'g' + g.key, g))) : body(c.rows, '');
    },
    board(c) {
      const { v, def } = c,
        gp = def.props.find(p => p.id === v.group),
        sp = def.props.find(p => p.id === v.sub);
      if (!gp)
        return el(
          'div.empty',
          {},
          el('h2', {}, '무엇으로 나눌지 정해 주세요'),
          el('p', {}, '상태, 선택, 사람 같은 속성으로 칸을 나눌 수 있어요.'),
          el('div.acts', {}, el('button.btn.go', { onclick: () => viewDlg(c.db, v) }, '보기 설정')),
        );
      const cols = rs =>
        el(
          'div.board',
          {},
          groups(rs, gp, def, v).map(g => {
            const n = lim(c, g.key);
            return el(
              'div.col.bg-' + (gp.options?.find(o => o.id === g.key)?.color || 'gray'),
              {
                ondragover: e => {
                  if (dnd.id) {
                    e.preventDefault();
                    e.currentTarget.classList.add('over');
                  }
                },
                ondragleave: e => {
                  if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('over');
                },
                ondrop: e => {
                  e.preventDefault();
                  e.currentTarget.classList.remove('over');
                  const r = P.get(dnd.id);
                  if (!r) return;
                  if (dnd.from !== g.key) move(r, gp, dnd.from, g);
                  const over = e.target.closest('.card');
                  if (over && over.dataset.id !== r.id && !v.sorts?.length) {
                    const l = g.rows.filter(x => x.id !== r.id),
                      k = l.findIndex(x => x.id === over.dataset.id);
                    set(r.id, { ord: k > 0 ? (l[k - 1].ord + l[k].ord) / 2 : l[0].ord - 1 });
                  }
                  dnd.id = null;
                },
              },
              el(
                'h3',
                {},
                g.node ? g.node() : g.label,
                el('span', {}, g.rows.length),
                c.ed && !RO.includes(gp.type)
                  ? el(
                      'button.ib',
                      { 'aria-label': (g.label || '') + '에 추가', onclick: () => c.add({ [gp.id]: g.val }) },
                      ic('plus'),
                    )
                  : null,
              ),
              g.rows.slice(0, n).map(r => card(c, r, g)),
              more(c, g.key, g.rows.length, n),
            );
          }),
          c.ed && !c.lock && gp.options
            ? el(
                'button.btn.quiet.addcol',
                {
                  onclick: async () => {
                    const n = await askText('칸 추가', gp.name, '', '추가');
                    if (n)
                      editProp(c.db.id, gp.id, {
                        options: [
                          ...gp.options,
                          {
                            id: uid(),
                            name: n,
                            color: COLORS[gp.options.length % 9],
                            ...(gp.type === 'status' ? { group: 'doing' } : {}),
                          },
                        ],
                      });
                  },
                },
                ic('plus'),
                '칸',
              )
            : null,
        );
      return sp ? groups(c.rows, sp, def, v).map(g => fold(c, g, () => cols(g.rows))) : cols(c.rows);
    },
    list(c) {
      const gp = c.def.props.find(p => p.id === c.v.group),
        f = (rs, k) => {
          const n = lim(c, k);
          return el(
            'div',
            {},
            rs.slice(0, n).map(r =>
              el(
                'div.lrow' + tint(r, c.v, c.def),
                {
                  tabindex: '0',
                  onkeydown: e => {
                    if (e.key === 'Enter') c.open(r.id);
                  },
                  onclick: e => {
                    if (!e.target.closest('a,button,input')) c.open(r.id);
                  },
                },
                icon(r),
                el('b', {}, title(r)),
                el(
                  'span.cp',
                  {},
                  c.def.props
                    .filter(p => p.type !== 'title' && shown(c.v, p))
                    .map(p => el('span', {}, cell(r, p, c.def, { small: true, ro: !c.ed }))),
                ),
                el('button.ib', { 'aria-label': title(r) + ' 메뉴', onclick: e => rowMenu(e.currentTarget, r, c) }, ic('dots')),
              ),
            ),
            more(c, k, rs.length, n),
            c.ed ? el('button.addl', { onclick: () => c.add() }, ic('plus'), '새로 만들기') : null,
          );
        };
      return gp ? groups(c.rows, gp, c.def, c.v).map(g => fold(c, g, () => f(g.rows, g.key))) : f(c.rows, '');
    },
    gallery(c) {
      const gp = c.def.props.find(p => p.id === c.v.group),
        // 그림도 글도 없는 카드뿐이면 빈 회색 칸을 두지 않는다
        pics = c.rows.some(r => r.snippet || ((c.v.cover ?? 'cover') === 'cover' ? r.cover : r.props[c.v.cover]?.length)),
        f = (rs, k) => {
          const n = lim(c, k);
          return [
            el(
              'div.gallery',
              {},
              rs.slice(0, n).map(r => card(c, r, null, { cover: pics })),
              c.ed ? el('button.gadd', { onclick: () => c.add() }, ic('plus'), '새로 만들기') : null,
            ),
            more(c, k, rs.length, n),
          ];
        };
      return gp ? groups(c.rows, gp, c.def, c.v).map(g => fold(c, g, () => f(g.rows, g.key))) : f(c.rows, '');
    },
    calendar(c) {
      const p = c.def.props.find(x => x.id === c.v.date);
      if (!p) return need(c, '날짜');
      const wk = c.v.range === 'week',
        d0 = c.st.date,
        first = wk ? d0 : new Date(d0.getFullYear(), d0.getMonth(), 1),
        s = V.add(first, -first.getDay(), 'd');
      s.setHours(0, 0, 0, 0);
      const n = wk ? 7 : Math.ceil((first.getDay() + new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate()) / 7) * 7,
        step = k => {
          c.st.date = k ? (wk ? V.add(d0, k * 7, 'd') : new Date(d0.getFullYear(), d0.getMonth() + k, 1)) : new Date();
          c.draw(true);
        },
        by = new Map();
      for (const r of c.rows) {
        const a = V.raw(r, p, c.def, ctx);
        if (!(a instanceof Date)) continue;
        const e = r.props[p.id]?.e ? V.toDate(r.props[p.id].e) : a;
        for (let x = V.toDate(V.ymd(a)), i = 0; x <= e && i < 120; x = V.add(x, 1, 'd'), i++) {
          const k = V.ymd(x);
          by.has(k) ? by.get(k).push(r) : by.set(k, [r]);
        }
      }
      const phone = TN.PHONE() && !wk,
        cur =
          phone &&
          (c.st.day && c.st.day.slice(0, 7) === V.ymd(d0).slice(0, 7)
            ? c.st.day
            : V.ymd(d0).slice(0, 7) === today().slice(0, 7)
              ? today()
              : V.ymd(first));
      return [
        el(
          'div.calh',
          {},
          el('h3', {}, `${d0.getFullYear()}년 ${d0.getMonth() + 1}월`),
          el('button.btn.quiet', { onclick: () => step(0) }, '오늘'),
          el('button.ib', { 'aria-label': '이전', onclick: () => step(-1) }, '‹'),
          el('button.ib', { 'aria-label': '다음', onclick: () => step(1) }, '›'),
        ),
        el(
          'div.cal' + (wk ? '.wk' : ''),
          {},
          [...'일월화수목금토'].map(x => el('b', {}, x)),
          Array.from({ length: n }, (_, i) => {
            const d = V.add(s, i, 'd'),
              k = V.ymd(d),
              l = by.get(k) || [],
              mx = wk ? 40 : 4;
            return el(
              'div.day' +
                (d.getMonth() !== d0.getMonth() && !wk ? '.dim' : '') +
                (k === today() ? '.now' : '') +
                (k === cur ? '.cur' : ''),
              {
                onclick: () => {
                  if (!phone) return;
                  c.st.day = k;
                  if (d.getMonth() !== d0.getMonth()) c.st.date = d;
                  c.draw(true);
                },
                ondragover: e => dnd.id && p.type === 'date' && e.preventDefault(),
                ondrop: e => {
                  const r = P.get(dnd.id),
                    v = r?.props[p.id];
                  dnd.id = null;
                  if (!r || p.type !== 'date') return;
                  e.preventDefault();
                  const t = v?.t ? v.s.slice(10) : '',
                    dl = v?.e ? Math.round((V.toDate(v.e.slice(0, 10)) - V.toDate(v.s.slice(0, 10))) / 864e5) : 0;
                  set(r.id, {
                    props: {
                      [p.id]: {
                        ...(v || {}),
                        s: k + t,
                        ...(v?.e ? { e: V.ymd(V.add(d, dl, 'd')) + (v.t ? v.e.slice(10) : '') } : {}),
                      },
                    },
                  });
                },
              },
              el(
                'div.dn',
                {},
                el('span', {}, d.getDate()),
                c.ed && p.type === 'date' && !phone
                  ? el(
                      'button.ib',
                      { 'aria-label': `${V.fday(k)}에 추가`, onclick: () => c.add({ [p.id]: { s: k } }) },
                      ic('plus'),
                    )
                  : null,
              ),
              phone
                ? el(
                    'span.dots',
                    {},
                    l.slice(0, 4).map(r => el('i' + (tint(r, c.v, c.def) || V.hue(r, c.def) || ' bg-main').replace(' ', '.'))),
                  )
                : null,
              phone
                ? null
                : l.slice(0, mx).map(r =>
                    el(
                      'button.ev' + (tint(r, c.v, c.def) || V.hue(r, c.def) || ' bg-main'),
                      {
                        draggable: HOVER && c.ed ? 'true' : null,
                        ondragstart: e => {
                          dnd.id = r.id;
                          e.dataTransfer.setData('text/plain', r.id);
                        },
                        onclick: () => c.open(r.id),
                      },
                      r.props[p.id]?.t && V.ymd(V.toDate(r.props[p.id].s)) === k
                        ? el('small', {}, r.props[p.id].s.slice(11, 16))
                        : null,
                      title(r),
                    ),
                  ),
              l.length > mx && !phone
                ? el(
                    'button.evm',
                    {
                      onclick: e =>
                        openMenu(
                          e.currentTarget,
                          l.map(r => ({ label: title(r), icon: 'page', run: () => c.open(r.id) })),
                        ),
                    },
                    `+${l.length - mx}`,
                  )
                : null,
            );
          }),
        ),
        phone
          ? el(
              'div.dayl',
              {},
              el('h4', {}, V.fday(cur, 'full')),
              (by.get(cur) || []).map(r =>
                el(
                  'button.dli',
                  { onclick: () => c.open(r.id) },
                  el('i' + (tint(r, c.v, c.def) || V.hue(r, c.def) || ' bg-main').replace(' ', '.')),
                  el('b', {}, title(r)),
                  V.stateOf(r, c.def) ? tag(V.stateOf(r, c.def)) : null,
                ),
              ),
              (by.get(cur) || []).length ? null : el('p.sub', {}, '이날은 비어 있어요.'),
              c.ed && p.type === 'date'
                ? el('button.addl', { onclick: () => c.add({ [p.id]: { s: cur } }) }, ic('plus'), '이날에 추가')
                : null,
            )
          : null,
      ];
    },
    timeline(c) {
      const p = c.def.props.find(x => x.id === c.v.date);
      if (!p) return need(c, '날짜');
      const z = c.v.zoom || 'week',
        px = { day: 44, week: 18, month: 7, quarter: 3 }[z],
        back = { day: 7, week: 21, month: 62, quarter: 120 }[z],
        span = { day: 45, week: 120, month: 300, quarter: 760 }[z],
        d0 = V.add(V.toDate(V.ymd(c.st.date)), -back, 'd'),
        at = d => Math.round((V.toDate(V.ymd(d)) - d0) / 864e5),
        dep = c.def.props.find(x => x.dep),
        gp = c.def.props.find(x => x.id === c.v.group),
        line = r => {
          const a = V.raw(r, p, c.def, ctx);
          if (!(a instanceof Date)) return null;
          const e = r.props[p.id]?.e ? V.toDate(r.props[p.id].e) : a;
          return [at(a), at(e) - at(a) + 1];
        };
      const heads = [];
      for (let i = 0; i < span; i++) {
        const d = V.add(d0, i, 'd');
        if (z === 'day' || (z === 'week' && d.getDay() === 1) || ((z === 'month' || z === 'quarter') && d.getDate() === 1))
          heads.push(
            el(
              'span',
              { style: `left:${i * px}px` },
              z === 'day'
                ? (d.getDate() === 1 || !i ? `${d.getMonth() + 1}/` : '') + d.getDate()
                : z === 'week'
                  ? `${d.getMonth() + 1}/${d.getDate()}`
                  : `${d.getMonth() ? '' : d.getFullYear() + '. '}${d.getMonth() + 1}월`,
            ),
          );
      }
      const drag = (e, r, mode) => {
        if (!c.ed || p.type !== 'date' || e.button) return;
        e.preventDefault();
        e.stopPropagation();
        const b = e.target.closest('.bar'),
          x0 = e.clientX,
          L0 = b.offsetLeft,
          W0 = b.offsetWidth;
        let dd = 0,
          moved = false;
        const mv = a => {
            dd = Math.round((a.clientX - x0) / px);
            if (dd) moved = true;
            if (mode === 'm') b.style.left = L0 + dd * px + 'px';
            else b.style.width = Math.max(px, W0 + dd * px) + 'px';
          },
          up = () => {
            removeEventListener('pointermove', mv);
            removeEventListener('pointerup', up);
            if (!moved) return mode === 'm' && c.open(r.id);
            const v = r.props[p.id],
              sh = s => V.ymd(V.add(s.slice(0, 10), dd, 'd')) + s.slice(10);
            let n = { ...v };
            if (mode === 'm') {
              n.s = sh(v.s);
              if (v.e) n.e = sh(v.e);
            } else {
              n.e = sh(v.e || v.s);
              if (n.e <= n.s) delete n.e;
            }
            set(r.id, { props: { [p.id]: n } });
          };
        addEventListener('pointermove', mv);
        addEventListener('pointerup', up);
      };
      const list = [],
        body = [];
      let y = 0;
      for (const g of gp ? groups(c.rows, gp, c.def, c.v) : [{ rows: c.rows }]) {
        if (gp) {
          list.push(el('div.tlg', {}, g.node ? g.node() : g.label));
          y++;
        }
        for (const r of g.rows.slice(0, lim(c, 't'))) {
          const l = line(r);
          list.push(el('button', { onclick: () => c.open(r.id) }, r.icon ? icon(r) : null, title(r)));
          body.push(
            l
              ? el(
                  'div.bar' + (tint(r, c.v, c.def) || V.hue(r, c.def) || ' bg-main'),
                  {
                    'data-r': r.id,
                    style: `left:${l[0] * px}px;width:${Math.max(px, l[1] * px - 2)}px;top:${y * 38 + 4}px`,
                    onpointerdown: e => drag(e, r, 'm'),
                  },
                  el('span', {}, title(r)),
                  c.ed && p.type === 'date' ? el('i', { onpointerdown: e => drag(e, r, 'e') }) : null,
                )
              : c.ed && p.type === 'date'
                ? el(
                    'button.nobar',
                    {
                      style: `top:${y * 38 + 4}px;left:${at(c.st.date) * px}px`,
                      onclick: () => set(r.id, { props: { [p.id]: { s: V.ymd(c.st.date) } } }),
                    },
                    '날짜 정하기',
                  )
                : '',
          );
          r._y = y;
          y++;
        }
      }
      let svg = null;
      if (dep) {
        const N = 'http://www.w3.org/2000/svg';
        svg = document.createElementNS(N, 'svg');
        svg.setAttribute('width', span * px);
        svg.setAttribute('height', y * 38);
        for (const r of c.rows)
          for (const i of r.props[dep.id] || []) {
            const a = c.rows.find(x => x.id === i),
              la = a && line(a),
              lb = line(r);
            if (!la || !lb) continue;
            const x1 = (la[0] + la[1]) * px,
              y1 = a._y * 38 + 19,
              x2 = lb[0] * px,
              y2 = r._y * 38 + 19,
              m = document.createElementNS(N, 'path');
            m.setAttribute('d', `M${x1} ${y1}h8V${y2 > y1 ? y2 - 19 : y2 + 19}H${x2 - 8}V${y2}h8`);
            m.setAttribute('class', 'dep' + (lb[0] < la[0] + la[1] ? ' bad' : ''));
            svg.append(m);
          }
      }
      const step = k => {
        c.st.date = k ? V.add(c.st.date, k * back, 'd') : new Date();
        c.st.tls = null;
        c.draw(true);
      };
      // 처음에는 오늘이 보이게, 다시 그릴 때는 보던 자리 그대로
      const place = n => {
        requestAnimationFrame(() => {
          n.scrollLeft = c.st.tls ?? Math.max(0, at(new Date()) * px - n.clientWidth * 0.3);
          n.addEventListener('scroll', () => (c.st.tls = n.scrollLeft), { passive: true });
        });
        return n;
      };
      return [
        el(
          'div.calh',
          {},
          el('h3', {}, `${c.st.date.getFullYear()}년 ${c.st.date.getMonth() + 1}월`),
          el('button.btn.quiet', { onclick: () => step(0) }, '오늘'),
          el('button.ib', { 'aria-label': '이전', onclick: () => step(-1) }, '‹'),
          el('button.ib', { 'aria-label': '다음', onclick: () => step(1) }, '›'),
        ),
        el(
          'div.tl',
          {},
          el('div.tll', {}, el('div.tlh'), list),
          place(
            el(
              'div.tlr',
              {},
              el('div.tlh', { style: `width:${span * px}px` }, heads),
              el(
                'div.tlb',
                {
                  style: `width:${span * px}px;height:${Math.max(1, y) * 38}px;background-size:${px * (z === 'day' ? 1 : 7)}px 38px`,
                },
                el('u', { style: `left:${at(new Date()) * px}px` }),
                svg,
                body,
              ),
            ),
          ),
        ),
        c.ed ? el('button.addl', { onclick: () => c.add({ [p.id]: { s: today() } }) }, ic('plus'), '새로 만들기') : null,
      ];
    },
    feed(c) {
      const n = lim(c, '');
      return el(
        'div.feed',
        {},
        [...c.rows]
          .sort(c.v.sorts?.length ? () => 0 : (a, b) => b.at - a.at)
          .slice(0, n)
          .map(r =>
            el(
              'article',
              {
                onclick: e => {
                  if (!e.target.closest('a,button,input')) c.open(r.id);
                },
              },
              el('div.m', {}, person(r.by), el('span', {}, TN.rel(r.at))),
              el('h3', {}, r.icon ? icon(r) : null, title(r)),
              el(
                'div.cp',
                {},
                c.def.props
                  .filter(p => p.type !== 'title' && shown(c.v, p))
                  .map(p => el('span', {}, cell(r, p, c.def, { small: true, ro: !c.ed }))),
              ),
              r.snippet ? el('p', {}, r.snippet) : null,
            ),
          ),
        more(c, '', c.rows.length, n),
        c.rows.length ? null : el('p.sub', {}, '아직 글이 없어요.'),
      );
    },
    chart(c) {
      return Charts.draw(c, () => viewDlg(c.db, c.v));
    },
    dash(c) {
      const ws = (c.v.widgets || []).map(i => c.def.views.find(x => x.id === i)).filter(Boolean);
      const W = w => ['table', 'timeline', 'calendar', 'board'].includes(w.type),
        one = ws.filter(w => !W(w)).length === 1;
      return ws.length
        ? el(
            'div.dash',
            {},
            ws.map(w => {
              const rs = V.query(c.all, w, c.def, ctx);
              return el(
                'section' + (W(w) || one ? '.wide' : ''),
                {},
                el('h3', {}, w.name),
                el('div.dbbody.v-' + w.type, {}, VIEW[w.type]({ ...c, v: w, rows: rs, st: { ...c.st, more: {} } })),
              );
            }),
          )
        : el(
            'div.empty',
            {},
            el('h2', {}, '보기를 골라 대시보드를 만드세요'),
            el('p', {}, '차트, 표, 보드 같은 다른 보기를 한 화면에 모아요.'),
            el('div.acts', {}, el('button.btn.go', { onclick: () => viewDlg(c.db, c.v) }, '보기 고르기')),
          );
    },
    form(c) {
      const { db, v } = c,
        x = copy(v),
        qs = (x.questions ||= c.def.props.filter(p => FORMQ.includes(p.type)).map(p => ({ p: p.id, req: p.type === 'title' }))),
        url = `${location.origin}/f/${db.id}/${v.key}`,
        sv = () => editView(db.id, v.id, x),
        inp = (ph, k, o, area) =>
          el(
            area ? 'textarea.field' : 'input.field',
            {
              placeholder: ph,
              'aria-label': ph,
              rows: 2,
              value: area ? null : o[k],
              onchange: e => {
                o[k] = e.target.value;
                sv();
              },
            },
            area ? o[k] : null,
          );
      for (const p of c.def.props) if (FORMQ.includes(p.type) && !qs.some(q => q.p === p.id)) qs.push({ p: p.id, off: true });
      return el(
        'div.formb',
        {},
        el(
          'div.note',
          {},
          el(
            'label.chk',
            {},
            el('input', {
              type: 'checkbox',
              checked: v.open ? true : null,
              disabled: c.ed ? null : true,
              onchange: e => {
                x.open = e.target.checked;
                sv();
              },
            }),
            '링크를 아는 누구나 로그인 없이 응답 받기',
          ),
          v.open
            ? el(
                'div.copy',
                {},
                el('input.field', { readonly: true, value: url, 'aria-label': '양식 링크' }),
                el('button.btn', { onclick: () => TN.copyText(url) }, '복사'),
                el('a.btn', { href: url, target: '_blank' }, '보기'),
              )
            : null,
        ),
        inp('양식 제목', 'title', x),
        inp('설명', 'desc', x, true),
        qs.map((q, i) => {
          const p = c.def.props.find(y => y.id === q.p);
          if (!p) return null;
          const cond = qs
            .slice(0, i)
            .map(y => c.def.props.find(z => z.id === y.p))
            .filter(z => z?.options);
          return el(
            'div.act' + (q.off ? '.off' : ''),
            {},
            el(
              'div.acth',
              {},
              el('b', {}, p.name),
              el('small.sub', {}, V.TYPES[p.type]),
              el(
                'button.ib',
                {
                  'aria-label': '위로',
                  onclick: () => {
                    if (i) {
                      qs.splice(i - 1, 0, qs.splice(i, 1)[0]);
                      sv();
                    }
                  },
                },
                '↑',
              ),
              el(
                'button.btn.sm',
                {
                  onclick: () => {
                    q.off = !q.off;
                    sv();
                  },
                },
                q.off ? '넣기' : '빼기',
              ),
            ),
            q.off
              ? null
              : [
                  inp('질문 (비우면 속성 이름)', 'label', q),
                  inp('도움말', 'help', q),
                  el(
                    'label.chk',
                    {},
                    el('input', {
                      type: 'checkbox',
                      checked: q.req ? true : null,
                      onchange: e => {
                        q.req = e.target.checked;
                        sv();
                      },
                    }),
                    '꼭 답해야 함',
                  ),
                  cond.length
                    ? el(
                        'select.field',
                        {
                          'aria-label': '이 질문을 보여 줄 조건',
                          onchange: e => {
                            const [a, b] = e.target.value.split('|');
                            q.when = b ? { p: a, v: b } : undefined;
                            sv();
                          },
                        },
                        el('option', { value: '' }, '항상 보여 주기'),
                        cond.flatMap(z =>
                          z.options.map(o =>
                            el(
                              'option',
                              { value: z.id + '|' + o.id, selected: q.when?.p === z.id && q.when?.v === o.id ? true : null },
                              `‘${z.name}’이 ‘${o.name}’일 때만`,
                            ),
                          ),
                        ),
                      )
                    : null,
                ],
          );
        }),
        inp('보내기 버튼 글자', 'button', x),
        inp('보낸 뒤 인사말', 'thanks', x),
        el('p.sub', {}, `지금까지 받은 행 ${c.all.length}개`),
      );
    },
  };
  const need = (c, w) =>
    el(
      'div.empty',
      {},
      el('h2', {}, `${w} 속성이 필요해요`),
      el('p', {}, `이 보기는 ${w} 속성을 기준으로 그립니다.`),
      el(
        'div.acts',
        {},
        el(
          'button.btn.go',
          {
            onclick: () =>
              c.def.props.some(p => p.type === 'date')
                ? viewDlg(c.db, c.v)
                : (() => {
                    const id = uid();
                    save(c.db.id, d => {
                      d.props.push({ id, name: '날짜', type: 'date' });
                      d.views.find(x => x.id === c.v.id).date = id;
                    });
                  })(),
          },
          '날짜 속성 정하기',
        ),
      ),
    );
  const fold = (c, g, f) => {
    const k = c.v.id + '~' + g.key,
      op = !c.st.open.has(k);
    return el(
      'section.grp',
      {},
      el(
        'h3',
        {},
        el(
          'button.tw',
          {
            'aria-label': '접기',
            'aria-expanded': String(op),
            onclick: () => {
              op ? c.st.open.add(k) : c.st.open.delete(k);
              c.draw(true);
            },
          },
          ic('chev'),
        ),
        g.node ? g.node() : g.label || '없음',
        el('span', {}, g.rows.length),
      ),
      op ? f() : null,
    );
  };
  function colMenu(at, p, c) {
    const { db, v } = c,
      i = db.def.props.findIndex(x => x.id === p.id);
    openMenu(
      at,
      [
        { label: '속성 편집', icon: 'edit', run: () => propDlg(db.id, p.id) },
        TYPE_TO.includes(p.type) && {
          label: '종류 바꾸기',
          icon: 'move',
          run: () =>
            openMenu(
              at,
              TYPE_TO.filter(t => t !== p.type).map(t => ({
                label: V.TYPES[t],
                run: async () => {
                  if (
                    !TN.rows(db.id).some(r => r.props[p.id] != null) ||
                    (await ask('종류를 바꿀까요?', `${V.TYPES[t]}(으)로 바꿀 수 없는 값은 사라져요.`, '바꾸기'))
                  )
                    convert(db, p, t);
                },
              })),
            ),
        },
        '-',
        { label: '오름차순 정렬', icon: 'sort', run: () => editView(db.id, v.id, { sorts: [{ p: p.id }] }) },
        { label: '내림차순 정렬', icon: 'sort', run: () => editView(db.id, v.id, { sorts: [{ p: p.id, desc: true }] }) },
        p.type !== 'button' && {
          label: '이 속성으로 필터',
          icon: 'filter',
          run: () => {
            const f = copy(v.filter || { all: [] });
            (f.all || f.any).push({ p: p.id, op: V.opsFor(p.type)[0] });
            filterDlg(db, { ...v, filter: f });
          },
        },
        { label: '이 속성으로 묶기', icon: 'board', run: () => editView(db.id, v.id, { group: p.id }) },
        '-',
        p.type !== 'title' && {
          label: '이 보기에서 숨기기',
          icon: 'eye',
          run: () => editView(db.id, v.id, { hide: [...(v.hide || []), p.id] }),
        },
        { label: '오른쪽에 속성 추가', icon: 'plus', run: () => addProp(at, db, p.id) },
        p.type !== 'title' && {
          label: '속성 복제',
          icon: 'copy',
          run: () => {
            const n = uid();
            save(db.id, d => {
              const q = copy(p);
              q.id = n;
              q.name += ' 사본';
              delete q.pair;
              d.props.splice(i + 1, 0, q);
            });
            if (!RO.includes(p.type))
              for (const r of TN.rows(db.id)) if (r.props[p.id] != null) set(r.id, { props: { [n]: r.props[p.id] } });
          },
        },
        p.type !== 'title' && { label: '속성 삭제', icon: 'trash', run: () => delProp(db.id, p.id) },
      ].filter(Boolean),
    );
  }

  /* ---------- CSV ---------- */
  const q = s => (/[",\n]/.test((s = String(s ?? ''))) ? `"${s.replace(/"/g, '""')}"` : /^[=+@]/.test(s) ? "'" + s : s);
  function toCSV(db, rows) {
    const ps = db.def.props.filter(p => p.type !== 'button');
    return [
      ps.map(p => q(p.name)).join(','),
      ...rows.map(r =>
        ps
          .map(p =>
            q(
              p.type === 'number'
                ? r.props[p.id]
                : p.type === 'checkbox'
                  ? r.props[p.id]
                    ? 'Yes'
                    : 'No'
                  : p.type === 'date'
                    ? r.props[p.id]?.s
                      ? r.props[p.id].s.replace('T', ' ') + (r.props[p.id].e ? ' → ' + r.props[p.id].e.replace('T', ' ') : '')
                      : ''
                    : p.type === 'files'
                      ? (r.props[p.id] || []).map(f => f.name).join(', ')
                      : p.type === 'title'
                        ? r.title
                        : V.fmt(r, p, db.def, ctx),
            ),
          )
          .join(','),
      ),
    ].join('\r\n');
  }
  function parseCSV(t) {
    t = t.replace(/^\uFEFF/, '');
    const o = [[]];
    let c = '',
      Q = false;
    for (let i = 0; i < t.length; i++) {
      const x = t[i];
      if (Q) {
        if (x === '"') t[i + 1] === '"' ? ((c += '"'), i++) : (Q = false);
        else c += x;
      } else if (x === '"') Q = true;
      else if (x === ',') {
        o.at(-1).push(c);
        c = '';
      } else if (x === '\n' || x === '\r') {
        if (x === '\r' && t[i + 1] === '\n') i++;
        o.at(-1).push(c);
        c = '';
        o.push([]);
      } else c += x;
    }
    o.at(-1).push(c);
    return o.filter(r => r.some(x => x.trim()));
  }
  const guess = vs => {
    const f = vs.filter(x => x.trim());
    if (!f.length) return 'text';
    const all = r => f.every(x => r.test(x.trim()));
    if (all(/^(yes|no|true|false)$/i)) return 'checkbox';
    if (all(/^[₩$€¥]?-?[\d,]+(\.\d+)?%?$/)) return 'number';
    if (all(/^\d{4}[-./]\s?\d{1,2}[-./]\s?\d{1,2}|^\d{4}년 \d{1,2}월 \d{1,2}일/)) return 'date';
    if (all(/^https?:\/\//)) return 'url';
    if (all(/^[^\s@]+@[^\s@]+\.\w+$/)) return 'email';
    if (f.every(x => x.split(',').every(y => TN.members.some(m => m.name === y.trim())))) return 'person';
    const u = new Set(f);
    if (u.size <= Math.max(2, f.length / 2) && u.size <= 20 && f.every(x => x.length < 30)) return 'select';
    return 'text';
  };
  async function importCSV(text, { db: into, name = '가져온 표', parent = null } = {}) {
    const [h, ...rs] = parseCSV(text);
    if (!h || !h.length) return toast('빈 파일이에요');
    let id = into;
    const cur = into && P.get(into).def,
      def = cur ? copy(cur) : { props: [], views: [], automations: [] },
      map = h.map((n, i) => {
        n = n.trim() || `열 ${i + 1}`;
        let p = def.props.find(x => x.name === n) || (!i && def.props.find(x => x.type === 'title'));
        if (p) return RO.includes(p.type) || ['button', 'relation', 'files'].includes(p.type) ? null : p;
        let t = !i && !cur ? 'title' : guess(rs.map(r => r[i] || ''));
        if (t === 'select' && /^(상태|진행 ?상황|진행 ?상태|단계|status|state|stage)$/i.test(n)) t = 'status'; // 홈의 진행상황에 잡히게 한다
        p = {
          id: t === 'title' ? 'title' : uid(),
          name: n,
          type: t,
          ...(['select', 'status'].includes(t) ? { options: [] } : {}),
        };
        def.props.push(p);
        return p;
      });
    const stage = s =>
        /완료|끝|종료|배포됨|done|complete|closed|shipped|finish/i.test(s) && !/미완료|not done|incomplete/i.test(s)
          ? { group: 'done', color: 'green' }
          : /막|보류|중단|block|hold/i.test(s)
            ? { group: 'doing', color: 'red' }
            : /진행|검토|작업 ?중|하는 ?중|doing|progress|review|active/i.test(s)
              ? { group: 'doing', color: 'blue' }
              : { group: 'todo', color: 'gray' },
      opt = (p, s) => {
        s = s.trim();
        let o = p.options.find(x => x.name === s);
        if (!o)
          p.options.push(
            (o = { id: uid(), name: s, color: COLORS[p.options.length % 9], ...(p.type === 'status' ? stage(s) : {}) }),
          );
        return o.id;
      },
      date = s => {
        const m = /(\d{4})\D+(\d{1,2})\D+(\d{1,2})(?:\D+(\d{1,2}):(\d\d))?/.exec(s);
        return m
          ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` +
              (m[4] && m[5] ? `T${m[4].padStart(2, '0')}:${m[5]}` : '')
          : null;
      };
    const out = rs.slice(0, 5000).map(r => {
      let t = '';
      const props = {};
      map.forEach((p, i) => {
        const s = (r[i] || '').trim();
        if (!p || !s) return;
        if (p.type === 'title') t = s;
        else if (p.type === 'number') {
          const n = Number(s.replace(/[^\d.-]/g, ''));
          if (Number.isFinite(n)) props[p.id] = s.endsWith('%') ? n / 100 : n;
          if (s.endsWith('%')) p.fmt ||= 'percent';
          if (s[0] === '₩') p.fmt ||= 'won';
        } else if (p.type === 'checkbox') {
          if (/^(yes|true)$/i.test(s)) props[p.id] = true;
        } else if (['select', 'status'].includes(p.type)) props[p.id] = opt(p, s);
        else if (p.type === 'multi') props[p.id] = s.split(',').map(x => opt(p, x));
        else if (p.type === 'date') {
          const [a, b] = s.split('→').map(date);
          if (a) props[p.id] = { s: a, ...(b ? { e: b } : {}), ...(a.length > 10 ? { t: 1 } : {}) };
        } else if (p.type === 'person') {
          const l = s
            .split(',')
            .map(x => TN.members.find(m => m.name === x.trim())?.id)
            .filter(Boolean);
          if (l.length) props[p.id] = l;
        } else props[p.id] = s;
      });
      return { title: t, props };
    });
    if (cur) await TN.patch(id, { def });
    else {
      def.views = [newView('table', def)];
      id = await create({ kind: 'database', title: name, parent, def });
    }
    toast(`${out.length}행을 넣는 중이에요…`);
    let ord = Math.max(0, ...TN.rows(id).map(r => r.ord));
    for (let i = 0; i < out.length; i += 8)
      await Promise.all(out.slice(i, i + 8).map((r, j) => create({ parent: id, ...r, ord: ord + i + j + 1 }).catch(() => {})));
    toast(`${out.length}행을 가져왔어요`);
    return id;
  }
  return {
    mount,
    autoDlg,
    newDef,
    newView,
    cell,
    editCell,
    addProp,
    propDlg,
    actionsUI,
    datePick,
    toCSV,
    importCSV,
    COLORS,
    CN,
    VT,
    uid,
    tag,
    RO,
  };
})();
