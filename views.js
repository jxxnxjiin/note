'use strict';
/* 서버가 직접 그리는 화면: 로그인, 가입, 공개 게시 페이지 */
const { esc } = require('./public/js/render.js');
const day = t => {
  const d = new Date(Number(t));
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
};
const doc = (title, body, cls = '', desc = '') => `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>${desc ? `\n<meta name="description" content="${esc(desc)}">\n<meta property="og:title" content="${esc(title)}">\n<meta property="og:description" content="${esc(desc)}">` : ''}
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/theme.css">
</head>
<body class="public ${cls}">
${body}
</body>
</html>`;
const input = (id, label, type, auto, v = '', extra = '') =>
  `<label for="${id}">${label}</label><input class="field" id="${id}" name="${id}" type="${type}" autocomplete="${auto}" value="${esc(v)}" required ${extra}>`;
const card = (title, lead, err, fields, button, to = '') =>
  doc(
    title,
    `<main class="gate"><form method="post"${to ? ` action="${to}"` : ''}><h1>${esc(title)}</h1>${lead ? `<p class="sub">${esc(lead)}</p>` : ''}${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}${fields}<button class="btn go">${button}</button></form></main><script src="/js/form.js"></script>`,
    'mint',
  );
const cover = c =>
  /^\/_blob\/[0-9a-f]{32}$/.test(c) ? `background-image:url(${c})` : /^#[0-9a-f]{6}$/i.test(c) ? `background:${c}` : '';
const PW = 'minlength="10"';
module.exports = {
  login: (name, err, email) =>
    card(
      name,
      '팀 계정으로 로그인하세요.',
      err,
      input('email', '이메일', 'email', 'username', email) + input('password', '비밀번호', 'password', 'current-password'),
      '로그인',
    ),
  code: (name, ticket, err) =>
    card(
      name,
      '인증 앱에 보이는 6자리 숫자를 적어 주세요. 휴대폰이 없으면 예비 코드를 적어도 됩니다.',
      err,
      `<input type="hidden" name="ticket" value="${esc(ticket)}">` +
        input(
          'code',
          '인증 코드',
          'text',
          'one-time-code',
          '',
          'autofocus autocapitalize="off" spellcheck="false" maxlength="12"',
        ),
      '로그인',
      '/login/code',
    ),
  join: (title, lead, err, button, f = {}) =>
    card(
      title,
      lead,
      err,
      input('name', '이름', 'text', 'name', f.name) +
        input('email', '이메일', 'email', 'username', f.email) +
        input('password', '비밀번호 (10자 이상)', 'password', 'new-password', '', PW),
      button,
    ),
  setup: (err, f = {}) =>
    card(
      '처음 설정',
      '팀 이름과 관리자 계정을 만듭니다. 팀 이름은 나중에 바꿀 수 있어요.',
      err,
      input('team', '팀 이름', 'text', 'organization', f.team, 'maxlength="40" autofocus') +
        input('name', '내 이름', 'text', 'name', f.name) +
        input('email', '이메일', 'email', 'username', f.email) +
        input('password', '비밀번호 (10자 이상)', 'password', 'new-password', '', PW),
      '시작하기',
    ),
  reset: (title, err) =>
    card(title, '', err, input('password', '새 비밀번호 (10자 이상)', 'password', 'new-password', '', PW), '저장하고 로그인'),
  message: (name, title, text) =>
    doc(name, `<main class="gate"><div><h1>${esc(title)}</h1><p class="sub">${esc(text)}</p></div></main>`, 'mint'),
  site: (name, list) =>
    doc(
      name,
      `<section id="site"><div class="hero"><h1>${esc(name)}</h1><p>${list.length ? `게시된 페이지 ${list.length}개` : '아직 게시된 페이지가 없어요'}</p></div><div id="sitelist">${list.map(d => `<a href="/p/${esc(d.pub.slug)}"><b>${esc((d.icon && !d.icon.startsWith('/') ? d.icon + ' ' : '') + (d.title || '제목 없음'))}</b><small class="sub">${day(d.uat)}</small>${d.snippet ? `<span>${esc(d.snippet)}</span>` : ''}</a>`).join('')}</div></section>`,
    ),
  published: ({ ws, root, page, body, rowProps, navs, home }) =>
    doc(
      root.pub.title && page.id === root.id ? root.pub.title : page.title || '제목 없음',
      `<section id="pub" class="${['serif', 'mono'].includes(page.settings.font) ? 'f-' + page.settings.font : ''}"><nav class="pubnav"><a href="${home}"><b>${esc(root.title || ws)}</b></a>${navs.map(x => `<a href="${esc(x.href)}">${esc(x.title || '제목 없음')}</a>`).join('')}</nav>${page.cover ? `<div class="cover" style="${cover(page.cover)}"></div>` : ''}<article class="${page.settings.full || page.kind === 'database' ? 'full' : ''}">${page.icon ? `<div class="bigicon">${page.icon.startsWith('/_blob/') ? `<img src="${esc(page.icon)}" alt="">` : esc(page.icon)}</div>` : ''}<h1>${esc(page.title || '제목 없음')}</h1>${rowProps.length ? `<dl class="pprops">${rowProps.map(([k, x, c]) => `<dt>${esc(k)}</dt><dd>${c ? `<span class="tag bg-${esc(c)}">${esc(x)}</span>` : esc(x)}</dd>`).join('')}</dl>` : ''}<div class="prose">${body}</div></article></section>${body.includes('class="mermaid"') ? '<script type="module" src="/vendor/diagram.js"></script>' : ''}`,
      ['light', 'dark'].includes(root.pub.theme) ? root.pub.theme : '',
      root.pub.desc || page.snippet,
    ),
  form: (d, v, qs, err, f) =>
    doc(
      v.title || d.title,
      `<main class="gate wide"><form method="post"><h1>${esc(v.title || d.title || '양식')}</h1>${v.desc ? `<p class="sub">${esc(v.desc)}</p>` : ''}${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}${qs
        .map(q => {
          const p = q.prop,
            id = esc(p.id),
            val = f?.get(p.id) || '',
            all = f?.getAll(p.id) || [],
            req = q.req ? ' required' : '',
            lab = `${esc(q.label || p.name)}${q.req ? ' <em>필수</em>' : ''}`,
            when = q.when ? ` data-when="${esc(q.when.p)}" data-is="${esc(q.when.v)}"` : '';
          const inner = ['select', 'status'].includes(p.type)
            ? `<label for="${id}">${lab}</label><select class="field" id="${id}" name="${id}"${req}><option value="">고르세요</option>${(p.options || []).map(o => `<option value="${esc(o.id)}"${o.id === val ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select>`
            : p.type === 'multi'
              ? `<fieldset><legend>${lab}</legend>${(p.options || []).map(o => `<label class="chk"><input type="checkbox" name="${id}" value="${esc(o.id)}"${all.includes(o.id) ? ' checked' : ''}>${esc(o.name)}</label>`).join('')}</fieldset>`
              : p.type === 'checkbox'
                ? `<label class="chk"><input type="checkbox" name="${id}" value="1"${val ? ' checked' : ''}${req}>${lab}</label>`
                : p.type === 'text'
                  ? `<label for="${id}">${lab}</label><textarea class="field" id="${id}" name="${id}" rows="4"${req}>${esc(val)}</textarea>`
                  : `<label for="${id}">${lab}</label><input class="field" id="${id}" name="${id}" type="${{ number: 'number', date: 'date', url: 'url', email: 'email', phone: 'tel' }[p.type] || 'text'}"${p.type === 'number' ? ' step="any"' : ''} value="${esc(val)}"${req}>`;
          return `<div class="q"${when}>${inner}${q.help ? `<p class="sub">${esc(q.help)}</p>` : ''}</div>`;
        })
        .join('')}<button class="btn go">${esc(v.button || '보내기')}</button></form></main><script src="/js/form.js"></script>`,
      'mint',
    ),
};
