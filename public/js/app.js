/* 화면 전체: 사이드바, 페이지, 옆에서 열기, 홈, 검색, 알림함, 댓글, 공유와 게시, 버전, 휴지통, 설정, 가져오기·내보내기 */
'use strict';
const App = (() => {
  const {
    $,
    el,
    ic,
    openMenu,
    closeMenu,
    dialog,
    closeDlg,
    ask,
    askText,
    toast,
    api,
    tell,
    quiet,
    P,
    title,
    path,
    gone,
    kids,
    rows,
    under,
    level,
    canEdit,
    set,
    patch,
    create,
    icon,
    person,
    face,
    nameOf,
    rel,
    HOVER,
    PHONE,
    ctx,
  } = TN;
  const EMO =
    '📄 📝 📌 📎 📁 📚 📖 🗂 📊 📈 📅 🗓 ⏰ ✅ ☑️ 🎯 🚀 💡 🔥 ⭐ ❤️ 👍 🎉 ⚠️ ❗ ❓ 🔒 🔑 🔧 🛠 ⚙️ 💻 📱 🖥 🌐 📷 🎨 🎵 🎬 🧪 🧠 💬 📣 📦 🛒 💰 💳 🏢 🏠 🏫 🏥 ✈️ 🚗 🗺 🌱 🌳 🌸 ☀️ 🌙 ☕ 🍎 🍚 🎂 🐶 🐱 🐰 🦊 🐼 🙂 😀 😂 😍 🤔 😢 🙏 👋 👀 💪 👥 👤 🏆 🥇 🎁 🧩 🪄 🧭 📐 📏 ✏️ 🔗 🔍 📨 📬'.split(
      ' ',
    );
  let view = { name: 'wait' },
    cur = null,
    peekV = null,
    openSet = new Set(TN.store.get('open', []));
  const coverCss = c =>
      /^\/_blob\/[0-9a-f]{32}$/.test(c) ? `background-image:url(${c})` : /^#[0-9a-f]{6}$/i.test(c) ? `background:${c}` : '',
    copy = x => structuredClone(x);
  const go = h => {
    $('app').classList.remove('open');
    h = '#' + String(h).replace(/^#/, '');
    location.hash === h ? route() : (location.hash = h);
  };

  /* ---------- 아이콘, 커버 ---------- */
  function pickIcon(at, cb) {
    const g = el('div.emos'),
      i = el('input.field', {
        placeholder: '이모지를 직접 넣기',
        'aria-label': '이모지',
        maxlength: 8,
        onkeydown: e => {
          if (e.key === 'Enter' && !e.isComposing && i.value.trim()) {
            cb(i.value.trim());
            closeDlg();
          }
        },
      });
    g.append(
      ...[
        ...(TN.workspace.emoji || []).map(u =>
          el(
            'button',
            {
              onclick: () => {
                cb(u);
                closeDlg();
              },
            },
            el('img.pi', { src: u, alt: '' }),
          ),
        ),
        ...EMO.map(e =>
          el(
            'button',
            {
              onclick: () => {
                cb(e);
                closeDlg();
              },
            },
            e,
          ),
        ),
      ],
    );
    dialog(
      '아이콘',
      i,
      g,
      el(
        'div.acts',
        {},
        el(
          'button.btn.quiet',
          {
            onclick: () => {
              cb(null);
              closeDlg();
            },
          },
          '지우기',
        ),
        el(
          'button.btn',
          {
            onclick: async () => {
              const [f] = await TN.pickFile('image/*');
              if (f)
                try {
                  const r = await TN.upload(f);
                  cb(r.url);
                  if (TN.me.role === 'admin')
                    quiet(api('PATCH', 'workspace', { emoji: [...(TN.workspace.emoji || []), r.url].slice(-60) }));
                  closeDlg();
                } catch (e) {
                  tell(e);
                }
            },
          },
          '이미지 올리기',
        ),
      ),
    );
  }
  function pickCover(p) {
    dialog(
      '커버',
      el(
        'div.covers',
        {},
        ['#b8f5d0', '#ffd9ce', '#d6e4ff', '#ffe9ad', '#ead9ff', '#cdeef0', '#0b0b0b', '#e2e2e2'].map(c =>
          el('button', {
            style: 'background:' + c,
            'aria-label': c,
            onclick: () => {
              set(p.id, { cover: c });
              closeDlg();
            },
          }),
        ),
      ),
      el(
        'div.acts',
        {},
        p.cover
          ? el(
              'button.btn.quiet',
              {
                onclick: () => {
                  set(p.id, { cover: null });
                  closeDlg();
                },
              },
              '지우기',
            )
          : null,
        el(
          'button.btn.go',
          {
            onclick: async () => {
              const [f] = await TN.pickFile('image/*');
              if (f)
                try {
                  set(p.id, { cover: (await TN.upload(f, p.id)).url });
                  closeDlg();
                } catch (e) {
                  tell(e);
                }
            },
          },
          '이미지 올리기',
        ),
      ),
    );
  }

  /* ---------- 편집기에 넘기는 기능 ---------- */
  const host = {
    pickIcon,
    personName: id => TN.who(id)?.name,
    onPages: f => TN.onChange(f),
    openPage: (id, head) => {
      if (PHONE() || !peekV) return go(id + (head ? '/h/' + encodeURIComponent(head) : ''));
      if (peekV.id !== id) peek(id);
      if (head) peekV.toHead(head);
    },
    pageTitle: id => (P.get(id) ? title(P.get(id)) + (gone(P.get(id)) ? ' (휴지통)' : '') : null),
    upload: async (f, id) => {
      try {
        return (await TN.upload(f, id)).url;
      } catch (e) {
        tell(e);
        throw e;
      }
    },
    ask: (t, l, v = '', yes = '넣기') => askText(t, l, v, yes),
    openDoc: TN.openDoc,
    preview: url => api('GET', 'preview?url=' + encodeURIComponent(url)).catch(() => ({ title: '', desc: '', image: '' })),
    createPage: async d => {
      const { open, ...x } = d;
      const id = await create(x);
      if (open !== false) go(id);
      return id;
    },
    createDB: async ({ parent, type }) => create({ parent, kind: 'database', title: '', inline: true, def: DB.newDef(type) }),
    pickDB: cb => pagePick('데이터베이스 고르기', p => p.kind === 'database', cb),
    mountDB: (e, id, o) => DB.mount(e, id, o),
    breadcrumb: (e, id) => {
      const f = () =>
        e.replaceChildren(...path(P.get(id)).flatMap((x, i) => [i ? ' / ' : '', el('a', { href: '#' + x.id }, title(x))]));
      f();
      return TN.onChange(f);
    },
    pageLink: (e, id) => {
      const f = () => {
        const p = P.get(id);
        e.replaceChildren(
          p
            ? el(
                'a.sp' + (gone(p) ? '.gone' : ''),
                {
                  href: '#' + id,
                  onclick: a => {
                    a.preventDefault();
                    host.openPage(id);
                  },
                },
                icon(p),
                title(p),
              )
            : el('span.sub', {}, '볼 수 없는 페이지예요'),
        );
      };
      f();
      return TN.onChange(f);
    },
    run: (id, actions) => {
      if (actions.length) quiet(api('POST', `pages/${id}/run`, { actions }).then(() => toast('실행했어요'), tell));
    },
    editButton: (at, props, cb) => {
      let a = [];
      try {
        a = JSON.parse(props.actions);
      } catch {}
      const l = el('input.field', { id: 'bl', value: props.label }),
        box = el('div'),
        draw = () => box.replaceChildren(DB.actionsUI(a, null, draw, ['insert', 'add', 'notify', 'webhook']));
      draw();
      dialog(
        '버튼',
        el('label', { for: 'bl' }, '이름'),
        l,
        box,
        el(
          'div.acts',
          {},
          el(
            'button.btn.go',
            {
              onclick: () => {
                cb({ label: l.value.trim() || '버튼', actions: JSON.stringify(a) });
                closeDlg();
              },
            },
            '저장',
          ),
        ),
      );
    },
    copySync: s => {
      TN.store.set('sync', s);
      toast('복사했어요. 다른 페이지에서 /동기화 블록 붙여넣기');
    },
    pasteSync: () => TN.store.get('sync', null) || (toast('먼저 동기화 블록을 복사해 주세요'), null),
    people: q => TN.members.filter(m => m.active && V.hit(m.name, q)).slice(0, 6),
    findPages: q =>
      [...P.values()]
        .filter(p => !p.template && !gone(p) && V.hit(title(p), q))
        .sort((a, b) => b.uat - a.uat)
        .slice(0, 8)
        .map(p => ({
          id: p.id,
          title: title(p),
          icon: p.icon?.startsWith('/') ? null : p.icon,
          path: path(p).slice(0, -1).map(title).join(' / '),
        })),
    mentioned: (id, user, block) =>
      quiet(api('POST', `pages/${id}/mention`, { user, text: Render.plainOf(block?.content).slice(0, 200) })),
    pickDate: cb => DB.datePick('날짜', null, v => v && cb(v.s, v.r !== undefined && v.r !== ''), cur?.id),
    comment: (id, anchor) => comments(id, anchor),
    copyLink: (id, b) => TN.copyText(`${location.origin}/#${id}/b/${b}`),
    moveBlock: cb => pagePick('어느 페이지로 옮길까요?', p => p.kind === 'page' && canEdit(p.id), cb),
  };
  function pagePick(t, ok, cb, extra) {
    const box = el('div'),
      draw = q =>
        box.replaceChildren(
          ...[
            !q && extra,
            ...[...P.values()]
              .filter(p => !gone(p) && !p.template && ok(p) && V.hit(title(p), q))
              .sort((a, b) => b.uat - a.uat)
              .slice(0, 40)
              .map(p =>
                el(
                  'button.hit',
                  {
                    onclick: () => {
                      closeDlg();
                      cb(p.id);
                    },
                  },
                  el('b', {}, icon(p), title(p)),
                  p.parent ? el('span', {}, path(p).slice(0, -1).map(title).join(' / ')) : null,
                ),
              ),
          ].filter(Boolean),
        );
    draw('');
    dialog(
      t,
      el('input.field', { placeholder: '제목으로 찾기', 'aria-label': '찾기', oninput: e => draw(e.target.value.trim()) }),
      box,
    );
  }

  /* ---------- 페이지 하나 그리기 (전체 화면과 옆에서 열기가 함께 쓴다) ---------- */
  const headOf = () => {
    try {
      return decodeURIComponent(/\/h\/(.+)$/.exec(location.hash)?.[1] || '');
    } catch {
      return '';
    }
  };
  function pageView(box, id, mode) {
    const v = {
      id,
      close,
      focusTitle: () => ti.focus(),
      // 제목 글자로 그 자리를 찾아간다. 편집기가 아직 안 열렸으면 열린 뒤에 간다
      toHead: t => {
        wantHead = t;
        if (!t || !ed?.editor) return;
        wantHead = '';
        const s = x => x.replace(/\s+/g, ' ').trim().toLowerCase(),
          h = Render.heads(ed.editor.document).find(x => s(x.text) === s(t)),
          n = h && body.querySelector(`[data-id="${CSS.escape(h.id)}"]`);
        n?.scrollIntoView({ block: 'start' });
        n?.classList.add('flash');
      },
      get ed() {
        return ed?.editor;
      },
    };
    let off,
      dead = false,
      wantHead = mode === 'main' ? headOf() : '',
      D = null,
      ed = null,
      unDB = null,
      sig = '',
      tT = 0,
      lastRO,
      missing = false;
    const cov = el('div.cover', { hidden: true }),
      ico = el('button.bigicon', {
        hidden: true,
        'aria-label': '아이콘 바꾸기',
        onclick: e => canEdit(id) && pickIcon(e.currentTarget, x => set(id, { icon: x })),
      }),
      add = el('div.padd'),
      ti = el('textarea.title', { rows: 1, placeholder: '제목 없음', 'aria-label': '제목', spellcheck: 'false' }),
      props = el('div.props'),
      body = el('div.pbody'),
      dbx = el('div'),
      cm = el('div.pcom'),
      backs = el('div.backs'),
      ver = el('div.veri');
    const ol = el('nav.outline', { 'aria-label': '목차', hidden: true });
    box.replaceChildren(
      el(
        'article.page',
        {},
        mode === 'main' ? ol : null,
        cov,
        el('div.pwrap', {}, ico, add, ti, ver, props, cm, dbx, body, backs),
      ),
    );
    const grow = () => {
        ti.style.height = 'auto';
        ti.style.height = ti.scrollHeight + 'px';
      },
      flushT = () => {
        if (!tT) return;
        clearTimeout(tT);
        tT = 0;
        if (P.get(id)?.title !== ti.value) set(id, { title: ti.value });
      };
    ti.oninput = () => {
      ti.value = ti.value.replace(/\n/g, ' ');
      grow();
      clearTimeout(tT);
      tT = setTimeout(flushT, 500);
    };
    ti.onblur = flushT;
    ti.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        flushT();
        try {
          ed?.editor.focus('start');
        } catch {
          ed?.editor.focus();
        }
      }
    };
    const draw = () => {
      if (dead) return;
      const p = P.get(id);
      if (p && missing) {
        // 권한이 막 생겼다. 처음부터 다시 연다
        missing = false;
        if (mode === 'main') setTimeout(reopen);
        return;
      }
      if (!p) {
        missing = true;
        box.replaceChildren(
          el(
            'div.empty',
            { style: 'margin:40px' },
            el('h2', {}, TN.ready ? '볼 수 없는 페이지예요' : '여는 중이에요…'),
            el('p', {}, TN.ready ? '지워졌거나 권한이 없습니다.' : ''),
            TN.ready
              ? el(
                  'div.acts',
                  {},
                  el(
                    'button.btn.go',
                    {
                      onclick: e => {
                        e.currentTarget.disabled = true;
                        api('POST', `pages/${id}/ask`, {}).then(() => toast('요청을 보냈어요. 권한이 생기면 바로 열려요.'), tell);
                      },
                    },
                    '접근 요청하기',
                  ),
                  el('button.btn', { onclick: () => go('home') }, '홈으로'),
                )
              : null,
          ),
        );
        return;
      }
      const e = canEdit(id) && !p.settings.locked,
        par = P.get(p.parent),
        row = par?.kind === 'database' ? par : null;
      if (!tT && ti.value !== p.title) ti.value = p.title;
      ti.readOnly = !e;
      requestAnimationFrame(grow);
      const s = JSON.stringify([
        p.icon,
        p.cover,
        p.props,
        p.settings,
        row?.def.props,
        e,
        p.uid,
        p.links,
        TN.members.length,
        row && row.def.props.some(x => ['rollup', 'formula', 'relation'].includes(x.type))
          ? [...P.values()].reduce((a, x) => Math.max(a, x.uat), 0)
          : 0,
        [...P.values()].filter(x => x.links?.includes(id)).map(x => x.id + x.title),
      ]);
      if (s === sig) return;
      sig = s;
      box.firstChild.className =
        'page' +
        (p.settings.full || p.kind === 'database' ? ' full' : '') +
        (p.settings.small ? ' small' : '') +
        (p.settings.font ? ' f-' + p.settings.font : '');
      cov.hidden = !p.cover;
      cov.style.cssText = p.cover ? coverCss(p.cover) : '';
      cov.replaceChildren(e ? el('button.btn.sm', { onclick: () => pickCover(p) }, '커버 바꾸기') : '');
      ico.hidden = !p.icon;
      ico.replaceChildren(p.icon ? icon(p) : '');
      add.replaceChildren(
        ...(e
          ? [
              !p.icon &&
                el('button', { onclick: a => pickIcon(a.currentTarget, x => set(id, { icon: x })) }, ic('smile'), '아이콘'),
              !p.cover && el('button', { onclick: () => pickCover(p) }, ic('img'), '커버'),
              !cm.childNodes.length && el('button', { onclick: () => comments(id) }, ic('chat'), '댓글'),
            ].filter(Boolean)
          : []),
      );
      const V1 = p.settings.verified;
      ver.replaceChildren(
        ...[
          p.template && el('span.st', {}, '템플릿'),
          p.settings.locked && el('span.st', {}, ic('lock'), '잠김'),
          V1 &&
            el(
              'span.st.doing',
              { title: nameOf(V1.by) },
              ic('check'),
              `${nameOf(V1.by)} 확인${V1.until && V1.until < Date.now() ? ' (기간 지남)' : ''}`,
            ),
        ].filter(Boolean),
      );
      if (row)
        props.replaceChildren(
          el(
            'dl.pprops',
            {},
            row.def.props
              .filter(x => x.type !== 'title')
              .flatMap(x => [
                el('dt', {}, x.name),
                el(
                  'dd',
                  {
                    tabindex: e ? '0' : null,
                    onkeydown: a => {
                      if (a.key === 'Enter' && a.target === a.currentTarget && e) {
                        a.preventDefault();
                        DB.editCell(a.currentTarget, P.get(id), x, row);
                      }
                    },
                    onclick: a => {
                      if (e && !a.target.closest('a,button,input')) DB.editCell(a.currentTarget, P.get(id), x, row);
                    },
                  },
                  (() => {
                    const n = DB.cell(p, x, row.def, { ro: !e });
                    return n && (n.nodeType ? n.tagName === 'INPUT' || n.childNodes.length : true)
                      ? n
                      : el('span.ghost', {}, '비어 있음');
                  })(),
                ),
              ]),
          ),
          e && !row.settings.locked
            ? el('button.addl', { onclick: a => DB.addProp(a.currentTarget, row) }, ic('plus'), '속성 추가')
            : '',
        );
      else props.replaceChildren();
      drawBacks();
      clearTimeout(bT);
      bT = setTimeout(loadBacks, 700);
      if (D && lastRO !== !e) {
        lastRO = !e;
        const old = ed;
        ed = null;
        old?.close();
        mountEd();
      }
    };
    /* 아래쪽 연결: 이 페이지를 연결한 글과, 연결 없이 이름만 나온 글을 문장과 함께 보여 준다 */
    let bT = 0,
      found = { linked: [], loose: [] };
    const shut = { linked: true, loose: true };
    async function loadBacks() {
      const r = await api('GET', `pages/${id}/links`).catch(() => null);
      if (dead || !r) return;
      found = r;
      drawBacks();
    }
    function drawBacks() {
      const name = title(P.get(id)),
        seen = [...P.values()].filter(x => x.links?.includes(id) && x.id !== id && !x.template && !gone(x)),
        say = t => {
          const i = V.mention(t, name);
          return i < 0 ? [t] : [t.slice(0, i), el('mark', {}, t.slice(i, i + name.length)), t.slice(i + name.length)];
        },
        line = (p, l, btn) => el('div.bl', {}, el('a', { href: `#${p.id}/b/${l.block}` }, say(l.text)), btn ? btn(p, l) : null),
        part = (k, label, list, btn) =>
          list.length
            ? el(
                'details',
                { open: shut[k] ? null : true, ontoggle: e => (shut[k] = !e.currentTarget.open) },
                el('summary', {}, `${label} ${list.length}개`),
                list.map(({ p, lines }) => [
                  el('a.hit', { href: '#' + p.id }, el('b', {}, icon(p), title(p))),
                  lines.map(l => line(p, l, btn)),
                ]),
              )
            : null,
        connect = (p, l) =>
          canEdit(p.id) && !p.settings.locked
            ? el(
                'button.btn.sm',
                {
                  'aria-label': `${title(p)}에서 연결하기`,
                  onclick: async e => {
                    e.currentTarget.disabled = true;
                    try {
                      const E = await TN.Ed(),
                        d = await TN.openDoc(p.id),
                        ok = E.linkText(d.doc, l.block, name, id);
                      await d.flush();
                      d.close();
                      toast(ok ? `‘${title(p)}’에 연결했어요` : '그새 글이 바뀌어서 연결하지 못했어요');
                    } catch (x) {
                      tell(x);
                    }
                    loadBacks();
                  },
                },
                '연결하기',
              )
            : null;
      const by = new Map(found.linked.map(x => [x.id, x.lines]));
      backs.replaceChildren(
        ...[
          part(
            'linked',
            '이 페이지를 연결한 페이지',
            seen.map(p => ({ p, lines: by.get(p.id) || [] })),
          ),
          part(
            'loose',
            '연결 없이 이름만 나온 페이지',
            found.loose.map(x => ({ p: P.get(x.id), lines: x.lines })).filter(x => x.p && !gone(x.p) && !x.p.links?.includes(id)),
            connect,
          ),
        ].filter(Boolean),
      );
    }
    async function mountEd() {
      const E = await TN.Ed();
      if (dead) return;
      const n = el('div.edw');
      body.replaceChildren(n);
      ed = E.mount(n, {
        host,
        pageId: id,
        doc: D.doc,
        aware: D.aware,
        user: { name: TN.me.name, color: TN.me.color },
        readOnly: !canEdit(id) || !!P.get(id)?.settings.locked,
        onReady: e => {
          v.onReady?.(e);
          e.onChange(() => {
            v.repaint();
            clearTimeout(oT);
            oT = setTimeout(outline, 400);
          });
          outline();
          setTimeout(() => v.repaint(), 400);
          if (wantHead) setTimeout(() => !dead && v.toHead(wantHead), 300);
          const m = /\/b\/([\w-]+)$/.exec(location.hash);
          if (m)
            setTimeout(() => {
              const b = n.querySelector(`[data-id="${CSS.escape(m[1])}"]`);
              b?.scrollIntoView({ block: 'center' });
              b?.classList.add('flash');
            }, 300);
          tpl(e);
        },
      });
    }
    function tpl(e) {
      const p = P.get(id);
      if (!canEdit(id) || p.kind !== 'page' || p.settings.locked) return;
      const bl = e.document;
      if (bl.length > 1 || (Array.isArray(bl[0]?.content) && bl[0].content.length) || (bl[0] && bl[0].type !== 'paragraph'))
        return;
      const bar = el(
        'div.tpls',
        {},
        el('span.sub', {}, '템플릿으로 시작'),
        TPL.slice(0, 6).map(t =>
          el(
            'button.btn.quiet',
            {
              onclick: () => {
                bar.remove();
                useTpl(t, id, e);
              },
            },
            t.name,
          ),
        ),
        el(
          'button.btn.quiet',
          {
            onclick: () => {
              bar.remove();
              gallery(id);
            },
          },
          '더 보기',
        ),
      );
      body.prepend(bar);
      const f = e.onChange(() => {
        bar.remove();
        f?.();
      });
    }
    async function loadC() {
      try {
        const l = await api('GET', `pages/${id}/comments`);
        if (dead) return;
        v.comments = l;
        const t = l.filter(c => !c.anchor && c.id === c.thread && !c.resolved),
          had = cm.childNodes.length;
        cm.replaceChildren(
          ...(t.length
            ? [
                threads(
                  id,
                  l.filter(c => !c.anchor),
                  loadC,
                  true,
                ),
              ]
            : []),
        );
        if (!had !== !t.length) {
          sig = '';
          draw();
        }
        const n = l.filter(c => c.anchor && !c.resolved && c.id === c.thread);
        marks(n);
      } catch {}
    }
    // 댓글이 달린 글자에 표시를 한다. 문서 내용은 건드리지 않는다
    let oT = 0;
    const outline = () => {
      if (dead || mode !== 'main' || !ed?.editor) return;
      const h = Render.heads(ed.editor.document);
      ol.hidden = h.length < 3;
      ol.replaceChildren(
        ...(h.length < 3
          ? []
          : h.slice(0, 40).map(x =>
              el(
                'button',
                {
                  style: `padding-left:${(x.level - 1) * 12 + 10}px`,
                  onclick: () =>
                    body.querySelector(`[data-id="${CSS.escape(x.id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                },
                x.text,
              ),
            )),
      );
    };
    let anchors = [],
      mT = 0;
    const hlName = 'cmt-' + mode,
      canHl = typeof Highlight === 'function' && CSS.highlights;
    const ranges = () =>
      anchors
        .map(c => {
          const n = body.querySelector(`[data-id="${CSS.escape(c.anchor.block)}"] .bn-inline-content`),
            q = c.anchor.quote;
          if (!n || !q) return null;
          const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT),
            l = [];
          let t = '';
          while (w.nextNode()) {
            l.push([w.currentNode, t.length]);
            t += w.currentNode.data;
          }
          const a = t.indexOf(q);
          if (a < 0) return null;
          const pt = k => {
              const [x, o] = l.findLast(([, o]) => o <= k) || l[0];
              return [x, Math.min(k - o, x.data.length)];
            },
            r = new Range();
          r.setStart(...pt(a));
          r.setEnd(...pt(a + q.length));
          return { r, c };
        })
        .filter(Boolean);
    const paint = () => {
      if (dead || !canHl) return;
      const l = ranges();
      l.length ? CSS.highlights.set(hlName, new Highlight(...l.map(x => x.r))) : CSS.highlights.delete(hlName);
      const got = new Set(l.map(x => x.c.id));
      side(anchors.filter(c => !got.has(c.id)));
    };
    const side = l => {
      // 글자를 찾지 못하면(그새 고쳤거나 표, 이미지) 블록 전체에 표시한다
      const st = el(
        'style',
        {},
        [...new Set(l.map(c => c.anchor.block))]
          .map(b => `[data-id="${CSS.escape(b)}"]>.bn-block>.bn-block-content{background:var(--mark-soft);border-radius:4px}`)
          .join(''),
      );
      body.querySelector(':scope>style')?.remove();
      body.append(st);
    };
    const marks = l => {
      if (dead) return;
      anchors = l.filter(c => c.anchor?.block);
      canHl ? paint() : side(anchors);
    };
    v.repaint = () => {
      if (!anchors.length) return;
      clearTimeout(mT);
      mT = setTimeout(paint, 250);
    };
    body.addEventListener('click', e => {
      if (!anchors.length || !getSelection()?.isCollapsed) return;
      const hit =
        canHl &&
        ranges().find(({ r }) =>
          [...r.getClientRects()].some(
            b => e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom,
          ),
        );
      if (hit) comments(id);
    });
    v.reloadComments = loadC;
    const onC = e => {
      if (e.detail === id) {
        loadC();
        if (!$('panel').hidden && $('panel').dataset.id === id && !$('panel').dataset.tab) comments(id, undefined, true);
      }
    };
    addEventListener('tn-comment', onC);
    (async () => {
      try {
        const p = P.get(id);
        if (!p) return;
        if (p.kind === 'database') {
          const o = {},
            m = /^#[\w-]+\/(\w+)$/.exec(location.hash);
          if (m && mode === 'main') o.view = m[1];
          unDB = DB.mount(dbx, id, { full: true, ...o });
          return;
        }
        if (p.kind === 'space') {
          const f = () =>
            dbx.replaceChildren(
              ...kids(id).map(x => el('a.hit', { href: '#' + x.id }, el('b', {}, icon(x), title(x)))),
              canEdit(id) ? el('button.addl', { onclick: () => host.createPage({ parent: id }) }, ic('plus'), '새 페이지') : '',
            );
          f();
          unDB = TN.onChange(f);
        }
        D = await TN.openDoc(id);
        if (dead) return D.close();
        lastRO = !canEdit(id) || !!p.settings.locked;
        if (mode === 'main') {
          const s = () => status(D.state);
          D.onState = s;
        }
        await mountEd();
      } catch (e) {
        if (!dead) body.replaceChildren(el('p.sub', {}, e.message || '내용을 열지 못했어요'));
      }
    })();
    loadC();
    draw();
    off = TN.onChange(draw);
    quiet(api('POST', `pages/${id}/seen`, {}));
    function close() {
      dead = true;
      clearTimeout(mT);
      clearTimeout(oT);
      clearTimeout(bT);
      if (canHl) CSS.highlights.delete(hlName);
      flushT();
      off();
      removeEventListener('tn-comment', onC);
      unDB?.();
      ed?.close();
      D?.close();
    }
    return v;
  }
  const status = s => {
    $('sync').textContent = { saving: '저장 중…', ok: '저장됨', error: '다시 저장하는 중…', denied: '저장할 수 없어요' }[s] || '';
    $('sync').classList.toggle('bad', s === 'error' || s === 'denied');
  };

  /* ---------- 옆에서, 가운데에서 열기 ---------- */
  function peek(id, how = 'side') {
    closePeek();
    if (PHONE() || how === 'full') return go(id);
    const b = el('div.peekb');
    $('peek').className = how;
    $('peek').hidden = false;
    $('app').classList.toggle('peeking', how === 'side');
    $('peek').replaceChildren(
      el(
        'header',
        {},
        el('button.ib', { 'aria-label': '닫기', onclick: closePeek }, ic('x')),
        el(
          'button.ib',
          {
            'aria-label': '전체 화면으로 열기',
            onclick: () => {
              closePeek();
              go(id);
            },
          },
          ic('full'),
        ),
        el('span', { style: 'flex:1' }),
        ...tools(id),
      ),
      b,
    );
    peekV = pageView(b, id, 'peek');
    if (!P.get(id)?.title) setTimeout(() => peekV?.focusTitle(), 60);
  }
  function closePeek() {
    if (!peekV) return;
    peekV.close();
    peekV = null;
    $('peek').hidden = true;
    $('peek').replaceChildren();
    $('app').classList.remove('peeking');
  }
  const openRow = (id, how) => peek(id, how);
  const tools = id => {
    const p = P.get(id);
    if (!p) return [];
    const f = (TN.prefs.fav || []).includes(id);
    return [
      el('button.btn.quiet.shr', { onclick: () => share(id) }, !p.pub && solo(p) ? ic('lock') : null, p.pub ? '게시됨' : '공유'),
      el('button.ib', { 'aria-label': '댓글', onclick: () => comments(id) }, ic('chat')),
      el(
        'button.ib' + (f ? '.on' : ''),
        { 'aria-label': f ? '즐겨찾기에서 빼기' : '즐겨찾기', onclick: () => fav(id) },
        ic('star'),
      ),
      el('button.ib', { 'aria-label': '페이지 메뉴', onclick: e => pageMenu(e.currentTarget, id) }, ic('dots')),
    ];
  };
  const fav = id => {
    const l = TN.prefs.fav || [];
    TN.setPrefs({ fav: l.includes(id) ? l.filter(x => x !== id) : [...l, id] });
  };

  /* ---------- 페이지 메뉴 ---------- */
  function pageMenu(at, id) {
    const p = P.get(id);
    if (!p) return;
    const e = canEdit(id),
      s = p.settings,
      S = x => set(id, { settings: { ...s, ...x } }),
      pg = p.kind === 'page';
    const look = () =>
        openMenu(at, [
          { label: '기본 글꼴', on: !s.font, run: () => S({ font: undefined }) },
          { label: '명조', on: s.font === 'serif', run: () => S({ font: 'serif' }) },
          { label: '고정폭', on: s.font === 'mono', run: () => S({ font: 'mono' }) },
          '-',
          { label: '작은 글자', on: s.small, run: () => S({ small: !s.small }) },
          { label: '넓게 보기', on: s.full, run: () => S({ full: !s.full }) },
        ]),
      verify = () =>
        s.verified
          ? S({ verified: undefined })
          : openMenu(
              at,
              [
                ['계속', 0],
                ['30일 동안', 30],
                ['90일 동안', 90],
              ].map(([l, d]) => ({
                label: l,
                run: () => S({ verified: { by: TN.me.id, at: Date.now(), ...(d ? { until: Date.now() + d * 864e5 } : {}) } }),
              })),
            ),
      move = () => {
        const bad = new Set([id, ...under(id).map(x => x.id)]);
        pagePick(
          '어디로 옮길까요?',
          x => !bad.has(x.id) && canEdit(x.id) && (x.kind !== 'database' || pg),
          to => moveIn(id, to),
          el(
            'button.hit',
            {
              onclick: () => {
                closeDlg();
                set(id, { parent: null });
              },
            },
            el('b', {}, '맨 위 단계'),
          ),
        );
      },
      follow = async () => {
        const on = !TN.watch.has(id);
        try {
          await api('POST', `pages/${id}/watch`, { on });
          on ? TN.watch.add(id) : TN.watch.delete(id);
          toast(
            on
              ? pg
                ? '속성이 바뀌거나 댓글이 달리면 알려 드려요'
                : '새 행, 상태 변경, 댓글을 알려 드려요'
              : '이제 알리지 않아요',
          );
        } catch (x) {
          tell(x);
        }
      };
    openMenu(
      at,
      [
        { label: '즐겨찾기', icon: 'star', on: (TN.prefs.fav || []).includes(id), run: () => fav(id) },
        { label: '링크 복사', icon: 'link', run: () => TN.copyText(`${location.origin}/#${id}`) },
        { label: '연결 그래프', icon: 'graph', run: () => go('graph/' + id) },
        { label: '이 페이지 소식 받기', icon: 'inbox', on: TN.watch.has(id), run: follow },
        '-',
        e && {
          label: p.icon ? '아이콘 바꾸기' : '아이콘 넣기',
          icon: 'smile',
          run: () => pickIcon(at, x => set(id, { icon: x })),
        },
        e && { label: p.cover ? '커버 바꾸기' : '커버 넣기', icon: 'img', run: () => pickCover(p) },
        e && pg && { label: '글꼴과 너비', icon: 'text', run: look },
        e && '-',
        e && { label: '복제', icon: 'copy', run: () => dup(id) },
        e && { label: '다른 곳으로 옮기기', icon: 'move', run: move },
        e && { label: s.locked ? '잠금 풀기' : '페이지 잠그기', icon: 'lock', run: () => S({ locked: !s.locked }) },
        e && pg && { label: s.verified ? '확인 표시 지우기' : '확인된 페이지로 표시', icon: 'check', run: verify },
        '-',
        { label: '변경 기록', icon: 'clock', run: () => changes(id) },
        pg && { label: '이전 버전', icon: 'undo', run: () => history(id) },
        pg && { label: '글자 수와 정보', icon: 'text', run: () => info(id) },
        pg && { label: '발표 모드', icon: 'play', run: () => present(id) },
        '-',
        { label: '내보내기', icon: 'out', run: () => exportMenu(at, id) },
        e && { label: '여기로 가져오기', icon: 'in', run: () => importDlg(id) },
        e && { label: '휴지통으로', icon: 'trash', run: () => trash(id) },
      ].filter(Boolean),
    );
  }
  // 나만 보는 페이지인가. 따로 정한 권한이 없으면 가장 가까운 상위 페이지의 것을 본다
  const solo = p => {
    const a = [...path(p)].reverse().find(x => x.access)?.access;
    return !!a && (a.team || 'none') === 'none' && !Object.keys(a.users || {}).some(u => u !== TN.me.id);
  };
  async function moveIn(id, to) {
    await set(id, { parent: to, ord: Math.max(0, ...kids(to).map(k => k.ord)) + 1 });
    const p = P.get(id);
    if (p?.access && p.parent === to && solo(p) && !solo(P.get(to)))
      toast('옮겼어요. 아직 나만 볼 수 있어요', '함께 보기', () => set(id, { access: null }));
  }
  async function dup(id) {
    const p = P.get(id);
    toast('복제하는 중이에요…');
    const copyOne = async (x, parent, t) => {
      const n = await create({
        parent,
        kind: x.kind,
        title: t ?? x.title,
        icon: x.icon,
        cover: x.cover,
        props: copy(x.props),
        def: x.def && copy(x.def),
        settings: { ...x.settings, locked: undefined, verified: undefined },
        template: x.template,
        ord: t ? undefined : x.ord,
        ...(x.kind === 'page' ? { doc: x.id } : {}),
        ...(parent && x.access ? { access: copy(x.access) } : {}), // 일부만 보는 하위 페이지는 사본도 그 사람들만 본다
      });
      for (const k of kids(x.id)) await copyOne(k, n);
      return n;
    };
    try {
      go(await copyOne(p, p.parent, title(p) + ' 사본'));
      toast('복제했어요');
    } catch {}
  }
  async function trash(id) {
    const p = P.get(id),
      all = [p, ...under(id)];
    if (
      all.some(x => x.pub) &&
      !(await ask(
        '휴지통으로 옮길까요?',
        '웹에 게시된 페이지가 있어요. 휴지통에 있는 동안에는 외부에서 볼 수 없습니다.',
        '옮기기',
      ))
    )
      return;
    if (peekV && all.some(x => x.id === peekV.id)) closePeek();
    set(id, { trash: Date.now() });
    if (view.name === 'page' && all.some(x => x.id === view.id))
      go(p.parent && P.get(p.parent) && !gone(P.get(p.parent)) ? p.parent : 'home');
    toast('휴지통으로 옮겼어요', '되돌리기', () => set(id, { trash: null }));
  }
  async function info(id) {
    const p = P.get(id),
      d = await TN.openDoc(id),
      E = await TN.Ed(),
      t = Render.text(E.allBlocks(d.doc).main);
    d.close();
    const st = await api('GET', `pages/${id}/stats`).catch(() => []),
      sum = f => st.filter(f).reduce((a, x) => a + x.n, 0),
      week = V.ymd(new Date(Date.now() - 6 * 864e5));
    dialog(
      '페이지 정보',
      el(
        'dl.pprops',
        {},
        [
          ['글자 수', `${t.replace(/\s/g, '').length.toLocaleString()}자 (공백 포함 ${t.length.toLocaleString()}자)`],
          ['단어 수', (t.match(/\S+/g) || []).length.toLocaleString()],
          ['만든 사람', `${nameOf(p.by)}, ${rel(p.at)}`],
          ['마지막 편집', `${nameOf(p.uby)}, ${rel(p.uat)}`],
          ['팀원 조회', `${sum(x => x.viewer !== 'public')}번 (지난 7일 ${sum(x => x.viewer !== 'public' && x.day >= week)}번)`],
          ['본 사람', [...new Set(st.filter(x => x.viewer !== 'public').map(x => nameOf(x.viewer)))].join(', ') || '없음'],
          ...(p.pub ? [['게시 페이지 방문', `${sum(x => x.viewer === 'public')}번`]] : []),
        ].flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]),
      ),
    );
  }
  async function present(id) {
    const d = await TN.openDoc(id),
      E = await TN.Ed(),
      { main, frags } = E.allBlocks(d.doc);
    d.close();
    const sl = [[]];
    for (const b of main) {
      if (b.type === 'divider' || (b.type === 'heading' && b.props.level <= 2 && sl.at(-1).length)) sl.push([]);
      if (b.type !== 'divider') sl.at(-1).push(b);
    }
    const s = sl.filter(x => x.some(b => Render.plainOf(b.content) || b.children?.length || !Array.isArray(b.content))),
      opt = { frags, person: nameOf, tex: E.tex, page: i => ({ title: title(P.get(i)) }) };
    s.unshift(null);
    let n = 0;
    const box = el('div', { id: 'present', tabindex: '-1', role: 'dialog', 'aria-label': '발표' }),
      draw = () => {
        const b = el('div.prose');
        if (s[n]) b.innerHTML = Render.html(s[n], { ...opt, root: main });
        else b.append(el('h1', {}, title(P.get(id))), el('p', {}, nameOf(P.get(id).by)));
        box.replaceChildren(
          b,
          el(
            'footer',
            {},
            el('button.ib', { 'aria-label': '이전', onclick: () => mv(-1) }, '‹'),
            `${n + 1} / ${s.length}`,
            el('button.ib', { 'aria-label': '다음', onclick: () => mv(1) }, '›'),
            el('button.ib', { 'aria-label': '끝내기', onclick: end }, ic('x')),
          ),
        );
      },
      mv = k => {
        n = Math.max(0, Math.min(s.length - 1, n + k));
        draw();
      },
      end = () => {
        box.remove();
        document.exitFullscreen?.().catch(() => {});
      };
    box.onkeydown = e => {
      if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key)) mv(1);
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) mv(-1);
      else if (e.key === 'Escape') end();
    };
    draw();
    document.body.append(box);
    box.focus();
    box.requestFullscreen?.().catch(() => {});
  }
  async function history(id) {
    const l = await api('GET', `pages/${id}/versions`).catch(e => (tell(e), null));
    if (!l) return;
    if (!l.length)
      return dialog(
        '이전 버전',
        el('p', {}, '아직 이전 버전이 없어요. 고치는 동안 10분마다 바뀌기 전 내용이 저장되고, 최근 50개까지 남습니다.'),
      );
    const E = await TN.Ed(),
      show = async x => {
        const v = await api('GET', 'versions/' + x.id),
          doc = new E.Y.Doc();
        E.Y.applyUpdate(
          doc,
          Uint8Array.from(atob(v.state), c => c.charCodeAt(0)),
        );
        const b = E.allBlocks(doc),
          h = el('div.prose.vprev');
        h.innerHTML =
          Render.html(b.main, { frags: b.frags, person: nameOf, tex: E.tex, page: i => ({ title: title(P.get(i)) }) }) ||
          '<p>빈 페이지</p>';
        dialog(
          rel(x.created_at) + ' 버전',
          h,
          el(
            'div.acts',
            {},
            el('button.btn.quiet', { onclick: () => history(id) }, '목록으로'),
            canEdit(id)
              ? el(
                  'button.btn.go',
                  {
                    onclick: async () => {
                      closeDlg();
                      const d = await TN.openDoc(id);
                      E.replaceAll(d.doc, b.main, b.frags);
                      await d.flush();
                      d.close();
                      toast('이 버전으로 되돌렸어요');
                    },
                  },
                  '이 버전으로 되돌리기',
                )
              : null,
          ),
        );
      };
    dialog(
      '이전 버전',
      l.map(x => el('button.hit', { onclick: () => show(x) }, el('b', {}, rel(x.created_at)), el('span', {}, nameOf(x.by_id)))),
    );
  }

  /* ---------- 댓글 ---------- */
  function threads(id, l, reload, inline) {
    const by = new Map();
    for (const c of l) by.has(c.thread) ? by.get(c.thread).push(c) : by.set(c.thread, [c]);
    const can = level(id) >= 2;
    return el(
      'div.threads',
      {},
      [...by].map(([t, cs]) =>
        el(
          'section' + (cs[0].resolved ? '.done' : ''),
          {},
          cs[0].anchor?.quote ? el('blockquote', {}, cs[0].anchor.quote) : null,
          cs.map((c, i) =>
            el(
              'div.cmt',
              {},
              face(c.by, 26),
              el(
                'div',
                {},
                el(
                  'div.m',
                  {},
                  el('b', {}, nameOf(c.by)),
                  el('span', {}, rel(c.at), c.edited ? ' (고침)' : ''),
                  can
                    ? el(
                        'span.ca',
                        {},
                        !i
                          ? el(
                              'button.ib',
                              {
                                'aria-label': cs[0].resolved ? '다시 열기' : '해결',
                                onclick: () => api('PATCH', 'comments/' + c.id, { resolved: !cs[0].resolved }).then(reload, tell),
                              },
                              ic('check'),
                            )
                          : null,
                        el(
                          'button.ib',
                          {
                            'aria-label': '반응',
                            onclick: e =>
                              openMenu(
                                e.currentTarget,
                                ['👍', '❤️', '🎉', '😂', '👀', '✅'].map(x => ({
                                  label: x,
                                  run: () => api('PATCH', 'comments/' + c.id, { react: x }).then(reload, tell),
                                })),
                              ),
                          },
                          ic('smile'),
                        ),
                        c.by === TN.me.id || TN.me.role === 'admin'
                          ? el(
                              'button.ib',
                              {
                                'aria-label': '더 보기',
                                onclick: e =>
                                  openMenu(
                                    e.currentTarget,
                                    [
                                      c.by === TN.me.id && {
                                        label: '고치기',
                                        icon: 'edit',
                                        run: async () => {
                                          const v = await askText('댓글 고치기', '내용', c.body, '저장');
                                          if (v) api('PATCH', 'comments/' + c.id, { body: v }).then(reload, tell);
                                        },
                                      },
                                      {
                                        label: '지우기',
                                        icon: 'trash',
                                        run: async () => {
                                          if (
                                            await ask(
                                              '댓글을 지울까요?',
                                              !i && cs.length > 1 ? '답글까지 모두 지워집니다.' : '되돌릴 수 없어요.',
                                              '지우기',
                                            )
                                          )
                                            api('DELETE', 'comments/' + c.id).then(reload, tell);
                                        },
                                      },
                                    ].filter(Boolean),
                                  ),
                              },
                              ic('dots'),
                            )
                          : null,
                      )
                    : null,
                ),
                el('p', {}, c.body),
                Object.keys(c.reactions).length
                  ? el(
                      'div.rx',
                      {},
                      Object.entries(c.reactions).map(([x, u]) =>
                        el(
                          'button' + (u.includes(TN.me.id) ? '.on' : ''),
                          {
                            title: u.map(nameOf).join(', '),
                            onclick: () => api('PATCH', 'comments/' + c.id, { react: x }).then(reload, tell),
                          },
                          x,
                          ' ',
                          u.length,
                        ),
                      ),
                    )
                  : null,
              ),
            ),
          ),
          can && !cs[0].resolved
            ? writer(
                '답글',
                d => api('POST', `pages/${id}/comments`, { ...d, thread: t, anchor: cs[0].anchor }).then(reload, tell),
                true,
              )
            : null,
        ),
      ),
    );
  }
  function writer(ph, send, small) {
    const m = new Set(),
      t = el('textarea', { rows: 1, placeholder: ph + '. @로 팀원 부르기', 'aria-label': ph }),
      f = el(
        'form.cw' + (small ? '.sm' : ''),
        {
          onsubmit: e => {
            e.preventDefault();
            const b = t.value.trim();
            if (!b) return;
            const ids = TN.members.filter(x => b.includes('@' + x.name)).map(x => x.id);
            t.value = '';
            send({ body: b, mentions: ids });
          },
        },
        t,
        el('button.btn.go.sm', {}, '올리기'),
      );
    t.oninput = () => {
      t.style.height = 'auto';
      t.style.height = t.scrollHeight + 'px';
      const x = /(^|\s)@([^\s@]{0,12})$/.exec(t.value.slice(0, t.selectionStart));
      if (x) {
        const l = host.people(x[2]);
        if (l.length)
          openMenu(
            t,
            l.map(p => ({
              node: person(p.id),
              run: () => {
                const i = t.selectionStart;
                t.setRangeText('@' + p.name + ' ', i - x[2].length - 1, i, 'end');
                t.focus();
              },
            })),
            { keep: true },
          );
        else closeMenu();
      }
    };
    t.onkeydown = e => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) {
        e.preventDefault();
        f.requestSubmit();
      }
    };
    return f;
  }
  const ptabs = (id, on) =>
    el(
      'div.tabs',
      { role: 'tablist' },
      [
        ['comments', '댓글'],
        ['log', '변경 기록'],
      ].map(([k, l]) =>
        el(
          'button',
          { role: 'tab', 'aria-selected': String(k === on), onclick: () => (k === 'log' ? changes(id) : comments(id)) },
          l,
        ),
      ),
    );
  async function changes(id) {
    const pn = $('panel');
    try {
      const l = await Home.log(id);
      pn.dataset.id = id;
      pn.hidden = false;
      pn.dataset.tab = 'log';
      pn.replaceChildren(
        el('header', {}, ptabs(id, 'log'), el('button.ib', { 'aria-label': '닫기', onclick: () => (pn.hidden = true) }, ic('x'))),
        el('div.pb', {}, l),
      );
    } catch (e) {
      tell(e);
    }
  }
  let anchor = null;
  async function comments(id, a, keep) {
    if (a !== undefined || !keep) anchor = a || null;
    const pn = $('panel'),
      old = pn.querySelector('.cw.top textarea')?.value;
    let l;
    try {
      l = await api('GET', `pages/${id}/comments`);
    } catch (e) {
      return tell(e);
    }
    const re = () => comments(id, undefined, true),
      all = pn.dataset.all === '1',
      sh = l.filter(c => all || !l.find(x => x.id === c.thread)?.resolved);
    pn.dataset.id = id;
    pn.dataset.tab = '';
    pn.hidden = false;
    const w =
      level(id) >= 2
        ? writer(anchor ? '이 블록에 댓글' : '페이지에 댓글', d =>
            api('POST', `pages/${id}/comments`, { ...d, anchor }).then(() => {
              anchor = null;
              re();
            }, tell),
          )
        : null;
    w?.classList.add('top');
    pn.replaceChildren(
      el(
        'header',
        {},
        ptabs(id, 'comments'),
        el(
          'button.btn.sm.quiet',
          {
            onclick: () => {
              pn.dataset.all = all ? '' : '1';
              re();
            },
          },
          all ? '해결된 것 숨기기' : '해결된 것도',
        ),
        el('button.ib', { 'aria-label': '닫기', onclick: () => (pn.hidden = true) }, ic('x')),
      ),
      el(
        'div.pb',
        {},
        anchor?.quote ? el('blockquote', {}, anchor.quote) : null,
        w,
        sh.length ? threads(id, sh, re) : el('p.sub', {}, '아직 댓글이 없어요. 글자를 고르면 그 부분에도 댓글을 남길 수 있어요.'),
      ),
    );
    if (old) pn.querySelector('.cw.top textarea').value = old;
    if (a) pn.querySelector('.cw.top textarea')?.focus();
  }

  // 주소와 QR 코드. 휴대폰 카메라로 바로 열 수 있다
  const linkBox = (url, ...more) => {
    const q = el('div.qr', { hidden: true }),
      b = el(
        'button.btn',
        {
          'aria-expanded': 'false',
          onclick: async () => {
            if (!q.childNodes.length) q.innerHTML = (await import('/vendor/qr.js')).svg(url);
            q.hidden = !q.hidden;
            b.setAttribute('aria-expanded', String(!q.hidden));
          },
        },
        'QR',
      );
    return [
      el(
        'div.copy',
        {},
        el('input.field', { readonly: true, value: url, 'aria-label': '주소' }),
        el('button.btn', { onclick: () => TN.copyText(url) }, '복사'),
        b,
        ...more,
      ),
      q,
    ];
  };

  /* ---------- 공유, 게시 ---------- */
  const LN = { full: '전체 권한', edit: '편집', comment: '댓글', view: '보기', none: '없음' };
  function share(id, tab = 'team') {
    const p = P.get(id),
      full = level(id) === 4 || p.by === TN.me.id,
      from = path(p)
        .slice(0, -1)
        .reverse()
        .find(x => x.access),
      a = copy(p.access || from?.access || { team: 'edit', users: {} }),
      box = el('div');
    a.users ||= {};
    const save = () =>
        patch(id, { access: a }).then(
          () => toast('바꿨어요'),
          () => {},
        ),
      sel = (v, opts, on, l) => {
        const s = el(
          'select.field',
          { 'aria-label': l, disabled: full ? null : true, onchange: e => on(e.target.value) },
          opts.map(o => el('option', { value: o }, LN[o])),
        );
        s.value = v;
        return s;
      };
    const slug = el('input.field', {
        id: 'slug',
        value: p.pub?.slug || 'p-' + TN.rid(6),
        autocapitalize: 'off',
        spellcheck: 'false',
      }),
      url = p.pub && `${location.origin}/p/${p.pub.slug}`,
      err = el('p.sub', { role: 'alert' }),
      px = copy(p.pub || {}),
      chk = (l, k, d = true) =>
        el(
          'label.chk',
          {},
          el('input', {
            type: 'checkbox',
            checked: (px[k] ?? d) ? true : null,
            onchange: e => {
              px[k] = e.target.checked;
            },
          }),
          l,
        ),
      pub = async x => {
        try {
          P.set(id, await api('POST', `pages/${id}/publish`, { pub: x }));
          TN.changed();
          toast(x ? '게시했어요' : '게시를 취소했어요');
          share(id, 'web');
        } catch (e) {
          err.textContent = e.message;
        }
      };
    const draw = () =>
      box.replaceChildren(
        solo(P.get(id)) && full
          ? el(
              'div.srow',
              {},
              el('span.sub', {}, '지금은 나만 볼 수 있어요.'),
              el(
                'button.btn.go',
                {
                  onclick: () => {
                    a.team = 'edit';
                    save().then(() => share(id));
                  },
                },
                '팀에 공유',
              ),
            )
          : p.access
            ? ''
            : el(
                'p.sub',
                {},
                from
                  ? `‘${title(from)}’의 권한을 따르고 있어요. 아래에서 바꾸면 이 페이지만 따로 정해집니다.`
                  : '팀 모두가 편집할 수 있어요.',
              ),
        el(
          'div.srow',
          {},
          el('b', {}, '팀 전체'),
          sel(
            a.team || 'none',
            ['full', 'edit', 'comment', 'view', 'none'],
            v => {
              a.team = v;
              save();
            },
            '팀 전체 권한',
          ),
        ),
        ...Object.keys(a.users)
          .filter(u => TN.who(u))
          .map(u =>
            el(
              'div.srow',
              {},
              person(u),
              sel(
                a.users[u],
                ['full', 'edit', 'comment', 'view'],
                v => {
                  a.users[u] = v;
                  save();
                },
                nameOf(u) + ' 권한',
              ),
              full && u !== TN.me.id
                ? el(
                    'button.ib',
                    {
                      'aria-label': nameOf(u) + ' 빼기',
                      onclick: () => {
                        delete a.users[u];
                        save();
                        draw();
                      },
                    },
                    ic('x'),
                  )
                : null,
            ),
          ),
        full
          ? el(
              'div.acts',
              { style: 'justify-content:flex-start' },
              el(
                'button.btn.quiet',
                {
                  onclick: e =>
                    openMenu(
                      e.currentTarget,
                      TN.members
                        .filter(m => m.active && !a.users[m.id])
                        .map(m => ({
                          node: person(m.id),
                          run: () => {
                            a.users[m.id] = 'edit';
                            save();
                            draw();
                          },
                        })),
                    ),
                },
                ic('plus'),
                '사람 추가',
              ),
              el(
                'button.btn.quiet',
                {
                  onclick: async e => {
                    try {
                      const { url } = await api('POST', 'invites', { page: id, level: 'view' });
                      dialog(
                        '손님 초대 링크',
                        el(
                          'p',
                          {},
                          '이 링크로 가입한 사람은 이 페이지와 하위 페이지만 볼 수 있어요. 한 명이 한 번 쓸 수 있고 7일 뒤 만료됩니다.',
                        ),
                        linkBox(url),
                      );
                    } catch (x) {
                      tell(x);
                    }
                  },
                },
                '외부 손님 초대',
              ),
              el(
                'button.btn.quiet',
                {
                  onclick: () => {
                    a.team = 'none';
                    a.users = { [TN.me.id]: 'full' };
                    save();
                    draw();
                  },
                },
                ic('lock'),
                '나만 보기',
              ),
              p.access && p.parent
                ? el(
                    'button.btn.quiet',
                    {
                      onclick: () => {
                        patch(id, { access: null }).then(
                          () => share(id),
                          () => {},
                        );
                      },
                    },
                    '상위 권한 따르기',
                  )
                : null,
            )
          : '',
      );
    draw();
    const slugIn = () => slug.value.trim().toLowerCase().replace(/\s+/g, '-'),
      web = p.pub
        ? [
            linkBox(url, el('a.btn', { href: url, target: '_blank', id: 'puburl' }, '보기')),
            el('p.sub', {}, '고친 내용은 바로 반영돼요. ‘나만 보기’나 일부만 보게 한 하위 페이지는 밖에 보이지 않습니다.'),
            full
              ? el(
                  'details.more-set',
                  { open: px.open ? true : null },
                  el('summary', {}, '게시 설정'),
                  el('label', { for: 'slug' }, '주소'),
                  slug,
                  p.kind === 'page' ? chk('하위 페이지도 함께 보이기', 'kids') : null,
                  chk('위쪽에 하위 페이지 메뉴 보이기', 'nav'),
                  chk('구글 같은 검색 엔진에 나오게 하기', 'index', false),
                  el('label', { for: 'ptitle' }, '검색에 보일 제목과 설명 (비우면 자동)'),
                  el('input.field', {
                    id: 'ptitle',
                    value: px.title,
                    placeholder: title(p),
                    oninput: e => (px.title = e.target.value),
                  }),
                  el('input.field', {
                    value: px.desc,
                    'aria-label': '설명',
                    placeholder: '설명',
                    style: 'margin-top:6px',
                    oninput: e => (px.desc = e.target.value),
                  }),
                  el('label', { for: 'pth' }, '화면 색'),
                  (() => {
                    const s = el(
                      'select.field',
                      { id: 'pth', onchange: e => (px.theme = e.target.value || undefined) },
                      [
                        ['', '보는 사람 설정대로'],
                        ['light', '밝게'],
                        ['dark', '어둡게'],
                      ].map(([v, l]) => el('option', { value: v }, l)),
                    );
                    s.value = px.theme || '';
                    return s;
                  })(),
                  err,
                  el('div.acts', {}, el('button.btn.go', { onclick: () => pub({ ...px, slug: slugIn() }) }, '설정 저장')),
                )
              : null,
            full ? el('div.acts', {}, el('button.btn.quiet', { onclick: () => pub(null) }, '게시 취소')) : null,
          ]
        : [
            el('p', {}, '링크를 아는 사람은 누구나 로그인 없이 볼 수 있어요. 고친 내용은 바로 반영됩니다.'),
            full
              ? [
                  el('label', { for: 'slug' }, '주소'),
                  el('div.copy.pre', {}, el('span', {}, `${location.host}/p/`), slug),
                  under(id).length ? chk(`하위 페이지 ${under(id).length}개도 함께 보이기`, 'kids') : null,
                  err,
                  el(
                    'div.acts',
                    {},
                    el('button.btn.go', { onclick: () => pub({ ...px, slug: slugIn() }) }, ic('globe'), '게시하기'),
                  ),
                ]
              : el('p.sub', {}, '전체 권한이 있는 사람만 게시할 수 있어요.'),
          ];
    dialog(
      '공유',
      el(
        'div.tabs',
        { role: 'tablist' },
        [
          ['team', '사람과 권한'],
          ['web', p.pub ? '웹 게시 (켜짐)' : '웹에 게시'],
        ].map(([k, l]) => el('button', { role: 'tab', 'aria-selected': String(k === tab), onclick: () => share(id, k) }, l)),
      ),
      tab === 'team'
        ? [
            box,
            el(
              'div.copy.lnk',
              {},
              el('input.field', { readonly: true, value: `${location.origin}/#${id}`, 'aria-label': '팀원용 링크' }),
              el('button.btn', { onclick: () => TN.copyText(`${location.origin}/#${id}`) }, '링크 복사'),
            ),
          ]
        : web,
    );
  }

  /* ---------- 템플릿 ---------- */
  const H = (t, level = 2) => ({ type: 'heading', props: { level }, content: t }),
    T = t => ({ type: 'paragraph', content: t || '' }),
    B = t => ({ type: 'bulletListItem', content: t || '' }),
    C = t => ({ type: 'checkListItem', content: t || '' }),
    O = (n, color, group) => ({ id: DB.uid(), name: n, color, ...(group ? { group } : {}) }),
    md = () => {
      const d = new Date();
      return `${d.getMonth() + 1}월 ${d.getDate()}일`;
    };
  const vw = (type, name, def, x = {}) => ({ ...DB.newView(type, def), name, ...x }),
    mk = (props, views) => {
      const def = { props: [{ id: 'title', name: '이름', type: 'title' }, ...props], automations: [] };
      def.views = views(def);
      return def;
    };
  const TPL = [
    {
      name: '회의록',
      icon: '🗒',
      title: () => md() + ' 회의록',
      blocks: () => [
        T('일시: ' + V.fday(V.ymd(new Date()), 'full')),
        T('참석: '),
        H('안건'),
        { type: 'numberedListItem', content: '' },
        H('논의'),
        B(),
        H('결정한 것'),
        { type: 'callout', props: { icon: '✅', backgroundColor: 'green' }, content: '' },
        H('할 일'),
        C(),
        C(),
      ],
    },
    {
      name: '프로젝트 문서',
      icon: '🎯',
      blocks: () => [
        { type: 'callout', props: { icon: '🎯' }, content: '한 줄 목표: ' },
        H('배경'),
        T(),
        H('범위'),
        B('한다: '),
        B('하지 않는다: '),
        H('일정'),
        {
          type: 'table',
          content: {
            type: 'tableContent',
            headerRows: 1,
            rows: [
              ['단계', '담당', '마감'],
              ['', '', ''],
              ['', '', ''],
            ].map(cells => ({ cells })),
          },
        },
        H('위험과 대응'),
        B(),
        H('참고 자료'),
        B(),
      ],
    },
    {
      name: '업무 일지',
      icon: '📓',
      title: () => md() + ' 업무 일지',
      blocks: () => [H('오늘 한 일'), B(), H('내일 할 일'), C(), H('막힌 점'), B()],
    },
    {
      name: '주간 보고',
      icon: '📈',
      title: () => md() + ' 주간 보고',
      blocks: () => [
        H('이번 주 요약'),
        T(),
        H('끝낸 일'),
        B(),
        H('진행 중'),
        B(),
        H('다음 주 계획'),
        C(),
        H('도움이 필요한 일'),
        B(),
      ],
    },
    {
      name: '위키 첫 페이지',
      icon: '📚',
      blocks: () => [
        { type: 'toc' },
        H('처음 오셨나요'),
        B('꼭 알아야 할 것'),
        H('업무 방식'),
        B(),
        H('자주 묻는 질문'),
        { type: 'toggleListItem', content: '질문', children: [T('답')] },
      ],
    },
    {
      name: '1:1 면담',
      icon: '💬',
      title: () => md() + ' 1:1',
      blocks: () => [H('요즘 어때요'), T(), H('이야기할 것'), C(), H('다음까지 할 일'), C()],
    },
    {
      name: '할 일',
      db: true,
      icon: '✅',
      title: () => '할 일',
      def: () => {
        const s = {
            id: DB.uid(),
            name: '상태',
            type: 'status',
            options: [
              O('시작 전', 'gray', 'todo'),
              O('진행 중', 'blue', 'doing'),
              O('막힘', 'red', 'doing'),
              O('완료', 'green', 'done'),
            ],
          },
          d = { id: DB.uid(), name: '마감', type: 'date', fmt: 'rel' },
          w = { id: DB.uid(), name: '담당', type: 'person' },
          r = {
            id: DB.uid(),
            name: '우선순위',
            type: 'select',
            options: [O('높음', 'red'), O('보통', 'yellow'), O('낮음', 'gray')],
          };
        return mk([s, w, d, r], x => [
          vw('board', '상태별', x, { group: s.id }),
          vw('table', '전체', x),
          vw('table', '내 할 일', x, {
            filter: {
              all: [
                { p: w.id, op: 'has', v: '$me' },
                { p: s.id, op: 'isnt', v: '~done' },
              ],
            },
            sorts: [{ p: d.id }],
          }),
          vw('calendar', '캘린더', x, { date: d.id }),
          vw('chart', '현황', x, { chart: { kind: 'bar', x: w.id, s: s.id, fn: 'count' } }),
        ]);
      },
    },
    {
      name: '프로젝트 진행상황',
      db: true,
      icon: '🚀',
      title: () => '프로젝트',
      def: () => {
        const s = {
            id: DB.uid(),
            name: '상태',
            type: 'status',
            options: [
              O('계획', 'gray', 'todo'),
              O('진행 중', 'blue', 'doing'),
              O('막힘', 'red', 'doing'),
              O('완료', 'green', 'done'),
            ],
          },
          w = { id: DB.uid(), name: '책임자', type: 'person' },
          d = { id: DB.uid(), name: '기간', type: 'date' },
          p = { id: DB.uid(), name: '진행률', type: 'number', fmt: 'percent', bar: true },
          n = { id: DB.uid(), name: '한 줄 상황', type: 'text' },
          u = { id: DB.uid(), name: '최근 변경', type: 'etime', fmt: 'rel' };
        return mk([s, w, d, p, n, u], x => [
          vw('board', '진행상황', x, { group: s.id, show: [w.id, d.id, p.id, n.id] }),
          vw('timeline', '일정', x, { date: d.id }),
          vw('table', '표', x),
          vw('feed', '최근 소식', x, { sorts: [{ p: u.id, desc: true }], show: [s.id, w.id, n.id] }),
        ]);
      },
    },
    {
      name: '팀 업데이트',
      db: true,
      icon: '📣',
      title: () => '팀 업데이트',
      def: () => {
        const k = {
          id: DB.uid(),
          name: '종류',
          type: 'select',
          options: [O('진행', 'blue'), O('완료', 'green'), O('도움 필요', 'red'), O('공지', 'purple')],
        };
        return mk(
          [k, { id: DB.uid(), name: '올린 사람', type: 'cby' }, { id: DB.uid(), name: '올린 때', type: 'ctime', fmt: 'rel' }],
          x => [vw('feed', '피드', x, { show: [k.id] }), vw('table', '표', x)],
        );
      },
    },
    {
      name: '회의 목록',
      db: true,
      icon: '🗓',
      title: () => '회의',
      def: () => {
        const d = { id: DB.uid(), name: '일시', type: 'date' };
        return mk(
          [
            d,
            { id: DB.uid(), name: '참석자', type: 'person' },
            {
              id: DB.uid(),
              name: '종류',
              type: 'select',
              options: [O('정기', 'blue'), O('기획', 'purple'), O('외부', 'orange')],
            },
          ],
          x => [vw('calendar', '캘린더', x, { date: d.id }), vw('table', '목록', x, { sorts: [{ p: d.id, desc: true }] })],
        );
      },
    },
    {
      name: '신청 접수 양식',
      db: true,
      icon: '📝',
      title: () => '신청 접수',
      def: () => {
        const s = {
            id: DB.uid(),
            name: '처리',
            type: 'status',
            options: [O('접수', 'gray', 'todo'), O('확인 중', 'blue', 'doing'), O('완료', 'green', 'done')],
          },
          e = { id: DB.uid(), name: '이메일', type: 'email' },
          n = { id: DB.uid(), name: '내용', type: 'text' };
        return mk([s, e, n], x => [
          vw('form', '신청 양식', x, {
            questions: [{ p: 'title', label: '이름', req: true }, { p: e.id, req: true }, { p: n.id }, { p: s.id, off: true }],
          }),
          vw('board', '처리 현황', x, { group: s.id }),
        ]);
      },
    },
  ];
  async function useTpl(t, id, ed, x = {}) {
    const p = P.get(id);
    if (t.db)
      return go(await create({ kind: 'database', parent: p?.id ?? null, title: t.title(), icon: t.icon, def: t.def(), ...x }));
    if (!id) {
      id = await create({ title: t.title?.() || t.name, icon: t.icon, blocks: t.blocks(), ...x });
      return go(id);
    }
    set(id, { icon: p.icon || t.icon, ...(!p.title && t.title ? { title: t.title() } : {}) });
    if (ed) ed.replaceBlocks(ed.document, t.blocks());
    else {
      const d = await TN.openDoc(id);
      (await TN.Ed()).append(d.doc, t.blocks());
      d.close();
    }
  }
  const TD = {
    회의록: '안건, 논의, 결정, 할 일',
    '프로젝트 문서': '목표, 범위, 일정, 위험',
    '업무 일지': '오늘 한 일과 내일 할 일',
    '주간 보고': '직접 쓰는 주간 정리',
    '위키 첫 페이지': '목차와 자주 묻는 질문',
    '1:1 면담': '이야기할 것과 약속',
    '할 일': '상태별 보드, 내 할 일, 캘린더',
    '프로젝트 진행상황': '진행률, 일정, 한 줄 상황',
    '팀 업데이트': '소식을 피드로 쌓기',
    '회의 목록': '회의를 캘린더로',
    '신청 접수 양식': '로그인 없이 받는 양식과 처리 현황',
  };
  // x: 새로 만들 때 함께 정할 값(어디에 둘지)
  const gallery = (into = null, x = {}) => {
    const part = db => TPL.filter(t => !!t.db === db),
      grid = l =>
        el(
          'div.tgal',
          {},
          l.map(t =>
            el(
              'button',
              {
                onclick: () => {
                  closeDlg();
                  useTpl(t, into, into && cur?.id === into ? cur.ed : null, x).catch(() => {});
                },
              },
              el('span', {}, t.icon),
              el('b', {}, t.name),
              el('small', {}, TD[t.name] || ''),
            ),
          ),
        );
    dialog(
      '템플릿',
      el('h3.h3', {}, '문서'),
      grid(part(false)),
      into ? null : [el('h3.h3', {}, '데이터베이스'), grid(part(true))],
    );
  };

  /* ---------- 오늘 노트 ---------- */
  // 사람과 날짜로 번호를 정해 두어서, 여러 기기에서 열어도 하루에 하나만 생긴다
  async function today() {
    if (TN.me.role === 'guest') return;
    const box = 'day_' + TN.me.id,
      day = V.ymd(new Date()),
      id = `${box}_${day.replace(/-/g, '')}`,
      ready = async (i, d) => {
        const p = P.get(i);
        if (p?.trash) await patch(i, { trash: null });
        if (p) return;
        try {
          await create({ ...d, id: i });
        } catch (e) {
          if (e.code !== 'conflict') throw e;
          await TN.boot(); // 다른 기기에서 방금 만들었다
        }
      };
    try {
      await ready(box, { title: '오늘 노트', icon: '📅', access: TN.onlyMe() });
      await ready(id, {
        parent: box,
        title: V.fday(day, 'full'),
        ord: -Number(day.replace(/-/g, '')), // 최근 날짜가 위로
        blocks: TPL.find(t => t.name === '업무 일지').blocks(),
      });
      go(id);
    } catch {} // 까닭은 create와 patch가 알린다
  }

  /* ---------- 링크 미리보기 ---------- */
  if (HOVER) {
    const card = el('div', { id: 'hov', hidden: true }),
      got = new Map();
    let t = 0,
      on = null;
    document.body.append(card);
    const hide = () => {
        clearTimeout(t);
        on = null;
        card.hidden = true;
      },
      show = async (a, p) => {
        const r = a.getBoundingClientRect(),
          box = el('div.prose', {}, p.snippet ? el('p', {}, p.snippet) : ''),
          place = () => {
            const h = card.offsetHeight,
              below = innerHeight - r.bottom - 8;
            card.style.left = Math.max(8, Math.min(innerWidth - card.offsetWidth - 8, r.left)) + 'px';
            card.style.top = (h > below && r.top > below ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
          };
        card.replaceChildren(
          el('b', {}, icon(p), title(p)),
          el('small', {}, [path(p).slice(0, -1).map(title).join(' / '), TN.rel(p.uat)].filter(Boolean).join(' · ')),
          p.kind === 'database' ? el('p', {}, `행 ${rows(p.id).length}개`) : box,
        );
        card.hidden = false;
        place();
        if (p.kind === 'database') return;
        const key = p.id + p.uat + p.snippet;
        if (!got.has(key)) {
          if (got.size > 50) got.clear();
          got.set(
            key,
            api('GET', `pages/${p.id}?format=html`).then(
              x => x.html,
              () => (got.delete(key), null),
            ),
          );
        }
        const h = await got.get(key);
        if (on !== a || h === null) return;
        box.innerHTML = h || '<p>빈 페이지예요.</p>';
        place();
      };
    addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse') return;
      if (card.contains(e.target)) return clearTimeout(t);
      const a = e.target.closest?.('a.pl, .subp a, .backs a.hit');
      if (a === on && a) return clearTimeout(t);
      clearTimeout(t);
      const p = a && P.get(/^#([\w-]+)/.exec(a.getAttribute('href'))?.[1]);
      if (p && !gone(p))
        t = setTimeout(() => {
          if (!a.isConnected) return;
          on = a;
          show(a, p);
        }, 350);
      else if (on) t = setTimeout(hide, 250);
    });
    for (const k of ['pointerdown', 'scroll', 'keydown', 'hashchange'])
      addEventListener(k, e => !(e.target instanceof Node && card.contains(e.target)) && hide(), true);
  }

  /* ---------- 사이드바 ---------- */
  function side() {
    const nav = (id, i, l, n) =>
        el('a.nav', { href: '#' + id, 'aria-current': view.name === id ? 'page' : null }, ic(i), l, n ? el('em', {}, n) : null),
      un = TN.inbox.filter(n => !n.read).length;
    $('wsname').textContent = TN.workspace.name;
    document.title = (view.name === 'page' && P.get(view.id) ? title(P.get(view.id)) + ' - ' : '') + TN.workspace.name;
    $('nav').replaceChildren(
      el('button.nav', { onclick: search }, ic('search'), '검색', HOVER ? el('kbd', {}, 'Ctrl K') : null),
      nav('home', 'home', '홈'),
      TN.me.role === 'guest' ? '' : el('button.nav', { onclick: today }, ic('clock'), '오늘 노트'),
      nav('inbox', 'inbox', '알림함', un),
      nav('graph', 'graph', '그래프'),
    );
    const box = document.createDocumentFragment(),
      cid = view.name === 'page' ? view.id : null,
      up = new Set(cid ? path(P.get(cid)).map(x => x.id) : []);
    up.delete(cid);
    const row = (p, d, key) => {
      const ch = kids(p.id).filter(x => !x.template && p.kind !== 'database'),
        op =
          openSet.has(key + p.id) ||
          (up.has(p.id) && !openSet.has('x' + key + p.id) && ch.some(x => up.has(x.id) || x.id === cid)),
        can = canEdit(p.id);
      box.append(
        el(
          'div.row',
          {
            'data-id': p.id,
            'aria-current': p.id === cid ? 'page' : null,
            style: `padding-left:${d * 14}px`,
            draggable: HOVER && can ? 'true' : null,
          },
          el(
            'button.tw',
            {
              'aria-expanded': String(op),
              'aria-label': title(p) + ' 하위 페이지',
              onclick: () => {
                op
                  ? (openSet.delete(key + p.id), openSet.add('x' + key + p.id))
                  : (openSet.add(key + p.id), openSet.delete('x' + key + p.id));
                TN.store.set('open', [...openSet]);
                side();
              },
            },
            ic('chev'),
            icon(p),
          ),
          el('a', { href: '#' + p.id, draggable: 'false' }, title(p)),
          el('button.ib', { 'aria-label': title(p) + ' 메뉴', onclick: e => pageMenu(e.currentTarget, p.id) }, ic('dots')),
          can && p.kind !== 'database'
            ? el(
                'button.ib',
                {
                  'aria-label': title(p) + ' 안에 새 페이지',
                  onclick: () => {
                    openSet.add(key + p.id);
                    host.createPage({ parent: p.id });
                  },
                },
                ic('plus'),
              )
            : null,
        ),
      );
      if (op)
        ch.length
          ? ch.forEach(x => row(x, d + 1, key))
          : box.append(
              el(
                'p.none',
                { style: `padding-left:${d * 14 + 40}px` },
                p.kind === 'database' ? '행은 데이터베이스에서 보여요' : '하위 페이지가 없어요',
              ),
            );
    };
    const sec = (l, list, key, add) => {
      if (!list.length && !add) return;
      const k = 'sec-' + key,
        shut = openSet.has(k);
      box.append(
        el(
          'div.lab',
          {},
          el(
            'button',
            {
              'aria-expanded': String(!shut),
              onclick: () => {
                shut ? openSet.delete(k) : openSet.add(k);
                TN.store.set('open', [...openSet]);
                side();
              },
            },
            l,
          ),
          add ? el('button.ib', { 'aria-label': l + '에 추가', onclick: e => add(e.currentTarget) }, ic('plus')) : null,
        ),
      );
      if (!shut) list.forEach(p => row(p, 0, key));
    };
    const roots = kids(null).filter(p => !p.template),
      g = TN.me.role === 'guest',
      eff = p => p.access,
      priv = p => eff(p) && (eff(p).team || 'none') === 'none',
      mine = p => priv(p) && Object.keys(p.access.users || {}).filter(u => u !== TN.me.id).length === 0;
    sec(
      '즐겨찾기',
      (TN.prefs.fav || []).map(i => P.get(i)).filter(p => p && !gone(p)),
      'f',
    );
    if (!g)
      sec(
        '개인',
        roots.filter(p => p.kind !== 'space' && mine(p)),
        'p',
        a => newMenu(a, {}),
      );
    for (const s of roots.filter(p => p.kind === 'space'))
      sec(
        title(s),
        kids(s.id).filter(p => !p.template),
        s.id,
        a =>
          openMenu(
            a,
            [
              canEdit(s.id) && { label: '새 페이지', icon: 'plus', run: () => host.createPage({ parent: s.id }) },
              { label: '팀스페이스 열기', icon: 'team', run: () => go(s.id) },
              { label: '사람과 권한', icon: 'user', run: () => share(s.id) },
              canEdit(s.id) && {
                label: '이름 바꾸기',
                icon: 'edit',
                run: async () => {
                  const n = await askText('이름 바꾸기', '팀스페이스 이름', s.title, '저장');
                  if (n) set(s.id, { title: n });
                },
              },
            ].filter(Boolean),
          ),
      );
    const rest = roots.filter(p => p.kind !== 'space');
    if (!g)
      sec(
        '팀',
        rest.filter(p => !priv(p)),
        't',
        a => newMenu(a, { access: null }),
      );
    sec(
      '공유됨',
      rest.filter(p => (g ? true : priv(p) && !mine(p))),
      's',
    );
    $('scroll').replaceChildren(box);
    $('foot').replaceChildren(
      ...[
        !g && el('button.nav', { onclick: () => gallery() }, ic('copy'), '템플릿'),
        !g && el('button.nav', { onclick: () => importDlg(null) }, ic('in'), '가져오기'),
        nav('trash', 'trash', '휴지통'),
        el('button.nav', { onclick: () => settings() }, ic('gear'), '설정과 팀원'),
      ].filter(Boolean),
    );
    Phone.draw(view.name);
  }
  const newMenu = (at, x) =>
    openMenu(
      at,
      [
        { label: '빈 페이지', icon: 'page', run: () => host.createPage(x) },
        { label: '데이터베이스', icon: 'db', run: async () => go(await create({ kind: 'database', def: DB.newDef(), ...x })) },
        { label: '템플릿에서', icon: 'copy', run: () => gallery(null, x) },
        TN.me.role !== 'guest' &&
          'access' in x && {
            label: '팀스페이스',
            icon: 'team',
            run: async () => {
              const n = await askText('새 팀스페이스', '이름 (예: 디자인팀)', '', '만들기');
              if (n) go(await create({ kind: 'space', title: n, access: { team: 'edit', users: { [TN.me.id]: 'full' } } }));
            },
          },
      ].filter(Boolean),
    );
  {
    let drag = null;
    const Z = $('scroll'),
      clr = () => Z.querySelectorAll('.in,.up,.dn').forEach(n => n.classList.remove('in', 'up', 'dn')),
      zone = e => {
        const r = e.target.closest?.('.row');
        if (!r || !drag || r.dataset.id === drag || under(drag).some(p => p.id === r.dataset.id)) return null;
        const b = r.getBoundingClientRect(),
          y = (e.clientY - b.top) / b.height;
        return [r, y < 0.28 ? 'up' : y > 0.72 ? 'dn' : 'in'];
      };
    Z.addEventListener('dragstart', e => {
      drag = e.target.closest?.('.row')?.dataset.id;
      e.dataTransfer.setData('text/plain', drag || '');
    });
    Z.addEventListener('dragover', e => {
      const z = zone(e);
      clr();
      if (z) {
        e.preventDefault();
        z[0].classList.add(z[1]);
      }
    });
    Z.addEventListener('dragend', () => {
      drag = null;
      clr();
    });
    Z.addEventListener('drop', e => {
      const z = zone(e);
      clr();
      if (!z) return;
      e.preventDefault();
      const t = P.get(z[0].dataset.id),
        id = drag;
      drag = null;
      if (z[1] === 'in') return moveIn(id, t.id);
      const l = kids(t.parent && P.has(t.parent) ? t.parent : null).filter(p => p.id !== id),
        i = l.findIndex(p => p.id === t.id) + (z[1] === 'dn' ? 1 : 0),
        a = l[i - 1]?.ord,
        b = l[i]?.ord;
      set(id, {
        ...(P.get(id).parent !== t.parent ? { parent: t.parent } : {}),
        ord: a == null ? (b ?? 1) - 1 : b == null ? a + 1 : (a + b) / 2,
      });
    });
  }

  /* ---------- 홈, 알림함, 휴지통 ---------- */
  const NK = {
    mention: '님이 나를 불렀어요',
    comment: '님이 댓글을 남겼어요',
    assign: '님이 나를 담당자로 정했어요',
    auto: '자동화 알림',
    remind: '미리 알림',
    form: '양식에 새 응답이 왔어요',
    access: '님이 이 페이지를 보고 싶어 해요',
    update: '님이 바꿨어요',
  };
  function inboxV(b) {
    const l = TN.inbox,
      rd = (ids, x = {}) => {
        TN.inbox = l.map(n => (!ids || ids.includes(n.id) ? { ...n, read: x.unread ? null : Date.now() } : n));
        quiet(api('POST', 'inbox', ids ? { ids, ...x } : { all: true }));
      };
    b.replaceChildren(
      el(
        'div.narrow',
        {},
        el(
          'div.hd',
          {},
          el('h1', {}, '알림함'),
          l.some(n => !n.read) ? el('button.btn.quiet', { onclick: () => rd(null) }, '모두 읽음') : null,
          el('button.btn.quiet', { onclick: () => settings('push') }, '알림 설정'),
        ),
        l.length
          ? l.map(n =>
              el(
                'div.ntf' + (n.read ? '' : '.new'),
                {},
                n.actor ? face(n.actor, 30) : el('span.face', { style: '--s:30px' }, ic(n.kind === 'remind' ? 'clock' : 'bolt')),
                el(
                  'button',
                  {
                    onclick: () => {
                      rd([n.id]);
                      if (n.page) {
                        go(n.page);
                        if (['mention', 'comment'].includes(n.kind)) comments(n.page);
                        if (n.kind === 'access') setTimeout(() => share(n.page), 300);
                      }
                    },
                  },
                  el('b', {}, n.actor && !['auto'].includes(n.kind) ? nameOf(n.actor) + NK[n.kind] : NK[n.kind]),
                  el('span', {}, [n.page && P.get(n.page) ? title(P.get(n.page)) : '', n.body].filter(Boolean).join(' · ')),
                  el('small', {}, rel(n.at)),
                ),
                el(
                  'button.ib',
                  { 'aria-label': n.read ? '안 읽음으로' : '읽음으로', onclick: () => rd([n.id], { unread: !!n.read }) },
                  ic('check'),
                ),
              ),
            )
          : el(
              'div.empty.lite',
              {},
              ic('inbox'),
              el('h2', {}, '새 소식이 없어요'),
              el('p', {}, '누가 나를 부르거나, 담당자로 정하거나, 댓글을 달면 여기에 와요.'),
            ),
      ),
    );
  }
  function trashV(b) {
    const l = [...P.values()].filter(p => p.trash).sort((x, y) => y.trash - x.trash);
    b.replaceChildren(
      el(
        'div.narrow',
        {},
        el('div.hd', {}, el('h1', {}, '휴지통')),
        l.length ? el('p.sub', {}, '되살리거나 완전히 지울 수 있어요. 완전히 지우면 복구할 수 없습니다.') : null,
        l.length
          ? l.map(p =>
              el(
                'div.li',
                {},
                el('span', {}, icon(p), ' ', title(p)),
                el('small', {}, rel(p.trash)),
                canEdit(p.id)
                  ? el(
                      'button.btn.quiet.sm',
                      {
                        onclick: () => {
                          set(p.id, {
                            trash: null,
                            ...(p.parent && P.get(p.parent) && gone(P.get(p.parent)) ? { parent: null } : {}),
                          });
                          toast('되살렸어요');
                        },
                      },
                      '되살리기',
                    )
                  : null,
                level(p.id) === 4
                  ? el(
                      'button.btn.quiet.sm',
                      {
                        onclick: async () => {
                          const n = under(p.id).length;
                          if (
                            await ask(
                              '완전히 지울까요?',
                              `‘${title(p)}’${n ? `와 그 안의 페이지 ${n}개` : ''}를 지웁니다. 되돌릴 수 없어요.`,
                              '완전히 지우기',
                            )
                          )
                            api('DELETE', 'pages/' + p.id).then(() => toast('지웠어요'), tell);
                        },
                      },
                      '지우기',
                    )
                  : null,
              ),
            )
          : el(
              'div.empty.lite',
              {},
              ic('trash'),
              el('h2', {}, '비어 있어요'),
              el('p', {}, '지운 페이지는 여기에 모이고, 되살리거나 완전히 지울 수 있어요.'),
            ),
      ),
    );
  }

  /* ---------- 검색 ---------- */
  function search() {
    let n = 0,
      i = 0,
      by = '',
      since = 0,
      only = false;
    const q = el('input.field', { id: 'sq', placeholder: '페이지, 데이터베이스, 내용 찾기', autocomplete: 'off' }),
      box = el('div.sres'),
      mark = () =>
        [...box.querySelectorAll('.hit')].forEach((x, k) => {
          x.classList.toggle('on', k === i);
          if (k === i) x.scrollIntoView({ block: 'nearest' });
        }),
      row = (p, t) =>
        el(
          'a.hit',
          { href: '#' + p.id, onclick: closeDlg },
          el('b', {}, icon(p), hi(title(p))),
          el('span', {}, hi([t, path(p).slice(0, -1).map(title).join(' / ')].filter(Boolean).join(' · '))),
        ),
      hi = t => {
        const s = q.value.trim(),
          k = s ? t.toLowerCase().indexOf(s.toLowerCase()) : -1;
        return k < 0 ? t : [t.slice(0, k), el('mark', {}, t.slice(k, k + s.length)), t.slice(k + s.length)];
      };
    const draw = async () => {
      const k = ++n,
        s = q.value.trim();
      i = 0;
      if (!s) {
        box.replaceChildren(
          ...(TN.prefs.recent || [])
            .map(x => P.get(x))
            .filter(p => p && !gone(p))
            .slice(0, 8)
            .map(p => row(p)),
        );
        return mark();
      }
      const fast = [...P.values()]
        .filter(p => !gone(p) && !p.template && V.hit(title(p), s) && (!by || p.by === by) && p.uat >= since)
        .sort((a, b) => b.uat - a.uat)
        .slice(0, 12);
      box.replaceChildren(...fast.map(p => row(p)));
      mark();
      if (only) return;
      const r = await api(
        'GET',
        `search?q=${encodeURIComponent(s)}${by ? '&by=' + by : ''}${since ? '&since=' + since : ''}`,
      ).catch(() => []);
      if (k !== n) return;
      const seen = new Set(fast.map(p => p.id));
      box.append(...r.filter(x => P.has(x.id) && !seen.has(x.id)).map(x => row(P.get(x.id), x.text)));
      if (!box.childNodes.length) box.append(el('p.sub', { style: 'padding:12px' }, '찾는 내용이 없어요.'));
      mark();
    };
    const S = (l, o, on) =>
      el(
        'select.field',
        {
          'aria-label': l,
          onchange: e => {
            on(e.target.value);
            draw();
          },
        },
        o.map(([v, t]) => el('option', { value: v }, t)),
      );
    let deb = 0;
    q.oninput = () => {
      clearTimeout(deb);
      deb = setTimeout(draw, 90);
    };
    q.onkeydown = e => {
      if (e.isComposing) return;
      const h = box.querySelectorAll('.hit');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        i = Math.max(0, Math.min(h.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
        mark();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        h[i]?.click();
      }
    };
    $('app').classList.remove('open');
    dialog(
      '검색',
      q,
      el(
        'div.sfil',
        {},
        S('만든 사람', [['', '누구나'], ...TN.members.map(m => [m.id, m.name])], v => (by = v)),
        S(
          '기간',
          [
            ['0', '언제든'],
            ['1', '오늘'],
            ['7', '지난 7일'],
            ['30', '지난 30일'],
          ],
          v => (since = +v ? Date.now() - v * 864e5 : 0),
        ),
        S(
          '범위',
          [
            ['', '제목과 내용'],
            ['1', '제목만'],
          ],
          v => (only = !!v),
        ),
      ),
      box,
    );
    draw();
    q.focus();
  }

  /* ---------- 가져오기, 내보내기 ---------- */
  const safe = s =>
    s
      .replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || '제목 없음';
  const exportMenu = (at, id) => {
    const p = P.get(id),
      all = under(id).length;
    openMenu(
      at,
      [
        p.kind === 'database'
          ? { label: 'CSV', icon: 'out', run: () => TN.download(safe(title(p)) + '.csv', '\uFEFF' + DB.toCSV(p, rows(id))) }
          : { label: '마크다운', icon: 'out', run: async () => TN.download(safe(title(p)) + '.md', await mdOf(id)) },
        p.kind === 'page' && {
          label: 'HTML',
          icon: 'out',
          run: async () => {
            const b = await api('GET', `pages/${id}?format=html`);
            TN.download(
              safe(title(p)) + '.html',
              `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${Render.esc(title(p))}</title><style>body{max-width:760px;margin:40px auto;padding:0 20px;font:17px/1.75 system-ui,sans-serif}img,iframe{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:6px 10px}</style><h1>${Render.esc(title(p))}</h1>${b.html}</html>`,
            );
          },
        },
        p.kind === 'page' && {
          label: 'PDF (인쇄)',
          icon: 'out',
          run: () => {
            if (view.id !== id) go(id);
            setTimeout(() => print(), 400);
          },
        },
        all && { label: `하위 페이지까지 모두 (${all + 1}개, zip)`, icon: 'out', run: () => zipAll([p, ...under(id)], title(p)) },
      ].filter(Boolean),
    );
  };
  const mdOf = async id => {
    const b = await api('GET', `pages/${id}?format=md`);
    return `# ${title(P.get(id))}\n\n${b.markdown}`;
  };
  async function zipAll(l, name) {
    l = l.filter(p => !gone(p));
    toast(`${l.length}개를 모으는 중이에요…`);
    const used = new Set(),
      files = [];
    for (const p of l) {
      const base = path(p)
        .map(x => safe(title(x)))
        .join('/');
      let n = base,
        i = 2;
      while (used.has(n.toLowerCase())) n = `${base} ${i++}`;
      used.add(n.toLowerCase());
      try {
        files.push(
          p.kind === 'database'
            ? { name: n + '.csv', data: '\uFEFF' + DB.toCSV(p, rows(p.id)) }
            : { name: n + '.md', data: await mdOf(p.id) },
        );
      } catch {}
    }
    TN.download(`${safe(name)} ${V.ymd(new Date())}.zip`, Zip.make(files));
  }
  function importDlg(parent) {
    const run = async fs => {
      if (!fs.length) return;
      closeDlg();
      toast('가져오는 중이에요…');
      try {
        const n = await importFiles(fs, parent);
        toast(`페이지 ${n.n}개를 가져왔어요` + (n.skip ? `. 캔버스·베이스 파일 ${n.skip}개는 넣지 못했어요` : ''));
      } catch (e) {
        console.error(e);
        toast('가져오지 못했어요: ' + (e.message || ''));
      }
    };
    dialog(
      '가져오기',
      el('p', {}, '노션에서 ‘마크다운 및 CSV’로 내보낸 zip, 옵시디언 노트, 엑셀에서 저장한 CSV를 그대로 넣을 수 있어요.'),
      el(
        'div.igrid',
        {},
        [
          ['노션 zip', '.zip'],
          ['마크다운·옵시디언', '.md,.markdown,.txt'],
          ['CSV 표', '.csv'],
          ['HTML', '.html,.htm'],
        ].map(([l, a]) => el('button.btn', { onclick: async () => run(await TN.pickFile(a, true)) }, l)),
      ),
      el(
        'p.sub',
        { style: 'margin-top:14px' },
        '한 번에 여러 파일을 고를 수 있고, [[문서 이름]] 연결도 이어집니다. 컨플루언스·구글 문서·에버노트는 HTML로, 트렐로·아사나·먼데이는 CSV로 내보내서 넣으세요.',
      ),
    );
  }
  async function importFiles(fs, parent) {
    const E = await TN.Ed();
    let files = [];
    for (const f of fs)
      /\.zip$/i.test(f.name) ? files.push(...(await Zip.read(await f.arrayBuffer()))) : files.push({ name: f.name, blob: f });
    for (let i = 0; i < files.length; i++)
      if (/\.zip$/i.test(files[i].name)) files.push(...(await Zip.read(await files[i].blob.arrayBuffer())));
    files = files.filter(f => !/(^|\/)(__MACOSX|\.DS_Store|\.obsidian)/.test(f.name) && !/\.zip$/i.test(f.name));
    const strip = s =>
        s
          .replace(/\.(md|markdown|txt|html?|csv)$/i, '')
          .replace(/[ _-]?[0-9a-f]{32}(_all)?$/i, '')
          .replace(/_all$/, '')
          .trim(),
      base = s => s.split('/').pop(),
      docs = files.filter(f => /\.(md|markdown|txt|html?)$/i.test(f.name)),
      csvs = files.filter(f => /\.csv$/i.test(f.name)),
      keys = new Set(csvs.filter(f => /_all\.csv$/i.test(f.name)).map(f => f.name.replace(/_all\.csv$/i, '.csv'))),
      dirs = new Map(),
      byName = new Map();
    for (const p of P.values()) if (!gone(p)) byName.set(title(p), p.id);
    let n = 0;
    const parentFor = f => {
        const d = f.name.split('/').slice(0, -1).join('/');
        for (let x = d; x; x = x.split('/').slice(0, -1).join('/')) if (dirs.has(x)) return dirs.get(x);
        return parent;
      },
      depth = f => f.name.split('/').length,
      dbRows = new Map();
    const mark = (d, id) => {
        dirs.set(d, id);
        dirs.set(d.replace(/ [0-9a-f]{32}$/, ''), id);
      },
      list = []; // 얕은 것부터 만들어야 하위 항목이 제자리로 간다
    for (const f of [...csvs.filter(f => !keys.has(f.name)), ...docs].sort((a, b) => depth(a) - depth(b))) {
      const nm = strip(base(f.name)),
        par = parentFor(f);
      n++;
      if (/\.csv$/i.test(f.name)) {
        const id = await DB.importCSV(await f.blob.text(), { name: nm, parent: par });
        if (id) {
          mark(f.name.replace(/(_all)?\.csv$/i, ''), id);
          byName.set(nm, id);
          dbRows.set(id, new Map(rows(id).map(r => [title(r), r.id])));
        }
        continue;
      }
      const hit = dbRows.get(par)?.get(nm),
        id = hit || (await create({ parent: par, title: nm }));
      mark(f.name.replace(/\.[^.]+$/, ''), id);
      byName.set(nm, id);
      list.push({ f, id, nm, hit });
    }
    // 별칭으로 적은 연결도 이어지도록, 본문을 바꾸기 전에 모든 노트의 속성부터 읽는다
    for (const x of list) {
      x.text = await x.f.blob.text();
      if (/\.html?$/i.test(x.f.name)) continue;
      const { props, aliases, text } = Obs.front(x.text);
      x.text = text;
      x.head = Obs.table(props, x.nm);
      for (const a of aliases) if (!byName.has(a)) byName.set(a, x.id);
    }
    const img = new Map(files.filter(f => /\.(png|jpe?g|gif|webp|pdf|mp4|mp3)$/i.test(f.name)).map(f => [f.name, f])),
      up = new Map(),
      fileUrl = async (f, u, id) => {
        try {
          u = decodeURIComponent(u);
        } catch {}
        if (/^[a-z]+:/i.test(u)) return u;
        const dir = f.name.split('/').slice(0, -1),
          full = [...dir, ...u.split('/')]
            .reduce((a, x) => (x === '..' ? a.pop() : x !== '.' && x && a.push(x), a), [])
            .join('/'),
          g = img.get(full) || [...img.values()].find(x => base(x.name) === base(u));
        if (!g) return u;
        if (!up.has(g.name)) up.set(g.name, (await TN.upload(new File([g.blob], base(g.name)), id)).url);
        return up.get(g.name);
      };
    for (const { f, id, nm, hit, text, head = '' } of list) {
      let t = text;
      const isMd = !/\.html?$/i.test(f.name);
      if (isMd) {
        // 첫 제목이 페이지 이름과 같으면 뺀다. 노션은 파일 이름에서 특수문자를 지우므로 달라도 같은 것으로 본다
        const notion = /[0-9a-f]{32}\.\w+$/i.test(f.name);
        t = t.replace(/^#\s+.*(?:\n+|$)/, m => (strip(m.replace(/^#\s+/, '').trim()) === nm || (notion && !hit) ? '' : m));
        if (hit) t = t.replace(/^(?:[^\n:]{1,40}: .*\r?\n)+\r?\n/, '');
        t = head + Obs.links(t, nm);
      }
      let blocks = isMd
        ? await E.fromMarkdown(t)
        : await E.fromHTML(new DOMParser().parseFromString(t, 'text/html').body.innerHTML);
      const ref = u => {
        const o = Obs.target(u);
        if (o) return byName.get(o.name) || byName.get(base(o.name));
        try {
          u = decodeURIComponent(u);
        } catch {}
        if (/\.(md|html|csv)$/i.test(u) && !/^https?:/.test(u)) {
          const x = strip(base(u));
          return byName.get(x) || dirs.get([...f.name.split('/').slice(0, -1), u].join('/').replace(/\.[^.]+$/, ''));
        }
        return null;
      };
      const fix = async bs => {
        const inl = l =>
          l.flatMap(c => {
            if (c.type !== 'link') return [c];
            const r = ref(c.href),
              o = Obs.target(c.href);
            return r
              ? [{ type: 'pageref', props: { page: r, label: Render.plainOf(c.content), head: o?.head || '' } }]
              : o
                ? c.content
                : [c];
          });
        for (const b of bs) {
          if (b.props?.url) {
            const u = b.props.url,
              k = b.type === 'image' && { pdf: 'file', mp4: 'video', mp3: 'audio' }[/\.(\w+)$/.exec(u)?.[1].toLowerCase()];
            b.props.url = await fileUrl(f, u, id);
            if (k) {
              b.type = k;
              b.props = { url: b.props.url, name: decodeURI(base(u)), caption: b.props.caption || '' };
            }
          }
          if (Array.isArray(b.content)) {
            // 한 줄에 ![[노트]]만 있으면 페이지 연결 블록으로 넣는다
            const l = b.content.filter(c => c.type !== 'text' || c.text.trim()),
              o = b.type === 'paragraph' && l.length === 1 && l[0].type === 'link' && Obs.target(l[0].href);
            if (o?.embed && !o.head && ref(l[0].href)) {
              b.type = 'subpage';
              b.props = { page: ref(l[0].href) };
              delete b.content;
            } else b.content = inl(b.content);
          } else if (b.type === 'table')
            for (const r of b.content.rows)
              r.cells = r.cells.map(c => (Array.isArray(c) ? inl(c) : c?.content ? { ...c, content: inl(c.content) } : c));
          if (b.children) await fix(b.children);
        }
      };
      await fix(blocks);
      const d = await TN.openDoc(id);
      E.append(d.doc, blocks);
      await d.flush();
      d.close();
    }
    if (list.length === 1) go(list[0].id);
    return { n, skip: files.filter(f => /\.(canvas|base)$/i.test(f.name)).length };
  }

  /* ---------- 설정 ---------- */
  const MAIN = [
    ['#efefed', '무채색'],
    ['#b8f5d0', '민트'],
    ['#c5defd', '하늘'],
    ['#dcd2ff', '라벤더'],
    ['#ffd3c2', '살구'],
    ['#ffe89a', '레몬'],
    ['#1f2023', '먹색'],
    ['#2f5bea', '파랑'],
  ];
  async function settings(tab = 'me') {
    const me = TN.me,
      ad = me.role === 'admin',
      T = [
        ['me', '내 계정', 'user'],
        ['look', '화면', 'eye'],
        ['push', '알림', 'inbox'],
        ...(ad ? [['space', '공간', 'home']] : []),
        ['team', '팀원', 'team'],
        ['api', 'API', 'code'],
        ...(ad ? [['log', '활동 기록', 'clock']] : []),
      ],
      b = el('div'),
      nav = el(
        'div.tabs',
        {},
        T.map(([k, l, i]) => el('button', { 'aria-selected': String(k === tab), onclick: () => settings(k) }, ic(i), l)),
      ),
      link = async (d, l) => {
        try {
          const { url } = await api('POST', 'invites', d);
          dialog(
            l,
            el('p', {}, '한 명이 한 번 쓸 수 있고 7일 뒤 만료됩니다.'),
            linkBox(url),
            el('div.acts', {}, el('button.btn.quiet', { onclick: () => settings('team') }, '돌아가기')),
          );
        } catch (e) {
          tell(e);
        }
      },
      up = (id, d) => api('PATCH', 'members/' + id, d).then(() => setTimeout(() => settings('team'), 150), tell);
    if (tab === 'me') {
      const n = el('input.field', { id: 'mn', value: me.name });
      let c = me.color;
      b.append(
        el('label', { for: 'mn' }, '이름'),
        n,
        el('label', {}, '내 색'),
        el(
          'div.covers',
          {},
          TN.PALETTE.map(x =>
            el('button' + (x === c ? '.on' : ''), {
              style: 'background:' + x,
              'aria-label': x,
              onclick: e => {
                c = x;
                b.querySelectorAll('.covers button').forEach(y => y.classList.toggle('on', y === e.currentTarget));
              },
            }),
          ),
        ),
        el('p.sub', { style: 'margin-top:10px' }, me.email),
        el('label', {}, '2단계 인증'),
        el(
          'div.srow',
          {},
          el(
            'span.sub',
            {},
            TN.who(me.id)?.tf
              ? '켜져 있어요. 로그인할 때 인증 앱의 숫자를 한 번 더 확인해요.'
              : '비밀번호가 새어 나가도 휴대폰 없이는 로그인할 수 없게 해요.',
          ),
          el('button.btn', { onclick: twoStep }, TN.who(me.id)?.tf ? '끄기' : '켜기'),
        ),
        el(
          'div.acts',
          {},
          el(
            'button.btn.quiet',
            {
              onclick: async () => {
                await fetch('/logout', { method: 'POST' });
                location.href = '/login';
              },
            },
            '로그아웃',
          ),
          el(
            'button.btn.quiet',
            {
              onclick: password,
            },
            '비밀번호 바꾸기',
          ),
          el(
            'button.btn.go',
            {
              onclick: () =>
                api('PATCH', 'me', { name: n.value, color: c }).then(async () => {
                  await TN.boot();
                  toast('저장했어요');
                }, tell),
            },
            '저장',
          ),
        ),
      );
    }
    if (tab === 'look') {
      const t = TN.store.get('theme', ''),
        now = TN.workspace.color || MAIN[0][0],
        put = c => api('PATCH', 'workspace', { color: c }).then(() => setTimeout(() => settings('look'), 150), tell);
      if (ad)
        b.append(
          el('label', {}, '메인 색 (팀 모두에게 적용)'),
          el(
            'div.covers',
            {},
            MAIN.map(([c, l]) =>
              el(
                'button' + (c === now ? '.on' : ''),
                {
                  style: `background:${c};color:${['먹색', '파랑'].includes(l) ? '#fff' : '#0b0b0b'};font-size:14px;font-weight:600`,
                  onclick: () => put(c),
                },
                l,
              ),
            ),
          ),
          el(
            'label.chk',
            {},
            el('input', {
              type: 'color',
              value: now,
              'aria-label': '메인 색 직접 고르기',
              style: 'width:48px;height:34px;padding:0;border:0;background:none',
              onchange: e => put(e.target.value),
            }),
            '직접 고르기',
          ),
        );
      b.append(
        el('label', {}, '화면 색'),
        el(
          'div.chips',
          {},
          [
            ['', '기기 설정대로'],
            ['light', '밝게'],
            ['dark', '어둡게'],
          ].map(([v, l]) =>
            el(
              'button.chip' + (v === t ? '.on' : ''),
              {
                onclick: () => {
                  TN.store.set('theme', v);
                  v ? (document.documentElement.dataset.theme = v) : delete document.documentElement.dataset.theme;
                  settings('look');
                },
              },
              l,
            ),
          ),
        ),
        el('label', {}, HOVER ? '단축키' : '빨리 쓰는 법'),
        el(
          'dl.pprops.keys',
          {},
          [
            ...(HOVER
              ? [
                  ['Ctrl K', '검색'],
                  ['Ctrl Alt N', '새 페이지'],
                  ['Ctrl Alt D', '오늘 노트'],
                  ['Ctrl \\', '사이드바 접기'],
                ]
              : []),
            ['/', '블록 넣기'],
            ['@ 또는 [[', '사람, 페이지, 날짜'],
            ['# ## ###', '제목'],
            ['- 또는 *', '글머리 목록'],
            ['1.', '번호 목록'],
            ['[]', '할 일'],
            ['>', '인용'],
            ['```', '코드'],
            ['Tab', '안으로 넣기'],
          ].flatMap(([a, x]) => [el('dt', {}, el('kbd', {}, a)), el('dd', {}, x)]),
        ),
      );
    }
    if (tab === 'push') await pushTab(b);
    if (tab === 'space') {
      const n = el('input.field', { id: 'wn', value: TN.workspace.name, maxlength: 40 }),
        pubs = [...P.values()].filter(p => p.pub && !gone(p));
      b.append(
        el('label', { for: 'wn' }, '팀 이름'),
        el(
          'div.copy',
          {},
          n,
          el(
            'button.btn.go',
            {
              onclick: () =>
                n.value.trim() && api('PATCH', 'workspace', { name: n.value.trim() }).then(() => toast('저장했어요'), tell),
            },
            '저장',
          ),
        ),
        el('label', {}, `웹에 게시한 페이지 ${pubs.length}개`),
        ...(pubs.length
          ? pubs.map(p =>
              el(
                'div.li',
                {},
                el('span', {}, icon(p), ' ', title(p), el('small', { style: 'display:block' }, '/p/' + p.pub.slug)),
                el('button.btn.quiet.sm', { onclick: () => share(p.id, 'web') }, '관리'),
              ),
            )
          : [el('p.sub', {}, '페이지 오른쪽 위 공유 → 웹에 게시에서 켤 수 있어요.')]),
        pubs.length
          ? el('p.sub', { style: 'margin-top:8px' }, el('a', { href: '/site', target: '_blank' }, '게시한 페이지 모아 보기'))
          : '',
        el('label', {}, '자료 전체'),
        el(
          'div.acts',
          { style: 'justify-content:flex-start;margin-top:0' },
          el(
            'button.btn',
            {
              onclick: () =>
                zipAll(
                  [...P.values()].filter(p => !p.template),
                  TN.workspace.name,
                ),
            },
            ic('out'),
            '전체 내보내기 (zip)',
          ),
          el('button.btn', { onclick: () => importDlg(null) }, ic('in'), '가져오기'),
        ),
      );
    }
    if (tab === 'team')
      b.append(
        ad
          ? el(
              'div.acts',
              { style: 'justify-content:flex-start;margin-top:4px' },
              el('button.btn.go', { onclick: () => link({}, '팀원 초대 링크') }, '팀원 초대'),
              el('button.btn', { onclick: () => link({ role: 'admin' }, '관리자 초대 링크') }, '관리자 초대'),
            )
          : '',
        ...TN.members.map(m =>
          el(
            'div.li',
            {},
            face(m.id, 28),
            el('span', {}, m.name, el('small', { style: 'display:block' }, m.email)),
            m.tf ? el('small.tf', { title: '2단계 인증을 켠 사람' }, ic('lock')) : null,
            el('small', {}, m.active ? { admin: '관리자', member: '팀원', guest: '손님' }[m.role] : '사용 중지'),
            ad && m.id !== me.id
              ? el(
                  'button.ib',
                  {
                    'aria-label': m.name + ' 관리',
                    onclick: e =>
                      openMenu(
                        e.currentTarget,
                        [
                          ...['admin', 'member', 'guest']
                            .filter(r => r !== m.role)
                            .map(r => ({
                              label: { admin: '관리자로', member: '팀원으로', guest: '손님으로' }[r] + ' 바꾸기',
                              icon: 'user',
                              run: () => up(m.id, { role: r }),
                            })),
                          {
                            label: '비밀번호 재설정 링크',
                            icon: 'link',
                            run: () => link({ user: m.id }, m.name + '님의 재설정 링크'),
                          },
                          m.tf && { label: '2단계 인증 끄기', icon: 'lock', run: () => up(m.id, { totp: false }) },
                          { label: m.active ? '사용 중지' : '다시 사용', icon: 'x', run: () => up(m.id, { active: !m.active }) },
                        ].filter(Boolean),
                      ),
                  },
                  ic('dots'),
                )
              : null,
          ),
        ),
      );
    if (tab === 'api') {
      const l = await api('GET', 'tokens').catch(() => []);
      b.append(
        el(
          'p',
          {},
          '토큰으로 다른 프로그램에서 페이지와 데이터베이스를 읽고 쓸 수 있어요. 토큰은 내 권한을 그대로 가집니다. 쓰는 법은 README의 API 부분에 있어요.',
        ),
        ...l.map(t =>
          el(
            'div.li',
            {},
            el('span', {}, t.name),
            el('small', {}, rel(t.at)),
            el(
              'button.btn.quiet.sm',
              { onclick: () => api('DELETE', 'tokens/' + t.id).then(() => settings('api'), tell) },
              '지우기',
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
                const n = await askText('API 토큰', '어디에 쓸 토큰인가요', '', '만들기');
                if (n)
                  api('POST', 'tokens', { name: n }).then(
                    r =>
                      dialog(
                        '토큰이 만들어졌어요',
                        el('p', {}, '지금만 볼 수 있어요. 안전한 곳에 옮겨 두세요.'),
                        el(
                          'div.copy',
                          {},
                          el('input.field', { readonly: true, value: r.token }),
                          el('button.btn', { onclick: () => TN.copyText(r.token) }, '복사'),
                        ),
                      ),
                    tell,
                  );
              },
            },
            '토큰 만들기',
          ),
        ),
      );
    }
    if (tab === 'log') {
      const l = await api('GET', 'audit').catch(() => []);
      b.append(
        ...l.map(x =>
          el(
            'div.li',
            {},
            el(
              'span',
              {},
              `${x.name || '시스템'}: ${x.action}`,
              x.target ? el('small', { style: 'display:block' }, x.target) : null,
            ),
            el('small', {}, rel(x.created_at)),
          ),
        ),
        l.length ? '' : el('p.sub', {}, '아직 기록이 없어요.'),
      );
    }
    dialog('설정', nav, b);
    TN.dlg.className = 'set';
  }
  function password() {
    const a = el('input.field', { id: 'pw0', type: 'password', autocomplete: 'current-password', required: true }),
      n = el('input.field', { id: 'pw1', type: 'password', autocomplete: 'new-password', minlength: 10, required: true });
    dialog(
      '비밀번호 바꾸기',
      el(
        'form',
        {
          onsubmit: e => {
            e.preventDefault();
            api('POST', 'password', { current: a.value, password: n.value }).then(() => {
              closeDlg();
              toast('바꿨어요. 다른 기기는 모두 로그아웃됐어요');
            }, tell);
          },
        },
        el('label', { for: 'pw0' }, '지금 비밀번호'),
        a,
        el('label', { for: 'pw1' }, '새 비밀번호 (10자 이상)'),
        n,
        el('div.acts', {}, el('button.btn.go', {}, '바꾸기')),
      ),
    );
    a.focus();
  }
  async function twoStep() {
    const on = TN.who(TN.me.id)?.tf,
      ask1 = (t, l, yes, type) =>
        new Promise(ok => {
          const i = el('input.field', {
            id: 'tf',
            type: type || 'text',
            autocomplete: type ? 'current-password' : 'one-time-code',
            required: true,
          });
          dialog(
            t,
            el(
              'form',
              {
                onsubmit: e => {
                  e.preventDefault();
                  ok(i.value.trim());
                },
              },
              el('label', { for: 'tf' }, l),
              i,
              el('div.acts', {}, el('button.btn.go', {}, yes)),
            ),
          ).then(() => ok(null));
          i.focus();
        });
    try {
      if (on) {
        const code = await ask1('2단계 인증 끄기', '인증 앱의 6자리 숫자나 예비 코드', '끄기');
        if (!code) return;
        await api('POST', 'totp', { step: 'off', code });
        closeDlg();
        return toast('껐어요');
      }
      const pw = await ask1('2단계 인증 켜기', '먼저 비밀번호를 확인할게요', '다음', 'password');
      if (!pw) return;
      const { secret, uri } = await api('POST', 'totp', { step: 'start', password: pw }),
        q = el('div.qr');
      q.innerHTML = (await import('/vendor/qr.js')).svg(uri);
      const c = el('input.field', {
        id: 'tfc',
        inputmode: 'numeric',
        autocomplete: 'one-time-code',
        maxlength: 7,
        required: true,
      });
      dialog(
        '2단계 인증 켜기',
        el('p', {}, '구글 OTP, 마이크로소프트 Authenticator 같은 인증 앱에서 이 QR 코드를 찍어 주세요.'),
        q,
        el(
          'p.sub',
          { style: 'text-align:center' },
          '찍을 수 없으면 이 열쇠를 직접 적으세요: ',
          el('code', {}, secret.match(/.{4}/g).join(' ')),
        ),
        el(
          'form',
          {
            onsubmit: async e => {
              e.preventDefault();
              try {
                const { codes } = await api('POST', 'totp', { step: 'on', code: c.value });
                dialog(
                  '예비 코드를 보관하세요',
                  el(
                    'p',
                    {},
                    '켜졌어요. 휴대폰을 잃어버렸을 때 숫자 대신 쓸 수 있는 코드예요. 하나에 한 번씩 쓸 수 있고, 지금만 보여요.',
                  ),
                  el(
                    'div.codes',
                    {},
                    codes.map(x => el('code', {}, x)),
                  ),
                  el(
                    'div.acts',
                    {},
                    el('button.btn', { onclick: () => TN.copyText(codes.join('\n')) }, '모두 복사'),
                    el('button.btn.go', { onclick: () => closeDlg() }, '보관했어요'),
                  ),
                );
              } catch (x) {
                tell(x);
              }
            },
          },
          el('label', { for: 'tfc' }, '앱에 보이는 6자리 숫자'),
          c,
          el('div.acts', {}, el('button.btn.go', {}, '켜기')),
        ),
      );
    } catch (x) {
      tell(x);
    }
  }
  async function pushTab(b) {
    const s = await TN.push.state(),
      again = () => settings('push'),
      ios = /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode:standalone)').matches,
      why = {
        ios: '아이폰과 아이패드에서는 사파리의 공유 → ‘홈 화면에 추가’로 앱처럼 만든 뒤, 거기서 다시 열면 켤 수 있어요.',
        insecure: 'https 주소로 열었을 때만 켤 수 있어요. 서버에 도메인과 https를 연결하면 됩니다.',
        no: '이 브라우저는 알림을 지원하지 않아요.',
        denied: '이 브라우저에서 알림이 막혀 있어요. 주소창 옆의 사이트 설정에서 알림을 허용해 주세요.',
      };
    b.append(
      el(
        'p',
        {},
        '누가 나를 부르거나, 담당자로 정하거나, 내 글에 댓글을 달면 알려 드려요. 앱을 닫아 두어도 이 기기로 알림이 와요.',
      ),
      why[s === 'no' && ios ? 'ios' : s]
        ? el('p.note', {}, why[s === 'no' && ios ? 'ios' : s])
        : el(
            'label.chk',
            {},
            el('input', {
              type: 'checkbox',
              checked: s === 'on' ? true : null,
              onchange: async e => {
                e.target.disabled = true;
                try {
                  await (e.target.checked ? TN.push.on() : TN.push.off());
                } catch (x) {
                  toast(x.message || '켜지 못했어요');
                }
                again();
              },
            }),
            '이 기기에서 알림 받기',
          ),
      s === 'on'
        ? el(
            'div.acts',
            { style: 'justify-content:flex-start' },
            el(
              'button.btn.quiet',
              { onclick: () => TN.push.on(true).then(() => toast('시험 알림을 보냈어요'), tell) },
              '시험 알림 보내기',
            ),
          )
        : '',
      el('p.sub', {}, '컴퓨터와 휴대폰에서 각각 켜 주세요. 앱을 보고 있는 동안에는 화면 아래에만 표시돼요.'),
    );
  }

  /* ---------- 화면 전환 ---------- */
  function route() {
    if (!TN.ready) return;
    if (TN.dlg.open) closeDlg();
    const m = /^#([\w-]{4,64})(?:\/.*)?$/.exec(location.hash),
      id = m?.[1],
      v = ['home', 'inbox', 'trash'].includes(id)
        ? { name: id }
        : id === 'graph'
          ? { name: id, center: /^#graph\/([\w-]+)$/.exec(location.hash)?.[1] || null }
          : id
            ? { name: 'page', id }
            : { name: 'home' };
    if (location.hash === '#wait') return;
    closeMenu();
    if (peekV && v.id !== view.id) closePeek();
    if (v.name === 'page' && cur?.id === v.id && view.name === 'page') {
      side();
      cur.toHead(headOf());
      return;
    }
    cur?.close();
    cur = null;
    view = v;
    $('panel').hidden = true;
    status('');
    $('app').classList.remove('open');
    $('view').scrollTop = 0;
    const b = $('view');
    b.replaceChildren();
    b.className = 'v-' + v.name;
    TN.setPresence(v.id || null);
    if (v.name === 'page') {
      cur = pageView(b, v.id, 'main');
      const p = P.get(v.id);
      if (p && !p.template) {
        TN.prefs.recent?.[0] !== v.id &&
          TN.setPrefs({ recent: [v.id, ...(TN.prefs.recent || []).filter(x => x !== v.id)].slice(0, 20) });
        if (!p.title && p.by === TN.me.id && Date.now() - p.at < 15000) setTimeout(() => cur?.focusTitle(), 50);
      }
    }
    draw();
  }
  const reopen = () => {
    cur?.close();
    cur = null;
    view = { name: 'wait' };
    route();
  };
  let homeSig = '';
  function draw() {
    if (!TN.ready) return;
    side();
    const c = $('crumb');
    if (view.name === 'page') {
      const p = P.get(view.id),
        l = path(p);
      c.replaceChildren(
        ...(l.length > 4 ? [l[0], null, ...l.slice(-2)] : l).flatMap((x, i, a) =>
          [
            i ? el('i', {}, '/') : null,
            x ? el(i === a.length - 1 ? 'b' : 'a', { href: '#' + x.id }, icon(x), title(x)) : '…',
          ].filter(Boolean),
        ),
      );
      $('tops').replaceChildren(...(p ? tools(view.id) : []));
    } else {
      const p = view.center && P.get(view.center);
      c.replaceChildren(
        ...(p ? [el('a', { href: '#' + p.id }, icon(p), title(p)), el('i', {}, '/')] : []),
        el('b', {}, { home: '홈', inbox: '알림함', trash: '휴지통', graph: '그래프' }[view.name]),
      );
      $('tops').replaceChildren();
    }
    const seen = new Set();
    $('here').replaceChildren(
      ...TN.peers
        .filter(p => p.by !== TN.me.id && view.id && p.p === view.id && !seen.has(p.by) && seen.add(p.by))
        .slice(0, 5)
        .map(p => face(p.by, 26)),
    );
    if (view.name === 'home' && !$('view').contains(document.activeElement)) Home.draw($('view'));
    if (view.name === 'inbox') inboxV($('view'));
    if (view.name === 'trash') trashV($('view'));
    if (view.name === 'graph') Graph.draw($('view'), view.center);
  }
  $('newtop').append(ic('edit'));
  $('burger').append(ic('menu'));
  $('newtop').onclick = () => host.createPage({});
  $('burger').onclick = () => (PHONE() ? $('app').classList.toggle('open') : $('app').classList.toggle('shut'));
  $('scrim').onclick = () => $('app').classList.remove('open');
  $('wsname').onclick = () => go('home');
  $('side').addEventListener('click', e => {
    if (e.target.closest('a')) $('app').classList.remove('open');
  });
  {
    // 사이드바 오른쪽 끝을 끌어 너비를 바꾼다
    const w = x => document.documentElement.style.setProperty('--sw', Math.max(210, Math.min(440, x)) + 'px'),
      h = el('div', { id: 'sizer', 'aria-hidden': 'true' });
    if (TN.store.get('sw')) w(TN.store.get('sw'));
    $('side').append(h);
    h.onpointerdown = e => {
      e.preventDefault();
      h.setPointerCapture(e.pointerId);
      h.onpointermove = m => w(m.clientX);
      h.onpointerup = () => {
        h.onpointermove = h.onpointerup = null;
        TN.store.set('sw', $('side').offsetWidth);
      };
    };
    h.ondblclick = () => {
      w(264);
      TN.store.set('sw', 264);
    };
  }
  $('peek').addEventListener('click', e => {
    if (e.target === $('peek')) closePeek();
  });
  addEventListener('hashchange', route);
  TN.onChange(draw);
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(),
      c = e.metaKey || e.ctrlKey;
    if (c && k === 'k' && !(getSelection()?.toString() && document.activeElement?.closest('.bn-editor'))) {
      e.preventDefault();
      search();
    } else if (c && e.altKey && k === 'n') {
      e.preventDefault();
      host.createPage({});
    } else if (e.ctrlKey && e.altKey && e.code === 'KeyD' && !e.getModifierState('AltGraph')) {
      e.preventDefault();
      if (!e.repeat) today();
    } else if (c && k === '\\') {
      e.preventDefault();
      $('app').classList.toggle('shut');
    } else if (k === 'escape' && !TN.dlg.open && $('menu').hidden && !document.querySelector('.cellin') && peekV) closePeek();
  });
  addEventListener('tn-notif', e => {
    const n = e.detail,
      t = (n.actor && n.kind !== 'auto' ? nameOf(n.actor) : '') + NK[n.kind];
    toast(t, '보기', () => go(n.page || 'inbox'));
    if (document.hidden && !TN.push.active && 'Notification' in window && Notification.permission === 'granted')
      try {
        new Notification(TN.workspace.name, { body: t + (n.body ? '\n' + n.body : '') });
      } catch {}
  });
  const Zip = (() => {
    const T = Uint32Array.from({ length: 256 }, (_, n) => {
        for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
        return n >>> 0;
      }),
      crc = b => {
        let c = ~0;
        for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8);
        return ~c >>> 0;
      };
    return {
      make(files) {
        const E = new TextEncoder(),
          parts = [],
          dir = [];
        let off = 0;
        const le = (...v) => {
          const b = [];
          for (const [n, s] of v) for (let i = 0; i < s; i++) b.push((n >>> (8 * i)) & 255);
          return new Uint8Array(b);
        };
        for (const f of files) {
          const n = E.encode(f.name),
            b = E.encode(f.data),
            h = [
              [20, 2],
              [0x800, 2],
              [0, 2],
              [0, 2],
              [0x5a21, 2],
              [crc(b), 4],
              [b.length, 4],
              [b.length, 4],
              [n.length, 2],
              [0, 2],
            ];
          parts.push(le([0x04034b50, 4], ...h), n, b);
          dir.push(le([0x02014b50, 4], [20, 2], ...h, [0, 2], [0, 2], [0, 2], [0, 4], [off, 4]), n);
          off += 30 + n.length + b.length;
        }
        const size = dir.reduce((s, x) => s + x.length, 0);
        return new Blob(
          [
            ...parts,
            ...dir,
            le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [off, 4], [0, 2]),
          ],
          { type: 'application/zip' },
        );
      },
      async read(buf) {
        const d = new DataView(buf),
          out = [];
        let e = buf.byteLength - 22;
        while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
        if (e < 0) throw new Error('zip 파일이 아니에요');
        let p = d.getUint32(e + 16, true),
          n = d.getUint16(e + 10, true),
          total = 0;
        for (; n-- && d.getUint32(p, true) === 0x02014b50;) {
          const m = d.getUint16(p + 10, true),
            cs = d.getUint32(p + 20, true),
            nl = d.getUint16(p + 28, true),
            xl = d.getUint16(p + 30, true),
            cl = d.getUint16(p + 32, true),
            lo = d.getUint32(p + 42, true),
            name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
          p += 46 + nl + xl + cl;
          if (name.endsWith('/')) continue;
          const s = lo + 30 + d.getUint16(lo + 26, true) + d.getUint16(lo + 28, true),
            raw = new Blob([new Uint8Array(buf, s, cs)]),
            blob =
              m === 0
                ? raw
                : m === 8
                  ? await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
                  : null;
          if (!blob) continue;
          total += blob.size;
          if (total > 500e6) throw new Error('압축을 풀면 500MB가 넘어요');
          out.push({ name, blob });
        }
        return out;
      },
    };
  })();
  (async () => {
    try {
      await TN.boot();
      TN.connect();
      if (!TN.prefs.recent) TN.prefs.recent = [];
      route();
    } catch (e) {
      $('wait') && ($('wait').textContent = e.message || '열지 못했어요. 새로 고쳐 주세요.');
    }
  })();
  return {
    go,
    peek,
    openRow,
    trash,
    coverCss,
    search,
    comments,
    share,
    settings,
    Zip,
    importDlg,
    gallery: () => gallery(),
    today,
    newPage: x => host.createPage(x),
  };
})();
