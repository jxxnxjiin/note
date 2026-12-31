/* 블록 JSON -> 읽기 전용 HTML / 마크다운. 서버(게시, API)와 화면(버전 미리보기, 내보내기)이 함께 쓴다. */
(function (root) {
  const esc = s =>
    String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const okUrl = u => /^(https?:\/\/|mailto:|tel:|\/_blob\/|\/p\/|#)/i.test(String(u || '').trim()),
    COLORS = ['gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'];
  const colorCls = p =>
    (COLORS.includes(p?.textColor) ? ' tc-' + p.textColor : '') +
    (COLORS.includes(p?.backgroundColor) ? ' bg-' + p.backgroundColor : '') +
    (['center', 'right', 'justify'].includes(p?.textAlignment) ? ' al-' + p.textAlignment : '');
  const EMB = [
    [
      /^https?:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)([\w-]{6,})/,
      'https://www.youtube-nocookie.com/embed/$1',
    ],
    [/^https?:\/\/youtu\.be\/([\w-]{6,})/, 'https://www.youtube-nocookie.com/embed/$1'],
    [/^https?:\/\/(?:www\.)?vimeo\.com\/(\d+)/, 'https://player.vimeo.com/video/$1'],
    [/^(https?:\/\/(?:www\.)?figma\.com\/.+)/, 'https://www.figma.com/embed?embed_host=share&url=$E'],
    [/^https?:\/\/(?:www\.)?loom\.com\/share\/(\w+)/, 'https://www.loom.com/embed/$1'],
    [/^https?:\/\/open\.spotify\.com\/(track|album|playlist|episode|show)\/(\w+)/, 'https://open.spotify.com/embed/$1/$2'],
    [/^https?:\/\/codepen\.io\/([\w-]+)\/pen\/(\w+)/, 'https://codepen.io/$1/embed/$2?default-tab=result'],
    [/^(https:\/\/docs\.google\.com\/(?:document|spreadsheets|presentation|forms)\/d\/(?:e\/)?[\w-]+).*/, '$1/preview'],
    [/^(https:\/\/www\.google\.com\/maps\/embed\?.+)/, '$1'],
    [/^https:\/\/miro\.com\/app\/board\/([\w=-]+)/, 'https://miro.com/app/live-embed/$1/'],
  ];
  const embedUrl = u => {
    for (const [re, to] of EMB) {
      const m = re.exec(u || '');
      if (m) return to.replace('$E', encodeURIComponent(m[1])).replace(/\$(\d)/g, (_, n) => m[n] || '');
    }
    return null;
  };
  const plainOf = c =>
    Array.isArray(c)
      ? c
          .map(x =>
            x.type === 'link'
              ? plainOf(x.content)
              : x.type === 'text'
                ? x.text
                : x.type === 'mention'
                  ? '@' + (x.props.label || '')
                  : x.type === 'pageref'
                    ? x.props.label || ''
                    : x.type === 'date'
                      ? x.props.at || ''
                      : x.type === 'eq'
                        ? x.props.tex
                        : '',
          )
          .join('')
      : typeof c === 'string'
        ? c
        : '';
  function inl(c, o) {
    if (typeof c === 'string') return esc(c);
    return (c || [])
      .map(x => {
        if (x.type === 'link')
          return okUrl(x.href)
            ? `<a href="${esc(x.href)}" target="_blank" rel="noopener noreferrer">${inl(x.content, o)}</a>`
            : inl(x.content, o);
        if (x.type === 'mention') return `<span class="mn">@${esc(o.person?.(x.props.user) || x.props.label || '팀원')}</span>`;
        if (x.type === 'pageref') {
          const p = o.page?.(x.props.page);
          return p?.href
            ? `<a class="pl" href="${esc(p.href)}">${esc(p.title + (x.props.head ? ' › ' + x.props.head : ''))}</a>`
            : `<span class="pl off">${esc((p?.title || x.props.label || '페이지') + (x.props.head ? ' › ' + x.props.head : ''))}</span>`;
        }
        if (x.type === 'date') return `<span class="mn">${esc(o.date?.(x.props.at) || x.props.at)}</span>`;
        if (x.type === 'eq') return o.tex ? o.tex(x.props.tex, false) : `<code>${esc(x.props.tex)}</code>`;
        const s = x.styles || {};
        let h = esc(x.text);
        if (s.code) h = `<code>${h}</code>`;
        if (s.bold) h = `<strong>${h}</strong>`;
        if (s.italic) h = `<em>${h}</em>`;
        if (s.strike) h = `<s>${h}</s>`;
        if (s.underline) h = `<u>${h}</u>`;
        const k = colorCls(s).trim();
        return k ? `<span class="${k}">${h}</span>` : h;
      })
      .join('');
  }
  const LI = { bulletListItem: 'ul', numberedListItem: 'ol', checkListItem: 'ul' };
  function html(blocks, o = {}, depth = 0) {
    let h = '',
      list = null;
    const close = () => {
        if (list) {
          h += `</${list}>`;
          list = null;
        }
      },
      all = o.root || (o.root = blocks);
    for (const b of blocks || []) {
      const p = b.props || {},
        k = colorCls(p),
        kids = b.children?.length && depth < 20 ? html(b.children, o, depth + 1) : '',
        tag = LI[b.type],
        id = ` id="b-${esc(b.id)}"`;
      if (tag) {
        if (list && list !== tag) close();
        if (!list) {
          h += tag === 'ol' && p.start > 1 ? `<ol start="${Number(p.start)}">` : `<${tag}>`;
          list = tag;
        }
        h += `<li class="${(b.type === 'checkListItem' ? 'ck' + (p.checked ? ' on' : '') : '') + k}">${inl(b.content, o)}${kids}</li>`;
        continue;
      }
      close();
      const ind = kids ? `<div class="ind">${kids}</div>` : '';
      switch (b.type) {
        case 'heading': {
          const n = Math.min(6, (Number(p.level) || 1) + 1);
          h += p.isToggleable
            ? `<details${id}><summary><h${n} class="${k}">${inl(b.content, o)}</h${n}></summary>${ind}</details>`
            : `<h${n}${id} class="${k}">${inl(b.content, o)}</h${n}>${ind}`;
          break;
        }
        case 'toggleListItem':
          h += `<details${id}><summary class="${k}">${inl(b.content, o)}</summary>${ind}</details>`;
          break;
        case 'quote':
          h += `<blockquote class="${k}">${inl(b.content, o)}${ind}</blockquote>`;
          break;
        case 'callout':
          h += `<div class="callout${k}"><span class="ci">${esc(p.icon || '💡')}</span><div>${inl(b.content, o)}${kids}</div></div>`;
          break;
        case 'codeBlock':
          h += `<pre><code>${esc(plainOf(b.content))}</code></pre>`;
          break;
        case 'divider':
        case 'pageBreak':
          h += '<hr>';
          break;
        case 'table':
          h +=
            '<div class="scroll"><table>' +
            (b.content?.rows || [])
              .map(
                (r, i) =>
                  `<tr>${r.cells
                    .map((c, j) => {
                      const t = i < (b.content.headerRows || 0) || j < (b.content.headerCols || 0) ? 'th' : 'td',
                        cp = c.props || {};
                      return `<${t} class="${colorCls(cp).trim()}"${cp.colspan > 1 ? ` colspan="${Number(cp.colspan)}"` : ''}${cp.rowspan > 1 ? ` rowspan="${Number(cp.rowspan)}"` : ''}>${inl(c.content ?? c, o)}</${t}>`;
                    })
                    .join('')}</tr>`,
              )
              .join('') +
            '</table></div>';
          break;
        case 'image':
          if (okUrl(p.url))
            h += `<figure class="${k}"><img src="${esc(o.file ? o.file(p.url) : p.url)}" alt="${esc(p.caption || '')}"${p.previewWidth ? ` style="width:${Number(p.previewWidth)}px"` : ''} loading="lazy">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`;
          break;
        case 'video': {
          const e = embedUrl(p.url);
          if (e) h += frame(e);
          else if (okUrl(p.url)) h += `<figure><video controls src="${esc(p.url)}"></video></figure>`;
          break;
        }
        case 'audio':
          if (okUrl(p.url)) h += `<audio controls src="${esc(p.url)}"></audio>`;
          break;
        case 'file':
          if (okUrl(p.url)) h += `<p><a class="fl" href="${esc(p.url)}">${esc(p.name || '파일')}</a></p>`;
          break;
        case 'embed': {
          const e = embedUrl(p.url);
          h += e
            ? frame(e, p.height)
            : okUrl(p.url)
              ? `<p><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.url)}</a></p>`
              : '';
          break;
        }
        case 'bookmark':
          if (okUrl(p.url))
            h += `<a class="bm${/^https:/.test(p.image || '') ? ' pic' : ''}" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer"><span class="bmt"><b>${esc(p.title || p.url)}</b>${p.desc ? `<span>${esc(p.desc)}</span>` : ''}<small>${esc(p.url.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0])}</small></span>${/^https:/.test(p.image || '') ? `<img src="${esc(p.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</a>`;
          break;
        case 'equation':
          h += o.tex ? `<div class="eq">${o.tex(p.tex, true)}</div>` : `<pre><code>${esc(p.tex)}</code></pre>`;
          break;
        case 'mermaid':
          h += `<pre class="mermaid"><code>${esc(p.code)}</code></pre>`;
          break;
        case 'toc':
          h += `<nav class="toc">${heads(all)
            .map(x => `<a style="padding-left:${(x.level - 1) * 16}px" href="#b-${esc(x.id)}">${esc(x.text)}</a>`)
            .join('')}</nav>`;
          break;
        case 'subpage': {
          const x = o.page?.(p.page);
          if (x)
            h += x.href
              ? `<p><a class="pl" href="${esc(x.href)}">${esc((x.icon ? x.icon + ' ' : '') + x.title)}</a></p>`
              : `<p>${esc(x.title)}</p>`;
          break;
        }
        case 'database':
          h += o.database?.(p.db, p.view) || '';
          break;
        case 'columns':
          h += `<div class="cols">${String(p.frags || '')
            .split(',')
            .filter(Boolean)
            .map(f => `<div>${html(o.frags?.[f], { ...o, root: all }, depth + 1)}</div>`)
            .join('')}</div>`;
          break;
        case 'tabs': {
          let n = [];
          try {
            n = JSON.parse(p.names);
          } catch {}
          const f = String(p.frags || '')
            .split(',')
            .filter(Boolean)
            .slice(0, 8);
          h += `<div class="ptabs">${f.map((_, i) => `<input type="radio" name="t-${esc(b.id)}" id="t-${esc(b.id)}-${i}"${i ? '' : ' checked'}><label for="t-${esc(b.id)}-${i}">${esc(n[i] || `탭 ${i + 1}`)}</label>`).join('')}${f.map(x => `<div>${html(o.frags?.[x], { ...o, root: all }, depth + 1)}</div>`).join('')}</div>`;
          break;
        }
        case 'synced':
          h += o.synced ? o.synced(p.src, p.frag) : html(o.frags?.[p.frag], { ...o, root: all }, depth + 1);
          break;
        case 'button':
        case 'breadcrumb':
          break;
        default: {
          const x = inl(b.content, o);
          h += x || kids ? `<p${id} class="${k}">${x}</p>${ind}` : '';
        }
      }
    }
    close();
    return h;
  }
  const frame = (u, h) =>
    `<div class="emb"${h ? ` style="aspect-ratio:auto;height:${Math.min(1200, Number(h) || 400)}px"` : ''}><iframe src="${esc(u)}" loading="lazy" allowfullscreen sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"></iframe></div>`;
  const heads = bs => {
    const out = [];
    (function w(a) {
      for (const b of a || []) {
        if (b.type === 'heading')
          out.push({ id: b.id, level: Math.min(4, Number(b.props?.level) || 1), text: plainOf(b.content) });
        w(b.children);
      }
    })(bs);
    return out.filter(x => x.text);
  };
  function text(blocks) {
    const out = [];
    (function w(a) {
      for (const b of a || []) {
        const t =
          b.type === 'table'
            ? (b.content?.rows || []).map(r => r.cells.map(c => plainOf(c.content ?? c)).join(' ')).join('\n')
            : plainOf(b.content) || b.props?.caption || b.props?.tex || b.props?.title || '';
        if (t) out.push(t);
        w(b.children);
      }
    })(blocks);
    return out.join('\n');
  }
  function md(blocks, o = {}, ind = '') {
    const I = c =>
      (c || [])
        .map(x => {
          if (x.type === 'link') return `[${I(x.content)}](${x.href})`;
          if (x.type === 'pageref') return `[[${o.title?.(x.props.page) || x.props.label || ''}${x.props.head ? '#' + x.props.head : ''}]]`;
          if (x.type === 'mention') return '@' + (o.person?.(x.props.user) || x.props.label || '');
          if (x.type === 'date') return x.props.at;
          if (x.type === 'eq') return `$${x.props.tex}$`;
          const s = x.styles || {};
          let t = x.text;
          if (s.code) return '`' + t + '`';
          const w = m => {
            t = t.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a, c2, b) => (c2 ? a + m + c2 + m + b : _));
          };
          if (s.bold) w('**');
          if (s.italic) w('*');
          if (s.strike) w('~~');
          return t;
        })
        .join('');
    const out = [];
    let n = 0,
      prev = '';
    for (const b of blocks || []) {
      const p = b.props || {};
      let t = Array.isArray(b.content) ? I(b.content) : '',
        x;
      n = b.type === 'numberedListItem' ? n + 1 : 0;
      switch (b.type) {
        case 'heading':
          x = '#'.repeat(Math.min(6, (Number(p.level) || 1) + 1)) + ' ' + t;
          break;
        case 'bulletListItem':
        case 'toggleListItem':
          x = '- ' + t;
          break;
        case 'numberedListItem':
          x = n + '. ' + t;
          break;
        case 'checkListItem':
          x = `- [${p.checked ? 'x' : ' '}] ${t}`;
          break;
        case 'quote':
          x = '> ' + t;
          break;
        case 'callout':
          x = `> [!note] ${p.icon || ''}\n${ind}> ${t}`;
          break;
        case 'codeBlock':
          x = '```' + (p.language || '') + '\n' + plainOf(b.content) + '\n```';
          break;
        case 'mermaid':
          x = '```mermaid\n' + p.code + '\n```';
          break;
        case 'divider':
          x = '---';
          break;
        case 'equation':
          x = '$$\n' + p.tex + '\n$$';
          break;
        case 'table':
          x = (b.content?.rows || [])
            .map(
              (r, i) =>
                `| ${r.cells.map(c => I(c.content ?? c).replace(/\|/g, '\\|')).join(' | ')} |` +
                (i ? '' : `\n|${r.cells.map(() => ' --- |').join('')}`),
            )
            .join('\n');
          break;
        case 'image':
          x = `![${p.caption || ''}](${p.url})`;
          break;
        case 'video':
        case 'audio':
        case 'file':
        case 'embed':
        case 'bookmark':
          x = `[${p.name || p.title || p.caption || p.url}](${p.url})`;
          break;
        case 'subpage':
          x = `[[${o.title?.(p.page) || ''}]]`;
          break;
        case 'database':
          x = o.database?.(p.db) || '';
          break;
        case 'columns':
          x = String(p.frags || '')
            .split(',')
            .map(f => md(o.frags?.[f], o))
            .join('\n');
          break;
        case 'tabs': {
          let nm = [];
          try {
            nm = JSON.parse(p.names);
          } catch {}
          x = String(p.frags || '')
            .split(',')
            .filter(Boolean)
            .map((f, i) => `**${nm[i] || `탭 ${i + 1}`}**\n\n${md(o.frags?.[f], o)}`)
            .join('\n');
          break;
        }
        case 'synced':
          x = md(o.frags?.[p.frag], o);
          break;
        case 'toc':
        case 'button':
        case 'breadcrumb':
          x = '';
          break;
        default:
          x = t;
      }
      const li = !!LI[b.type] || b.type === 'toggleListItem',
        kids = b.children?.length ? md(b.children, o, ind + (li ? '    ' : '')) : '';
      if (out.length && !(li && prev === 'li')) out.push('');
      if (x)
        out.push(
          x
            .split('\n')
            .map(l => ind + l)
            .join('\n'),
        );
      if (kids) out.push(kids.replace(/\n+$/, ''));
      prev = li ? 'li' : '';
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n') + (ind ? '' : '\n');
  }
  const R = { esc, okUrl, html, md, text, heads, embedUrl, plainOf, inl };
  if (typeof module !== 'undefined') module.exports = R;
  else root.Render = R;
})(typeof self !== 'undefined' ? self : this);
