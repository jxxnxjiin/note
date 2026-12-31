'use strict';
/* 서버에서 본문을 쓴다(API, 예약된 주간 보고). 편집기(BlockNote)가 Yjs에 두는 모양 그대로 만들어서, 열려 있는 화면에도 바로 나타난다. */
const Y = require('yjs'),
  crypto = require('node:crypto');
const LOOK = { backgroundColor: 'default', textColor: 'default' },
  BASE = {
    paragraph: { ...LOOK, textAlignment: 'left' },
    heading: { ...LOOK, textAlignment: 'left', level: 1, isToggleable: false },
    bulletListItem: { ...LOOK, textAlignment: 'left' },
    numberedListItem: { ...LOOK, textAlignment: 'left' },
    checkListItem: { ...LOOK, textAlignment: 'left', checked: false },
    toggleListItem: { ...LOOK, textAlignment: 'left' },
    quote: { ...LOOK },
    callout: { icon: '💡', textColor: 'default', backgroundColor: 'gray' },
    codeBlock: { language: 'text' },
    divider: {},
    image: { textAlignment: 'left', backgroundColor: 'default', name: '', url: '', caption: '' },
  };
const inline = c => (typeof c === 'string' ? (c ? [{ type: 'text', text: c, styles: {} }] : []) : c || []);
// 빠진 값을 채워 편집기의 JSON과 같은 모양으로 만든다
const full = l =>
  l.map(b => ({
    id: b.id || crypto.randomUUID(),
    type: BASE[b.type] || b.type === 'table' ? b.type : 'paragraph',
    props: b.type === 'table' ? { textColor: 'default' } : { ...(BASE[b.type] || BASE.paragraph), ...b.props },
    content: b.type === 'table' ? b.content : ['divider', 'image'].includes(b.type) ? undefined : inline(b.content),
    children: full(b.children || []),
  }));
const put = (n, a) => {
  for (const k in a) if (a[k] !== undefined) n.setAttribute(k, a[k]);
  return n;
};
function words(content, code) {
  const out = [];
  let t = null;
  const add = (s, at) => {
    if (!s) return;
    if (!t) out.push((t = { x: new Y.XmlText(), d: [] }));
    t.d.push({ insert: s, ...(Object.keys(at).length ? { attributes: at } : {}) });
  };
  const marks = s =>
    Object.fromEntries(
      Object.entries(s || {}).flatMap(([k, v]) =>
        v === true ? [[k, {}]] : typeof v === 'string' ? [[k, { stringValue: v }]] : [],
      ),
    );
  // 줄바꿈은 편집기가 쓰는 hardBreak로 바꾼다. 코드에서는 글자 그대로 둔다
  const lines = (v, at) => {
    if (code) return add(v, at);
    v.split('\n').forEach((x, i) => {
      if (i) brk();
      add(x, at);
    });
  };
  const brk = () => {
    t = null;
    out.push({ x: new Y.XmlElement('hardBreak') });
  };
  for (const c of inline(content)) {
    if (c.type === 'text') lines(c.text, marks(c.styles));
    else if (c.type === 'link') for (const y of inline(c.content)) lines(y.text, { ...marks(y.styles), link: { href: c.href } });
    else {
      t = null;
      out.push({ x: put(new Y.XmlElement(c.type), c.props) });
    }
  }
  if (!out.length) out.push({ x: new Y.XmlText() });
  return out;
}
function node(b) {
  const box = put(new Y.XmlElement('blockContainer'), { id: b.id }),
    n = put(new Y.XmlElement(b.type), b.props),
    later = [];
  const text = (p, c) => {
    const w = words(c, b.type === 'codeBlock');
    p.insert(
      0,
      w.map(x => x.x),
    );
    for (const x of w) if (x.d) later.push(() => x.x.applyDelta(x.d));
  };
  if (b.type === 'table')
    n.insert(
      0,
      (b.content?.rows || []).map((r, i) => {
        const tr = new Y.XmlElement('tableRow');
        tr.insert(
          0,
          r.cells.map(c => {
            const td = put(new Y.XmlElement(i < (b.content.headerRows || 0) ? 'tableHeader' : 'tableCell'), {
                ...LOOK,
                textAlignment: 'left',
                colspan: 1,
                rowspan: 1,
              }),
              p = new Y.XmlElement('tableParagraph');
            td.insert(0, [p]);
            text(p, c.content ?? c);
            return td;
          }),
        );
        return tr;
      }),
    );
  else if (b.content !== undefined) text(n, b.content);
  box.insert(0, [n]);
  if (b.children.length) {
    const g = new Y.XmlElement('blockGroup'),
      k = b.children.map(node);
    g.insert(
      0,
      k.map(x => x.box),
    );
    box.insert(1, [g]);
    for (const x of k) later.push(...x.later);
  }
  return { box, later };
}
// blocks를 본문 끝에 붙인다. replace면 있던 본문을 비운다. 채운 블록 JSON을 돌려준다
function write(doc, blocks, replace) {
  const l = full(blocks);
  doc.transact(() => {
    const f = doc.getXmlFragment('main');
    if (!f.length) f.insert(0, [new Y.XmlElement('blockGroup')]);
    const g = f.get(0);
    if (replace) g.delete(0, g.length);
    const k = l.map(node);
    g.insert(
      g.length,
      k.map(x => x.box),
    );
    for (const x of k) x.later.forEach(f => f());
  });
  return l;
}

/* 마크다운 -> 블록. 제목, 목록(들여쓰기), 할 일, 인용, 콜아웃, 코드, 표, 이미지, 구분선, 굵게·기울임·코드·취소선·링크 */
function spans(s) {
  const out = [],
    re =
      /(`[^`]+`)|(\*\*|__)(?=\S)([\s\S]*?\S)\2|(\*|_)(?=\S)([^*_]*?\S)\4(?!\w)|~~(?=\S)([\s\S]*?\S)~~|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let i = 0,
    m;
  const text = (t, styles = {}) => t && out.push({ type: 'text', text: t, styles });
  while ((m = re.exec(s))) {
    text(s.slice(i, m.index));
    i = re.lastIndex;
    if (m[1]) text(m[1].slice(1, -1), { code: true });
    else if (m[3]) text(m[3], { bold: true });
    else if (m[5]) text(m[5], { italic: true });
    else if (m[6]) text(m[6], { strike: true });
    else if (/^(https?:\/\/|mailto:|tel:|\/)/i.test(m[8]))
      out.push({ type: 'link', href: m[8], content: [{ type: 'text', text: m[7], styles: {} }] });
    else text(m[7]);
  }
  text(s.slice(i));
  return out;
}
function fromMarkdown(md) {
  const L = String(md).replace(/\r/g, '').split('\n'),
    root = [],
    stack = []; // 목록의 들여쓰기 단계
  const top = b => {
    stack.length = 0;
    root.push(b);
  };
  for (let i = 0; i < L.length; i++) {
    const s = L[i];
    let m;
    if (!s.trim()) continue;
    if ((m = /^\s*```(\w*)/.exec(s))) {
      const c = [];
      while (++i < L.length && !/^\s*```/.test(L[i])) c.push(L[i]);
      top({ type: 'codeBlock', props: { language: m[1] || 'text' }, content: c.join('\n') });
    } else if ((m = /^(#{1,6})\s+(.*)/.exec(s))) top({ type: 'heading', props: { level: m[1].length }, content: spans(m[2]) });
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(s)) top({ type: 'divider' });
    else if ((m = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(?:\[([ xX])\]\s+)?(.*)/.exec(s))) {
      const d = m[1].replace(/\t/g, '    ').length,
        b = {
          type: m[4] !== undefined ? 'checkListItem' : m[3] ? 'numberedListItem' : 'bulletListItem',
          props: m[4] !== undefined ? { checked: m[4] !== ' ' } : {},
          content: spans(m[5]),
          children: [],
        };
      while (stack.length && stack.at(-1).d >= d) stack.pop();
      (stack.length ? stack.at(-1).b.children : root).push(b);
      stack.push({ d, b });
    } else if (/^\s*>/.test(s)) {
      const q = [s];
      while (/^\s*>/.test(L[i + 1] || '')) q.push(L[++i]);
      const t = q.map(x => x.replace(/^\s*>\s?/, '')),
        c = /^\[!\w+\][+-]?\s*(.*)/.exec(t[0]);
      top(
        c
          ? { type: 'callout', props: c[1] && [...c[1]].length <= 3 ? { icon: c[1] } : {}, content: spans(t.slice(1).join('\n')) }
          : { type: 'quote', content: spans(t.join('\n')) },
      );
    } else if (/^\s*\|.*\|\s*$/.test(s) && /^\s*\|?[\s:|-]+\|?\s*$/.test(L[i + 1] || '')) {
      const cells = x =>
          x
            .trim()
            .replace(/^\||\|$/g, '')
            .split(/(?<!\\)\|/)
            .map(y => spans(y.trim().replace(/\\\|/g, '|'))),
        rows = [{ cells: cells(s) }];
      i++;
      while (/^\s*\|.*\|\s*$/.test(L[i + 1] || '')) rows.push({ cells: cells(L[++i]) });
      top({
        type: 'table',
        content: {
          type: 'tableContent',
          headerRows: 1,
          rows: rows.map(r => ({ cells: rows[0].cells.map((_, k) => r.cells[k] || []) })),
        },
      });
    } else if ((m = /^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(s))) top({ type: 'image', props: { url: m[2], caption: m[1] } });
    else {
      const p = [s.trim()];
      while (L[i + 1]?.trim() && !/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|```|\||!\[)/.test(L[i + 1])) p.push(L[++i].trim());
      top({ type: 'paragraph', content: spans(p.join('\n')) });
    }
  }
  return root;
}
module.exports = { write, fromMarkdown };
