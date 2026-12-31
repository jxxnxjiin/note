/* 블록 편집기. BlockNote(MPL-2.0) 위에 콜아웃, 목차, 수식, 임베드, 북마크, 단, 동기화 블록, 버튼, 하위 페이지, 데이터베이스 블록을 더했다.
   화면 쪽(public/js)과는 mount(el, opt)와 opt.host 함수들로만 이야기한다. 고친 뒤에는 npm run build. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BlockNoteSchema,
  createCodeBlockSpec,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  insertOrUpdateBlockForSlashMenu,
  BlockNoteEditor,
} from '@blocknote/core';
import { ko } from '@blocknote/core/locales';
import { withCollaboration, yXmlFragmentToBlocks, blocksToYXmlFragment } from '@blocknote/core/yjs';
import { codeBlockOptions, syntaxHighlighter } from '@blocknote/code-block';
import {
  createReactBlockSpec,
  createReactInlineContentSpec,
  useCreateBlockNote,
  SuggestionMenuController,
  getDefaultReactSlashMenuItems,
  SideMenu,
  SideMenuController,
  DragHandleMenu,
  BlockColorsItem,
  RemoveBlockItem,
  TableRowHeaderItem,
  TableColumnHeaderItem,
  useComponentsContext,
  useBlockNoteEditor,
  useExtensionState,
  FormattingToolbar,
  FormattingToolbarController,
  getFormattingToolbarItems,
} from '@blocknote/react';
import { SideMenuExtension } from '@blocknote/core/extensions';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';

const Ctx = React.createContext(null),
  useHost = () => React.useContext(Ctx);
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const tex = (s, display) =>
  katex.renderToString(String(s || ''), {
    displayMode: !!display,
    throwOnError: false,
    trust: false,
    maxSize: 20,
    maxExpand: 200,
  });
// 블록 안에 들어 있는 입력칸과 작은 편집기의 동작이 바깥 편집기로 새지 않게 한다
const EV = [
  'keydown',
  'keyup',
  'keypress',
  'beforeinput',
  'input',
  'paste',
  'copy',
  'cut',
  'drop',
  'dragstart',
  'mousedown',
  'compositionstart',
  'compositionupdate',
  'compositionend',
  'focusin',
];
function Island({ children, className, style }) {
  const r = useRef();
  useEffect(() => {
    const n = r.current,
      s = e => e.stopPropagation();
    EV.forEach(k => n.addEventListener(k, s));
    return () => EV.forEach(k => n.removeEventListener(k, s));
  }, []);
  return (
    <div ref={r} contentEditable={false} suppressContentEditableWarning className={'island ' + (className || '')} style={style}>
      {children}
    </div>
  );
}
// 바닐라 화면 조각을 블록 안에 끼운다
function Slot({ draw, deps, className }) {
  const r = useRef();
  useEffect(() => {
    const off = draw(r.current);
    return () => {
      off?.();
    };
  }, deps);
  return (
    <Island className={className}>
      <div ref={r} />
    </Island>
  );
}
const none = (type, propSchema, render) => createReactBlockSpec({ type, propSchema, content: 'none' }, { render })();
const S = d => ({ default: d });

const Callout = createReactBlockSpec(
  { type: 'callout', propSchema: { icon: S('💡'), textColor: S('default'), backgroundColor: S('gray') }, content: 'inline' },
  {
    render: ({ block, editor, contentRef }) => {
      const h = useHost();
      return (
        <div className={'co bg-' + block.props.backgroundColor}>
          <button
            type="button"
            contentEditable={false}
            aria-label="아이콘 바꾸기"
            onClick={e =>
              editor.isEditable &&
              h.host.pickIcon(e.currentTarget, icon => editor.updateBlock(block, { props: { icon: icon || '💡' } }))
            }
          >
            {block.props.icon}
          </button>
          <div ref={contentRef} />
        </div>
      );
    },
  },
)();
const Toc = none('toc', {}, ({ editor }) => {
  const [, tick] = useState(0);
  useEffect(() => editor.onChange(() => tick(n => n + 1)), []);
  const hs = self.Render.heads(editor.document);
  return (
    <Island className="toc">
      {hs.length ? (
        hs.map(x => (
          <a
            key={x.id}
            href="#"
            style={{ paddingLeft: (x.level - 1) * 16 }}
            onClick={e => {
              e.preventDefault();
              document.querySelector(`[data-id="${x.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            {x.text}
          </a>
        ))
      ) : (
        <span className="sub">제목 블록을 넣으면 목차가 생겨요</span>
      )}
    </Island>
  );
});
const Breadcrumb = none('breadcrumb', {}, () => {
  const h = useHost();
  return <Slot className="bcrumb" deps={[]} draw={el => h.host.breadcrumb(el, h.pageId)} />;
});
function Src({ block, editor, prop, label, view, multiline = true, fix }) {
  const [ed, setEd] = useState(!block.props[prop]),
    v = block.props[prop];
  return (
    <Island className="srcb">
      {v && <div onClick={() => editor.isEditable && setEd(true)}>{view(v)}</div>}
      {ed && editor.isEditable && (
        <form
          onSubmit={e => {
            e.preventDefault();
            const x = String(new FormData(e.target).get('v')).trim();
            editor.updateBlock(block, { props: x && fix ? fix(x) : { [prop]: x } });
            setEd(false);
          }}
        >
          {multiline ? (
            <textarea name="v" className="field" rows={3} defaultValue={v} placeholder={label} aria-label={label} autoFocus />
          ) : (
            <input name="v" className="field" defaultValue={v} placeholder={label} aria-label={label} autoFocus />
          )}
          <button className="btn go">적용</button>
        </form>
      )}
    </Island>
  );
}
const Equation = none('equation', { tex: S('') }, p => (
  <Src
    {...p}
    prop="tex"
    label="LaTeX 수식. 예: E = mc^2"
    view={v => <div className="eq" dangerouslySetInnerHTML={{ __html: tex(v, true) }} />}
  />
));
function Mm({ code }) {
  const r = useRef(),
    [err, setErr] = useState('');
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const m = (await import('mermaid')).default;
        m.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'neutral',
        });
        const { svg } = await m.render('m' + rid(), code);
        if (!off) {
          r.current.innerHTML = svg;
          setErr('');
        }
      } catch (e) {
        if (!off) setErr('다이어그램을 그리지 못했어요: ' + String(e.message || e).split('\n')[0]);
      }
    })();
    return () => {
      off = true;
    };
  }, [code]);
  return (
    <>
      <div ref={r} />
      {err && <p className="sub">{err}</p>}
    </>
  );
}
const Mermaid = none('mermaid', { code: S('') }, p => (
  <Src {...p} prop="code" label={'Mermaid 코드. 예: graph LR; 시작-->끝'} view={v => <Mm code={v} />} />
));
const Embed = none('embed', { url: S(''), height: S(0) }, p => (
  <Src
    {...p}
    prop="url"
    multiline={false}
    label="유튜브, 피그마, 구글 문서·지도, 룸, 미로 등의 주소"
    view={v => {
      const u = self.Render.embedUrl(v);
      return u ? (
        <div className="emb">
          <iframe
            src={u}
            loading="lazy"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
            title="임베드"
          />
        </div>
      ) : (
        <a className="bm" href={self.Render.okUrl(v) ? v : undefined} target="_blank" rel="noopener noreferrer">
          <b>{v}</b>
          <span>이 주소는 미리보기를 지원하지 않아 링크로 보여요</span>
        </a>
      );
    }}
  />
));
function Card({ block, editor }) {
  const h = useHost(),
    { url, title, desc, image, got } = block.props,
    ok = self.Render.okUrl(url),
    site = url.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0];
  // 처음 넣었을 때 한 번만 사이트의 제목과 그림을 읽어 온다
  useEffect(() => {
    if (got || !editor.isEditable || !/^https?:\/\//.test(url)) return;
    let off = false;
    h.host.preview(url).then(p => {
      if (!off && editor.getBlock(block.id)?.props.url === url)
        editor.updateBlock(block.id, { props: { got: '1', title: title || p.title, desc: p.desc, image: p.image } });
    });
    return () => {
      off = true;
    };
  }, [url, got]);
  return (
    <a
      className={'bm' + (image ? ' pic' : '')}
      href={ok ? url : undefined}
      target="_blank"
      rel="noopener noreferrer"
      onClick={e => e.stopPropagation()}
    >
      <span className="bmt">
        <b>{title || site}</b>
        {desc && <span>{desc}</span>}
        <small>{site}</small>
      </span>
      {image && (
        <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e => (e.target.style.display = 'none')} />
      )}
    </a>
  );
}
const Bookmark = none('bookmark', { url: S(''), title: S(''), desc: S(''), image: S(''), got: S('') }, p => (
  <Src
    {...p}
    prop="url"
    multiline={false}
    label="웹 주소"
    fix={v => ({ url: /^\w+:/.test(v) ? v : 'https://' + v, title: '', desc: '', image: '', got: '' })}
    view={() => <Card {...p} />}
  />
));
const Subpage = none('subpage', { page: S('') }, ({ block }) => {
  const h = useHost();
  return <Slot className="subp" deps={[block.props.page]} draw={el => h.host.pageLink(el, block.props.page)} />;
});
const Database = none('database', { db: S(''), view: S('') }, ({ block, editor }) => {
  const h = useHost();
  return (
    <Slot
      className="dbblock"
      deps={[block.props.db]}
      draw={el =>
        h.host.mountDB(el, block.props.db, {
          view: block.props.view,
          onView: view => editor.isEditable && editor.updateBlock(block, { props: { view } }),
        })
      }
    />
  );
});
const Button = none('button', { label: S('버튼'), actions: S('[]') }, ({ block, editor }) => {
  const h = useHost();
  let a = [];
  try {
    a = JSON.parse(block.props.actions);
  } catch {}
  return (
    <Island className="btnb">
      <button
        type="button"
        className="btn"
        onClick={async () => {
          for (const x of a)
            if (x.type === 'insert')
              editor.insertBlocks(
                String(x.text || '')
                  .split('\n')
                  .map(t => {
                    const m = /^(- \[ \] |- |# |> )?(.*)$/.exec(t);
                    return {
                      type:
                        { '- [ ] ': 'checkListItem', '- ': 'bulletListItem', '# ': 'heading', '> ': 'quote' }[m[1]] ||
                        'paragraph',
                      content: m[2],
                    };
                  }),
                block,
                'after',
              );
          h.host.run(
            h.pageId,
            a.filter(x => x.type !== 'insert'),
          );
        }}
      >
        {block.props.label}
      </button>
      {editor.isEditable && (
        <button
          type="button"
          className="ib"
          aria-label="버튼 설정"
          onClick={e => h.host.editButton(e.currentTarget, block.props, props => editor.updateBlock(block, { props }))}
        >
          ⚙
        </button>
      )}
    </Island>
  );
});
// 단과 동기화 블록: 같은 Yjs 문서 안의 다른 조각을 작은 편집기로 연다
function Sub({ page, frag }) {
  const h = useHost(),
    [d, setD] = useState(null);
  useEffect(() => {
    let off,
      dead = false;
    if (page === h.pageId) {
      setD({ doc: h.doc, aware: null });
      return;
    }
    (async () => {
      const x = await h.host.openDoc(page);
      if (dead) return x.close();
      off = x.close;
      setD({ doc: x.doc, aware: null, readOnly: x.readOnly });
    })().catch(() => setD({ err: true }));
    return () => {
      dead = true;
      off?.();
    };
  }, [page]);
  if (h.depth > 2) return null;
  return d?.err ? (
    <p className="sub">원본 페이지를 볼 수 없어요</p>
  ) : d ? (
    <Ctx.Provider value={{ ...h, pageId: page, doc: d.doc, depth: h.depth + 1 }}>
      <Editor doc={d.doc} frag={frag} readOnly={h.readOnly || d.readOnly} sub />
    </Ctx.Provider>
  ) : null;
}
const Columns = none('columns', { frags: S('') }, ({ block, editor }) => {
  const h = useHost(),
    f = block.props.frags.split(',').filter(Boolean),
    set = l => editor.updateBlock(block, { props: { frags: l.join(',') } });
  return (
    <Island className="cols">
      {f.map(x => (
        <div key={x}>
          <Sub page={h.pageId} frag={x} />
          {editor.isEditable && f.length > 1 && (
            <button type="button" className="colx" aria-label="이 단 지우기" onClick={() => set(f.filter(y => y !== x))}>
              ×
            </button>
          )}
        </div>
      ))}
      {editor.isEditable && f.length < 5 && (
        <button type="button" className="cola" aria-label="단 추가" onClick={() => set([...f, 'col-' + rid()])}>
          +
        </button>
      )}
    </Island>
  );
});
const Tabs = none('tabs', { frags: S(''), names: S('[]') }, ({ block, editor }) => {
  const h = useHost(),
    f = block.props.frags.split(',').filter(Boolean),
    [on, setOn] = useState(f[0]);
  let n = [];
  try {
    n = JSON.parse(block.props.names);
  } catch {}
  const at = f.includes(on) ? on : f[0],
    save = (fr, nm) => editor.updateBlock(block, { props: { frags: fr.join(','), names: JSON.stringify(nm) } }),
    name = i => n[i] || `탭 ${i + 1}`;
  return (
    <Island className="tabb">
      <div className="tabbar" role="tablist">
        {f.map((x, i) => (
          <button
            key={x}
            type="button"
            role="tab"
            aria-selected={x === at}
            onClick={async () => {
              if (x !== at || !editor.isEditable) return setOn(x);
              const t = await h.host.ask('탭 이름', '이름', name(i), '바꾸기');
              if (t)
                save(
                  f,
                  f.map((_, k) => (k === i ? t : name(k))),
                );
            }}
          >
            {name(i)}
          </button>
        ))}
        {editor.isEditable && f.length < 8 && (
          <button
            type="button"
            className="ib"
            aria-label="탭 추가"
            onClick={() => {
              const x = 'tab-' + rid();
              save([...f, x], [...f.map((_, k) => name(k)), `탭 ${f.length + 1}`]);
              setOn(x);
            }}
          >
            +
          </button>
        )}
        {editor.isEditable && f.length > 1 && (
          <button
            type="button"
            className="ib del"
            aria-label="지금 탭 지우기"
            onClick={() => {
              const i = f.indexOf(at);
              save(
                f.filter(x => x !== at),
                f.map((_, k) => name(k)).filter((_, k) => k !== i),
              );
              setOn(f[i ? i - 1 : 1]);
            }}
          >
            ×
          </button>
        )}
      </div>
      <Sub key={at} page={h.pageId} frag={at} />
    </Island>
  );
});
const Synced = none('synced', { src: S(''), frag: S('') }, ({ block }) => {
  const h = useHost(),
    { src, frag } = block.props;
  return (
    <Island className="sync">
      <Sub page={src || h.pageId} frag={frag} />
      <button type="button" className="synccopy" onClick={() => h.host.copySync({ src: src || h.pageId, frag })}>
        동기화 복사
      </button>
    </Island>
  );
});

const Mention = createReactInlineContentSpec(
  { type: 'mention', propSchema: { user: S(''), label: S('') }, content: 'none' },
  {
    render: ({ inlineContent: c }) => {
      const h = useHost();
      return <span className="mn">@{h?.host.personName(c.props.user) || c.props.label}</span>;
    },
  },
);
const PageRef = createReactInlineContentSpec(
  { type: 'pageref', propSchema: { page: S(''), label: S(''), head: S('') }, content: 'none' },
  {
    render: ({ inlineContent: c }) => {
      const h = useHost(),
        [, t] = useState(0);
      useEffect(() => h?.host.onPages(() => t(n => n + 1)), []);
      return (
        <a
          className="pl"
          href={'#' + c.props.page}
          onClick={e => {
            e.preventDefault();
            h.host.openPage(c.props.page, c.props.head);
          }}
        >
          {h?.host.pageTitle(c.props.page) ?? c.props.label}
          {c.props.head && ' › ' + c.props.head}
        </a>
      );
    },
  },
);
const DateRef = createReactInlineContentSpec(
  { type: 'date', propSchema: { at: S(''), remind: S('') }, content: 'none' },
  {
    render: ({ inlineContent: c }) => (
      <span className="mn">
        {c.props.remind ? '⏰ ' : ''}
        {self.V.fday(c.props.at, 'rel', c.props.at.length > 10)}
      </span>
    ),
  },
);
const Eq = createReactInlineContentSpec(
  { type: 'eq', propSchema: { tex: S('') }, content: 'none' },
  { render: ({ inlineContent: c }) => <span dangerouslySetInnerHTML={{ __html: tex(c.props.tex, false) }} /> },
);
export const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    codeBlock: createCodeBlockSpec(codeBlockOptions),
    callout: Callout,
    toc: Toc,
    breadcrumb: Breadcrumb,
    equation: Equation,
    mermaid: Mermaid,
    embed: Embed,
    bookmark: Bookmark,
    subpage: Subpage,
    database: Database,
    button: Button,
    columns: Columns,
    tabs: Tabs,
    synced: Synced,
  },
  inlineContentSpecs: { ...defaultInlineContentSpecs, mention: Mention, pageref: PageRef, date: DateRef, eq: Eq },
});

/* ---------- 메뉴 ---------- */
const G = { basic: '기본', db: '데이터베이스', media: '사진과 파일', ins: '글 속에 넣기', adv: '고급' };
// 편집기가 기본으로 주는 블록: [이름, 설명, 묶음, 찾는 말, 단축 입력]
const BASE = {
  paragraph: ['본문', '보통 글', 'basic', '텍스트 글 text p'],
  heading: ['제목 1', '큰 제목', 'basic', '대제목 h1 heading', '#'],
  heading_2: ['제목 2', '중간 제목', 'basic', '중제목 h2 heading', '##'],
  heading_3: ['제목 3', '작은 제목', 'basic', '소제목 h3 heading', '###'],
  bullet_list: ['글머리 목록', '점이 붙는 목록', 'basic', '불릿 리스트 bullet list ul', '-'],
  numbered_list: ['번호 목록', '순서가 있는 목록', 'basic', '숫자 리스트 number list ol', '1.'],
  check_list: ['할 일', '체크할 수 있는 목록', 'basic', '체크리스트 체크박스 투두 todo check', '[]'],
  toggle_list: ['토글', '눌러서 펼치는 목록', 'basic', '접기 펼치기 toggle'],
  quote: ['인용', '다른 글 옮겨 적기', 'basic', '인용문 quote', '>'],
  table: ['표', '간단한 표', 'basic', '테이블 table'],
  divider: ['구분선', '내용 나누기', 'basic', '선 줄 hr divider', '---'],
  image: ['이미지', '사진 올리기', 'media', '사진 그림 image photo'],
  video: ['동영상', '파일이나 주소로', 'media', '비디오 영상 video'],
  audio: ['오디오', '소리 파일', 'media', '음악 소리 녹음 audio'],
  file: ['파일', '문서나 압축 파일 붙이기', 'media', '첨부 file'],
  code_block: ['코드', '색이 입혀지는 코드', 'adv', '코드 블록 code', '```'],
  toggle_heading: ['토글 제목 1', '접히는 큰 제목', 'adv', '접기 toggle heading'],
  toggle_heading_2: ['토글 제목 2', '접히는 중간 제목', 'adv', '접기 toggle heading'],
  toggle_heading_3: ['토글 제목 3', '접히는 작은 제목', 'adv', '접기 toggle heading'],
  heading_4: ['제목 4', '더 작은 제목', 'adv', 'h4 heading'],
  heading_5: ['제목 5', '더 작은 제목', 'adv', 'h5 heading'],
  heading_6: ['제목 6', '더 작은 제목', 'adv', 'h6 heading'],
  emoji: ['이모지', '그림 문자', 'ins', '이모티콘 emoji'],
};
// 띄어쓰기를 무시하고 찾는다. 이름이 그 말로 시작하는 것을 먼저 보여 준다
const flat = t => String(t).toLowerCase().replace(/\s+/g, '');
function find(items, q) {
  const k = flat(q);
  if (!k) return items;
  const rank = x => {
    const t = flat(x.title),
      a = (x.aliases || []).map(flat);
    return t.startsWith(k)
      ? 0
      : t.includes(k)
        ? 1
        : a.some(y => y.startsWith(k))
          ? 2
          : self.V.hit(x.title, q)
            ? 3
            : a.some(y => y.includes(k))
              ? 4
              : 9;
  };
  return items
    .map(x => [x, rank(x)])
    .filter(x => x[1] < 9)
    .sort((a, b) => a[1] - b[1])
    .map(x => ({ ...x[0], group: '찾은 블록' }));
}
function slash(ed, h) {
  const put = b => insertOrUpdateBlockForSlashMenu(ed, b),
    at = () => ed.getTextCursorPosition().block,
    it = (title, subtext, group, aliases, icon, onItemClick) => ({
      title,
      subtext,
      group: G[group],
      aliases,
      icon: <span className="sli">{icon}</span>,
      onItemClick,
    });
  const own = [
    it('페이지', '이 안에 새 페이지 만들기', 'basic', ['page', '하위', '문서'], '📄', async () => {
      const b = at(),
        id = await h.host.createPage({ parent: h.pageId, open: false });
      ed.insertBlocks([{ type: 'subpage', props: { page: id } }], b, 'after');
      h.host.openPage(id);
    }),
    it('콜아웃', '아이콘이 있는 강조 상자', 'basic', ['callout', '강조'], '💡', () => put({ type: 'callout' })),
    ...['표', '보드', '캘린더', '타임라인', '갤러리', '목록', '차트', '피드', '양식'].map((n, i) => {
      const t = ['table', 'board', 'calendar', 'timeline', 'gallery', 'list', 'chart', 'feed', 'form'][i];
      return it(
        n + ' 보기',
        '새 데이터베이스를 이 자리에',
        'db',
        [t, 'database', '데이터베이스'],
        ['▦', '▥', '🗓', '▬', '▤', '☰', '📊', '▭', '📝'][i],
        async () => {
          const b = at(),
            id = await h.host.createDB({ parent: h.pageId, type: t });
          ed.insertBlocks([{ type: 'database', props: { db: id } }], b, 'after');
        },
      );
    }),
    it('연결된 데이터베이스', '이미 있는 데이터베이스를 여기에도', 'db', ['linked', '연결'], '🔗', () => {
      const b = at();
      h.host.pickDB(id => ed.insertBlocks([{ type: 'database', props: { db: id, view: 'new' } }], b, 'after'));
    }),
    ...[2, 3, 4].map(n =>
      it(n + '단', '블록을 나란히 놓기', 'adv', ['columns', '단', String(n)], '▥', () =>
        put({ type: 'columns', props: { frags: Array.from({ length: n }, () => 'col-' + rid()).join(',') } }),
      ),
    ),
    it('탭', '내용을 탭으로 나누기', 'adv', ['tabs', '탭 블록'], '▭', () =>
      put({ type: 'tabs', props: { frags: ['tab-' + rid(), 'tab-' + rid()].join(','), names: '["탭 1","탭 2"]' } }),
    ),
    it('목차', '제목 블록을 모아 보여 줌', 'adv', ['toc', 'table of contents'], '≡', () => put({ type: 'toc' })),
    it('수식 블록', 'LaTeX 수식', 'adv', ['equation', 'math', 'katex'], '∑', () => put({ type: 'equation' })),
    it('버튼', '누르면 블록·행 추가, 속성 변경, 알림', 'adv', ['button', '자동화'], '▶', () => put({ type: 'button' })),
    it('동기화 블록', '여러 페이지에서 같은 내용', 'adv', ['synced', '동기화'], '⟳', () =>
      put({ type: 'synced', props: { src: h.pageId, frag: 'sync-' + rid() } }),
    ),
    it('동기화 블록 붙여넣기', '복사해 둔 동기화 블록', 'adv', ['synced', 'paste'], '⟳', () => {
      const s = h.host.pasteSync();
      if (s) put({ type: 'synced', props: s });
    }),
    it('이동 경로', '현재 페이지 위치', 'adv', ['breadcrumb'], '›', () => put({ type: 'breadcrumb' })),
    it('다이어그램', 'Mermaid 코드로 그리기', 'adv', ['mermaid', 'diagram'], '⎇', () => put({ type: 'mermaid' })),
    it('임베드', '유튜브, 피그마, 구글 문서, 지도', 'media', ['embed', 'youtube', 'figma', 'map'], '▣', () =>
      put({ type: 'embed' }),
    ),
    it('북마크', '웹 주소를 카드로', 'media', ['bookmark', 'link'], '🔖', () => put({ type: 'bookmark' })),
    it('팀원 언급', '알림이 갑니다', 'ins', ['mention', '@'], '@', () => ed.openSuggestionMenu('@')),
    it('페이지 연결', '다른 페이지로 링크', 'ins', ['link', '[['], '↗', () => ed.openSuggestionMenu('@')),
    it('날짜·미리 알림', '정한 시각에 알림', 'ins', ['date', 'reminder', '알림'], '⏰', () =>
      h.host.pickDate((at, remind) => {
        ed.insertInlineContent([{ type: 'date', props: { at, remind: remind ? '1' : '' } }, ' ']);
      }),
    ),
    it('글 속 수식', '문장 안에 LaTeX', 'ins', ['inline equation', 'math'], '√', async () => {
      const t = await h.host.ask('글 속 수식', 'LaTeX');
      if (t) ed.insertInlineContent([{ type: 'eq', props: { tex: t } }, ' ']);
    }),
  ];
  const def = getDefaultReactSlashMenuItems(ed)
      .filter(x => BASE[x.key])
      .map(x => {
        const [title, subtext, g, al, badge] = BASE[x.key];
        return { ...x, title, subtext, group: G[g], aliases: al.split(' '), badge };
      }),
    rank = Object.keys(BASE).map(k => BASE[k][0]),
    gs = Object.values(G),
    pos = x => (rank.includes(x.title) ? rank.indexOf(x.title) : 50);
  return [...def, ...own].sort((a, b) => gs.indexOf(a.group) - gs.indexOf(b.group) || pos(a) - pos(b));
}
function atItems(ed, h, q) {
  const l = h.host.people(q).map(p => ({
      title: p.name,
      group: '팀원',
      icon: <span className="sli">@</span>,
      onItemClick: () => {
        ed.insertInlineContent([{ type: 'mention', props: { user: p.id, label: p.name } }, ' ']);
        h.host.mentioned(h.pageId, p.id, ed.getTextCursorPosition().block);
      },
    })),
    g = h.host.findPages(q).map(p => ({
      title: p.title || '제목 없음',
      subtext: p.path,
      group: '페이지',
      icon: <span className="sli">{p.icon || '📄'}</span>,
      onItemClick: () => ed.insertInlineContent([{ type: 'pageref', props: { page: p.id, label: p.title } }, ' ']),
    })),
    d = [
      ['오늘', 0],
      ['내일', 1],
    ]
      .filter(x => x[0].includes(q))
      .map(([t, n]) => ({
        title: t,
        group: '날짜',
        icon: <span className="sli">🗓</span>,
        onItemClick: () => {
          const x = new Date();
          x.setDate(x.getDate() + n);
          ed.insertInlineContent([{ type: 'date', props: { at: self.V.ymd(x) } }, ' ']);
        },
      }));
  return [
    ...d,
    ...l,
    ...g,
    ...(q
      ? [
          {
            title: `‘${q}’ 새 페이지`,
            group: '페이지',
            icon: <span className="sli">＋</span>,
            onItemClick: async () => {
              const id = await h.host.createPage({ parent: h.pageId, title: q, open: false });
              ed.insertInlineContent([{ type: 'pageref', props: { page: id, label: q } }, ' ']);
            },
          },
        ]
      : []),
  ];
}
const TURN = [
  ['paragraph', {}, '본문'],
  ['heading', { level: 1 }, '제목 1'],
  ['heading', { level: 2 }, '제목 2'],
  ['heading', { level: 3 }, '제목 3'],
  ['heading', { level: 4 }, '제목 4'],
  ['bulletListItem', {}, '글머리 목록'],
  ['numberedListItem', {}, '번호 목록'],
  ['checkListItem', {}, '할 일'],
  ['toggleListItem', {}, '토글'],
  ['heading', { level: 1, isToggleable: true }, '토글 제목'],
  ['quote', {}, '인용'],
  ['callout', {}, '콜아웃'],
  ['codeBlock', {}, '코드'],
];
function Handle() {
  const ed = useBlockNoteEditor(),
    C = useComponentsContext(),
    h = useHost(),
    block = useExtensionState(SideMenuExtension, { editor: ed, selector: s => (s ? ed.getBlock(s.blockId) : undefined) });
  if (!block) return null;
  const I = C.Generic.Menu.Item,
    M = C.Generic.Menu;
  return (
    <DragHandleMenu>
      <M.Root position="right" sub>
        <M.Trigger sub>
          <I className="bn-menu-item" subTrigger>
            전환
          </I>
        </M.Trigger>
        <M.Dropdown sub className="bn-menu-dropdown">
          {TURN.map(([type, props, l]) => (
            <I key={l} className="bn-menu-item" onClick={() => ed.updateBlock(block, { type, props })}>
              {l}
            </I>
          ))}
          <I
            className="bn-menu-item"
            onClick={async () => {
              const t = self.Render.plainOf(block.content),
                id = await h.host.createPage({ parent: h.pageId, title: t, blocks: block.children, open: false });
              ed.updateBlock(block, { type: 'subpage', props: { page: id }, children: [] });
            }}
          >
            페이지
          </I>
        </M.Dropdown>
      </M.Root>
      <BlockColorsItem>색</BlockColorsItem>
      <I
        className="bn-menu-item"
        onClick={() => {
          const strip = b => ({ type: b.type, props: b.props, content: b.content, children: b.children.map(strip) });
          ed.insertBlocks([strip(block)], block, 'after');
        }}
      >
        복제
      </I>
      <I
        className="bn-menu-item"
        onClick={() =>
          h.host.comment(h.pageId, {
            block: block.id,
            quote: (ed.getSelectedText() || self.Render.plainOf(block.content)).slice(0, 200),
          })
        }
      >
        댓글
      </I>
      <I className="bn-menu-item" onClick={() => h.host.copyLink(h.pageId, block.id)}>
        블록 링크 복사
      </I>
      <I
        className="bn-menu-item"
        onClick={() =>
          h.host.moveBlock(async to => {
            const x = await h.host.openDoc(to);
            append(x.doc, [block]);
            x.close();
            ed.removeBlocks([block]);
          })
        }
      >
        다른 페이지로 옮기기
      </I>
      <TableRowHeaderItem>머리글 행</TableRowHeaderItem>
      <TableColumnHeaderItem>머리글 열</TableColumnHeaderItem>
      <RemoveBlockItem>삭제</RemoveBlockItem>
    </DragHandleMenu>
  );
}

function Bar() {
  const ed = useBlockNoteEditor(),
    h = useHost(),
    C = useComponentsContext();
  return (
    <FormattingToolbar>
      {getFormattingToolbarItems()}
      <C.FormattingToolbar.Button
        key="cmt"
        className="bn-button"
        mainTooltip="댓글"
        label="댓글"
        icon={<span className="cmtb">댓글</span>}
        onClick={() => {
          const t = ed.getSelectedText().trim(),
            b = ed.getSelection()?.blocks[0] || ed.getTextCursorPosition().block;
          h.host.comment(h.pageId, { block: b.id, quote: (t.split('\n')[0] || self.Render.plainOf(b.content)).slice(0, 200) });
        }}
      />
    </FormattingToolbar>
  );
}
function Editor({ doc, aware, frag = 'main', readOnly, sub, onReady }) {
  const h = useHost(),
    editor = useCreateBlockNote(
      withCollaboration({
        schema,
        extensions: [syntaxHighlighter],
        dictionary: {
          ...ko,
          slash_menu: Object.fromEntries(
            Object.entries(ko.slash_menu).map(([k, v]) => [k, BASE[k] ? { ...v, title: BASE[k][0] } : v]),
          ),
          formatting_toolbar: {
            ...ko.formatting_toolbar,
            bold: { ...ko.formatting_toolbar.bold, tooltip: '굵게' },
            colors: { tooltip: '색' },
            link: { ...ko.formatting_toolbar.link, tooltip: '링크' },
            nest: { ...ko.formatting_toolbar.nest, tooltip: '안으로 넣기' },
            unnest: { ...ko.formatting_toolbar.unnest, tooltip: '밖으로 빼기' },
          },
          color_picker: {
            ...ko.color_picker,
            text_title: '글자색',
            background_title: '바탕색',
            colors: { ...ko.color_picker.colors, default: '기본' },
          },
          suggestion_menu: { ...ko.suggestion_menu, no_items_title: '맞는 블록이 없어요' },
          toggle_blocks: { ...ko.toggle_blocks, add_block_button: '비어 있어요. 눌러서 내용을 적으세요' },
          placeholders: {
            ...ko.placeholders,
            default: sub ? '내용' : '글을 쓰거나 / 를 눌러 블록을 넣으세요',
            emptyDocument: sub ? '내용' : '글을 쓰거나 / 를 눌러 블록을 넣으세요',
            checkListItem: '할 일',
            toggleListItem: '토글',
          },
        },
        tables: { splitCells: true, cellBackgroundColor: true, cellTextColor: true, headers: true },
        uploadFile: f => h.host.upload(f, h.pageId),
        resolveFileUrl: async u => u,
        collaboration: {
          fragment: doc.getXmlFragment(frag),
          provider: aware ? { awareness: aware } : undefined,
          user: { name: h.user.name, color: h.user.color },
          showCursorLabels: 'activity',
        },
      }),
      [doc, frag],
    );
  const [dark, setDark] = useState(isDark());
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme:dark)'),
      f = () => setDark(isDark()),
      o = new MutationObserver(f);
    m.addEventListener('change', f);
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      m.removeEventListener('change', f);
      o.disconnect();
    };
  }, []);
  useEffect(() => {
    onReady?.(editor);
    const n = editor.domElement; // 휴대폰 도구막대가 지금 쓰는 편집기를 찾을 때 쓴다
    if (n) n.tnEditor = Object.assign(editor, { tnBlocks: () => slash(editor, h) });
  }, [editor]);
  return (
    <BlockNoteView
      editor={editor}
      editable={!readOnly}
      theme={dark ? 'dark' : 'light'}
      slashMenu={false}
      sideMenu={false}
      formattingToolbar={false}
    >
      <FormattingToolbarController formattingToolbar={Bar} />
      <SuggestionMenuController triggerCharacter="/" getItems={async q => find(slash(editor, h), q)} />
      <SuggestionMenuController triggerCharacter="@" getItems={async q => atItems(editor, h, q)} />
      <SuggestionMenuController
        triggerCharacter="[["
        getItems={async q => atItems(editor, h, q).filter(x => x.group === '페이지')}
      />
      <SideMenuController sideMenu={p => <SideMenu {...p} dragHandleMenu={Handle} />} />
    </BlockNoteView>
  );
}
const isDark = () =>
  document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme:dark)').matches;

/* ---------- 밖에서 쓰는 것 ---------- */
let bare;
const tool = () => (bare ||= BlockNoteEditor.create({ schema }));
export function mount(el, opt) {
  const root = createRoot(el);
  let ed;
  root.render(
    <Ctx.Provider value={{ host: opt.host, pageId: opt.pageId, doc: opt.doc, user: opt.user, readOnly: opt.readOnly, depth: 0 }}>
      <Editor
        doc={opt.doc}
        aware={opt.aware}
        readOnly={opt.readOnly}
        onReady={e => {
          ed = e;
          opt.onReady?.(e);
        }}
      />
    </Ctx.Provider>,
  );
  return {
    get editor() {
      return ed;
    },
    close: () => setTimeout(() => root.unmount(), 0),
  };
}
export const toBlocks = (doc, frag = 'main') => yXmlFragmentToBlocks(tool(), doc.getXmlFragment(frag));
export function allBlocks(doc) {
  const frags = {},
    main = toBlocks(doc),
    seen = new Set();
  (function w(a) {
    for (const b of a) {
      for (const f of ['columns', 'tabs'].includes(b.type) ? b.props.frags.split(',') : b.type === 'synced' ? [b.props.frag] : [])
        if (f && !seen.has(f) && doc.share.has(f)) {
          seen.add(f);
          frags[f] = toBlocks(doc, f);
          w(frags[f]);
        }
      w(b.children || []);
    }
  })(main);
  return { main, frags };
}
export function append(doc, blocks, frag = 'main') {
  const x = new Y.Doc(),
    f = x.getXmlFragment(frag),
    t = doc.getXmlFragment(frag);
  blocksToYXmlFragment(tool(), fresh(blocks), f);
  const src = f.get(0),
    dst = t.get(0);
  if (!dst) {
    doc.transact(() => {
      blocksToYXmlFragment(tool(), fresh(blocks), t);
    });
    return;
  }
  doc.transact(() =>
    dst.insert(
      dst.length,
      src.toArray().map(n => n.clone()),
    ),
  );
}
const fresh = bs => (bs || []).map(({ id, children, ...b }) => ({ ...b, children: fresh(children) }));
export function replaceAll(doc, blocks, frags = {}) {
  doc.transact(() => {
    for (const [f, b] of [['main', blocks], ...Object.entries(frags)]) {
      const t = doc.getXmlFragment(f);
      t.delete(0, t.length);
      blocksToYXmlFragment(tool(), b, t);
    }
  });
}
// 블록 안에 글자로만 적힌 페이지 이름을 페이지 연결로 바꾼다. 못 찾으면 false
export function linkText(doc, block, name, page) {
  const texts = [],
    inside = n => {
      if (n instanceof Y.XmlText) texts.push(n);
      else n.toArray().forEach(inside);
    };
  const find = n => {
    if (n instanceof Y.XmlText) return;
    if (n.nodeName === 'blockContainer' && n.getAttribute('id') === block) inside(n.get(0));
    else n.toArray().forEach(find);
  };
  for (const k of [...doc.share.keys()]) find(doc.getXmlFragment(k));
  for (const t of texts) {
    const d = t.toDelta(),
      // 이미 링크이거나 코드인 글자는 줄바꿈으로 가려 걸리지 않게 한다
      s = d
        .map(x =>
          Object.keys(x.attributes || {}).some(k => /^(link|code)(--|$)/.test(k)) ? '\n'.repeat(x.insert.length) : x.insert,
        )
        .join(''),
      i = self.V.mention(s, name);
    if (i < 0) continue;
    const end = i + name.trim().length,
      tail = [];
    let at = 0;
    for (const x of d) {
      const r = x.insert.slice(Math.max(0, end - at));
      if (r) tail.push({ ...x, insert: r });
      at += x.insert.length;
    }
    doc.transact(() => {
      const ref = new Y.XmlElement('pageref'),
        rest = new Y.XmlText();
      ref.setAttribute('page', page);
      ref.setAttribute('label', name.trim());
      ref.setAttribute('head', '');
      t.delete(i, t.length - i);
      t.parent.insertAfter(t, tail.length ? [ref, rest] : [ref]);
      if (tail.length) rest.applyDelta(tail);
    });
    return true;
  }
  return false;
}
export const fromMarkdown = t => tool().tryParseMarkdownToBlocks(t),
  fromHTML = t => tool().tryParseHTMLToBlocks(t);
export { TURN, Y, Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates, tex };
