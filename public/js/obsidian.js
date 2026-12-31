/* 옵시디언 마크다운에서 표준 마크다운에 없는 것(맨 위 속성, [[연결]], ![[넣기]])을 읽는다. 화면과 시험이 함께 쓴다. */
(function (root) {
  const NAME = { tags: '태그', tag: '태그', aliases: '별칭', alias: '별칭', date: '날짜' },
    MEDIA = /\.(png|jpe?g|gif|webp|svg|avif|bmp|pdf|mp4|mov|webm|mp3|wav|m4a|ogg)$/i;
  const bare = s => {
      s = s.trim();
      return /^(["']).*\1$/.test(s) ? s.slice(1, -1) : s;
    },
    // [a, "b, c", [[d]]] 를 나눈다. 따옴표와 [[ ]] 안의 쉼표는 그대로 둔다
    items = s => (s.match(/(?:"[^"]*"|'[^']*'|\[\[.*?\]\]|[^,])+/g) || []).map(bare).filter(Boolean);
  // 맨 위 --- 사이의 속성. 속성이 아니라 그냥 구분선이면 글을 건드리지 않는다
  function front(t) {
    t = t.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    const m = /^---[ \t]*\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/.exec(t),
      L = (m?.[1] || '').split('\n').filter(x => x.trim() && !/^\s*#/.test(x));
    if (!m || (L.length && !/^[^\s:-][^:]*:(\s|$)/.test(L[0]))) return { props: [], aliases: [], text: t };
    const props = [];
    for (const s of L) {
      const k = /^([^\s:-][^:]*):(?:\s+(.*))?$/.exec(s);
      if (k) {
        const v = (k[2] || '').trim();
        props.push([bare(k[1]), /^\[(?!\[).*\]$/.test(v) ? items(v.slice(1, -1)) : v && !/^[|>][+-]?$/.test(v) ? [bare(v)] : []]);
      } else props.at(-1)[1].push(bare(s.replace(/^\s*-\s+/, '')));
    }
    return {
      props: props.filter(p => p[1].length),
      aliases: props.filter(p => /^alias(es)?$/i.test(p[0])).flatMap(p => p[1]),
      text: t.slice(m[0].length).replace(/^\n+/, ''),
    };
  }
  const enc = s => encodeURIComponent(s.trim()).replace(/[()'*_~]/g, c => '%' + c.charCodeAt(0).toString(16));
  // 연결을 나중에 페이지로 바꿀 임시 링크로 적는다. self는 이 노트의 이름([[#제목]]이 가리키는 곳)
  function links(t, self = '') {
    return t
      .split(/(^[ \t]*```[\s\S]*?^[ \t]*```|`[^`\n]+`)/m)
      .map((s, i) =>
        i % 2
          ? s
          : s.replace(/(!?)\[\[([^\]|#\n]*)(?:#([^\]|\n]*))?(?:\\?\|([^\]\n]*))?\]\]/g, (all, bang, name, head, label) => {
              name = name.trim().replace(/\\$/, '');
              if (bang && MEDIA.test(name)) return `![](${encodeURI(name).replace(/[()]/g, c => (c === '(' ? '%28' : '%29'))})`;
              const to = name || self;
              if (!to) return all;
              head = (head || '').split('#').pop().trim();
              if (head.startsWith('^')) head = ''; // 블록 번호는 옮길 수 없어 노트까지만 잇는다
              return `[${label?.trim() || to + (head ? ' › ' + head : '')}](#${bang ? 'emb' : 'ref'}:${enc(to)}${head ? '#' + enc(head) : ''})`;
            }),
      )
      .join('');
  }
  // 위에서 만든 임시 링크를 다시 읽는다
  function target(href) {
    const m = /^#(ref|emb):([^#]*)(?:#(.*))?$/.exec(href || ''),
      dec = s => {
        try {
          return decodeURIComponent(s);
        } catch {
          return s;
        }
      };
    return m && { embed: m[1] === 'emb', name: dec(m[2]).replace(/\.md$/i, ''), head: dec(m[3] || '') };
  }
  // 속성을 본문 맨 위에 놓을 표로 만든다
  const table = (props, self) =>
    props.length
      ? '| 속성 | 값 |\n| --- | --- |\n' +
        props
          .map(
            ([k, v]) =>
              `| ${[NAME[k.toLowerCase()] || k, links(v.join(', '), self)].map(x => x.replace(/\|/g, '\\|').replace(/</g, '&lt;')).join(' | ')} |`,
          )
          .join('\n') +
        '\n\n'
      : '';
  const O = { front, links, target, table };
  if (typeof module !== 'undefined') module.exports = O;
  else root.Obs = O;
})(typeof self !== 'undefined' ? self : this);
