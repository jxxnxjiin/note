/* 휴대폰: 아래쪽 탭 막대와, 글을 쓸 때 자판 위에 뜨는 블록 도구막대 */
'use strict';
const Phone = (() => {
  const { $, el, ic, openMenu, closeMenu, PHONE, toast } = TN;
  const bar = el('nav', { id: 'tabbar', 'aria-label': '주요 메뉴' }),
    kit = el('div', { id: 'kit', role: 'toolbar', 'aria-label': '블록 도구', hidden: true });
  document.body.append(bar, kit);

  function draw(name) {
    const n = TN.inbox.filter(x => !x.read).length,
      a = (k, i, l, f, em) =>
        el(
          'button',
          { 'aria-current': k === name ? 'page' : null, 'aria-label': l + (em ? ` (안 읽음 ${em})` : ''), onclick: f },
          ic(i),
          el('span', {}, l),
          em ? el('em', {}, em > 99 ? '99+' : em) : null,
        );
    bar.replaceChildren(
      a('home', 'home', '홈', () => App.go('home')),
      a('search', 'search', '검색', () => App.search()),
      TN.me.role === 'guest' ? '' : a('new', 'plus', '새 페이지', () => App.newPage({})),
      a('inbox', 'inbox', '알림', () => App.go('inbox'), n),
      a('side', 'menu', '메뉴', () => $('app').classList.toggle('open')),
    );
  }

  /* ---------- 블록 도구막대 ---------- */
  let ed = null,
    last = null;
  const at = () => ed.getTextCursorPosition().block,
    act = f => () => {
      try {
        f();
      } catch {}
      sync();
    };
  const B = (label, i, f, cls = '') =>
    el(
      'button' + cls,
      { type: 'button', 'aria-label': label, onpointerdown: e => e.preventDefault(), onclick: f },
      i.length > 5 || ic(i).childNodes.length ? ic(i) : i,
    );
  const turn = async e => {
    const { TURN } = await TN.Ed(),
      b = at();
    openMenu(
      e.currentTarget,
      TURN.map(([type, props, l]) => ({
        label: l,
        on: b.type === type && Object.entries(props).every(([k, v]) => b.props[k] === v),
        run: () => {
          ed.updateBlock(b.id, { type, props });
          ed.focus();
        },
      })),
      { keep: true },
    );
  };
  const add = e => {
    const x = ed;
    let g = '';
    openMenu(
      e.currentTarget,
      x.tnBlocks().flatMap(b => {
        const head = b.group !== g ? [{ head: (g = b.group) }] : [];
        return [
          ...head,
          {
            node: el('span.pk', {}, el('b', {}, b.title), el('small', {}, b.subtext)),
            run: () => {
              // 글이 있는 줄에서는 아래에 새 줄을 만들어 넣는다
              const c = x.getTextCursorPosition().block;
              if (Render.plainOf(c.content))
                x.setTextCursorPosition(x.insertBlocks([{ type: 'paragraph' }], c.id, 'after')[0].id, 'end');
              b.onItemClick();
              setTimeout(() => x.isEditable && x.focus(), 30);
            },
          },
        ];
      }),
      { keep: true },
    );
  };
  const more = e =>
    openMenu(
      e.currentTarget,
      [
        {
          label: '이 블록에 댓글',
          icon: 'chat',
          run: () => App.comments(page(), { block: at().id, quote: Render.plainOf(at().content).slice(0, 200) }),
        },
        { label: '블록 복제', icon: 'copy', run: act(() => dup(at())) },
        { label: '블록 지우기', icon: 'trash', run: act(() => ed.removeBlocks([at()])) },
        '-',
        ...['gray', 'yellow', 'green', 'blue', 'red'].map(c => ({
          node: el(
            'span.tag.bg-' + c,
            {},
            { gray: '회색', yellow: '노랑', green: '초록', blue: '파랑', red: '빨강' }[c] + ' 바탕',
          ),
          run: act(() => ed.updateBlock(at().id, { props: { backgroundColor: c } })),
        })),
        { label: '바탕색 없애기', icon: 'x', run: act(() => ed.updateBlock(at().id, { props: { backgroundColor: 'default' } })) },
      ],
      { keep: true },
    );
  const page = () => location.hash.slice(1).split('/')[0],
    strip = b => ({ type: b.type, props: b.props, content: b.content, children: b.children.map(strip) }),
    dup = b => ed.insertBlocks([strip(b)], b, 'after');
  let bold;
  kit.append(
    el(
      'div',
      {},
      B('블록 넣기', 'plus', add),
      B('다른 블록으로 바꾸기', 'text', turn),
      (bold = B(
        '굵게',
        'B',
        act(() => ed.toggleStyles({ bold: true })),
        '.tb',
      )),
      B(
        '할 일로 바꾸기',
        'todo',
        act(() => ed.updateBlock(at().id, { type: at().type === 'checkListItem' ? 'paragraph' : 'checkListItem' })),
      ),
      B(
        '사진 넣기',
        'img',
        act(async () => {
          const e = ed,
            b = at(),
            [f] = await TN.pickFile('image/*');
          if (!f) return;
          toast('올리는 중이에요…');
          const url = (await TN.upload(f, page()).catch(x => (TN.tell(x), null)))?.url;
          if (url) e.insertBlocks([{ type: 'image', props: { url, name: f.name } }], b.id, 'after');
        }),
      ),
      B(
        '안으로 넣기',
        'indent',
        act(() => ed.nestBlock()),
      ),
      B(
        '밖으로 빼기',
        'outdent',
        act(() => ed.unnestBlock()),
      ),
      B(
        '위로 옮기기',
        'up',
        act(() => ed.moveBlocksUp()),
      ),
      B(
        '아래로 옮기기',
        'down2',
        act(() => ed.moveBlocksDown()),
      ),
      B(
        '되돌리기',
        'undo',
        act(() => ed.undo()),
      ),
      B(
        '다시 하기',
        'redo',
        act(() => ed.redo()),
      ),
      B('더 보기', 'dots', more),
    ),
    B('자판 내리기', 'down', () => document.activeElement?.blur(), '.kx'),
  );
  function sync() {
    try {
      bold.classList.toggle('on', !!ed?.getActiveStyles().bold);
    } catch {}
  }
  // 자판이 화면을 가려도 막대가 바로 위에 붙어 있게 한다
  const place = () => {
    const v = window.visualViewport;
    if (!v) return;
    const gap = Math.max(0, innerHeight - v.height - v.offsetTop);
    kit.style.transform = gap ? `translateY(${-gap}px)` : '';
    document.documentElement.classList.toggle('typing', gap > 120 || !!ed);
  };
  const find = () => {
    const n = document.activeElement?.closest?.('.bn-editor');
    ed = PHONE() && n?.isContentEditable && n.tnEditor?.isEditable ? n.tnEditor : null;
    kit.hidden = !ed;
    if (ed && ed !== last) {
      last = ed;
      kit.firstChild.scrollLeft = 0;
    }
    if (!ed && !$('menu').hidden && $('menu').dataset.kit) closeMenu();
    place();
    if (ed) sync();
  };
  document.addEventListener('focusin', find);
  document.addEventListener('focusout', () => setTimeout(find, 60));
  document.addEventListener('selectionchange', () => ed && sync());
  window.visualViewport?.addEventListener('resize', place);
  window.visualViewport?.addEventListener('scroll', place);
  return { draw };
})();
