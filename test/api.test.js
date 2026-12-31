'use strict';
/* 묶은 Worker를 Workers 런타임에서 켜고 주소로 시험한다. npm test가 먼저 묶는다. */
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  Y = require('yjs');
const { start, SETUP_KEY } = require('./app'),
  { SeoulDate } = require('../seoul'),
  b64 = u => Buffer.from(u).toString('base64'),
  un = s => new Uint8Array(Buffer.from(s, 'base64'));
test('API', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-'));
  let app = await start(dir),
    base = app.base;
  t.after(async () => {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const form = (p, d, c) =>
      fetch(base + p, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded', ...(c ? { cookie: c } : {}) },
        body: new URLSearchParams(d),
      }),
    ck = r => /tn=[\w-]+/.exec(r.headers.get('set-cookie') || '')?.[0];
  const api = (c, tok) => async (m, p, d, raw) => {
    const r = await fetch(base + '/api/' + p, {
      method: m,
      headers: {
        ...(tok ? { authorization: 'Bearer ' + tok } : { cookie: c || '' }),
        ...(d && !raw ? { 'content-type': 'application/json' } : {}),
      },
      body: raw ? d : d ? JSON.stringify(d) : undefined,
    });
    return { s: r.status, b: await r.json() };
  };
  let A, B, G, uA, uB, cA;
  await t.test('처음 설정, 초대, 로그인', async () => {
    assert.equal((await fetch(base + '/setup?key=x')).status, 403);
    assert.equal((await form('/setup?key=' + SETUP_KEY, { name: '민지', email: 'a@x.co', password: '짧다' })).status, 400);
    const r = await form('/setup?key=' + SETUP_KEY, { name: '민지', email: 'a@x.co', password: 'password-1234' });
    assert.equal(r.status, 303);
    cA = ck(r);
    A = api(cA);
    uA = (await A('GET', 'boot')).b.me.id;
    assert.equal((await fetch(base + '/setup?key=x', { redirect: 'manual' })).status, 303);
    const inv = (await A('POST', 'invites', {})).b.url.replace(/^https?:\/\/[^/]+/, ''),
      j = await form(inv, { name: '준호', email: 'b@x.co', password: 'password-1234' });
    B = api(ck(j));
    uB = (await B('GET', 'boot')).b.me.id;
    assert.equal((await form(inv, { name: 'x', email: 'c@x.co', password: 'password-1234' })).status, 404);
    assert.equal((await B('POST', 'invites', {})).s, 403);
    assert.equal((await form('/login', { email: 'a@x.co', password: 'nope' })).status, 401);
    assert.equal((await api('')('GET', 'boot')).s, 401);
    const x = await fetch(base + '/api/pages', {
      method: 'POST',
      headers: { cookie: cA, origin: 'https://evil.example', 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(x.status, 403);
  });
  await t.test('페이지, 중첩, 이동 제한', async () => {
    await A('POST', 'pages', { id: 'page1', title: '하나' });
    await A('POST', 'pages', { id: 'page2', title: '둘', parent: 'page1' });
    assert.equal((await A('PATCH', 'pages/page1', { parent: 'page2' })).s, 400);
    assert.equal((await A('POST', 'pages', { id: 'page1' })).s, 409);
    assert.equal((await B('PATCH', 'pages/page2', { title: '둘!' })).b.title, '둘!');
    assert.equal((await B('PATCH', 'pages/page2', { title: 5 })).s, 400);
  });
  await t.test('권한', async () => {
    await A('POST', 'pages', { id: 'priv1', title: '비밀', access: { team: 'none', users: { [uA]: 'full' } } });
    await A('POST', 'pages', { id: 'priv2', title: '비밀 하위', parent: 'priv1' });
    assert.equal((await B('GET', 'pages/priv2')).s, 404);
    assert.ok(!(await B('GET', 'boot')).b.pages.some(p => p.id.startsWith('priv')));
    assert.equal((await B('POST', 'doc/priv1/sync', {})).s, 404);
    assert.equal((await B('GET', 'search?q=' + encodeURIComponent('비밀'))).b.length, 0);
    await A('PATCH', 'pages/priv1', { access: { team: 'none', users: { [uA]: 'full', [uB]: 'comment' } } });
    assert.equal((await B('GET', 'pages/priv2')).s, 200);
    assert.equal((await B('PATCH', 'pages/priv2', { title: 'x' })).s, 403);
    assert.equal((await B('POST', 'pages/priv2/comments', { body: '좋아요' })).s, 200);
    assert.equal((await B('PATCH', 'pages/priv1', { access: null })).s, 403);
    const g = (await A('POST', 'invites', { page: 'page1', level: 'view' })).b.url.replace(/^https?:\/\/[^/]+/, '');
    G = api(ck(await form(g, { name: '손님', email: 'g@x.co', password: 'password-1234' })));
    const gb = (await G('GET', 'boot')).b;
    assert.deepEqual(gb.pages.map(p => p.id).sort(), ['page1', 'page2']);
    assert.equal((await G('POST', 'pages', { id: 'gpage' })).s, 403);
    assert.equal((await G('PATCH', 'pages/page1', { title: 'x' })).s, 403);
  });
  await t.test('맨 위로 꺼내도 보는 사람이 늘지 않는다', async () => {
    const only = { team: 'none', users: { [uA]: 'full' } };
    await A('POST', 'pages', { id: 'mybox', title: '내 상자', access: only });
    await A('POST', 'pages', { id: 'mykid', title: '내 하위', parent: 'mybox' });
    assert.deepEqual((await A('PATCH', 'pages/mykid', { parent: null })).b.access, only);
    assert.equal((await B('GET', 'pages/mykid')).s, 404);
    await A('PATCH', 'pages/mykid', { access: null });
    assert.equal((await B('GET', 'pages/mykid')).s, 200);
  });
  await t.test('동시 편집은 글자 단위로 합쳐지고 다시 켜도 남는다', async () => {
    const a = new Y.Doc(),
      b = new Y.Doc();
    a.getText('t').insert(0, '가나');
    b.getText('t').insert(0, '다라');
    await Promise.all([
      A('POST', 'doc/page1', { u: b64(Y.encodeStateAsUpdate(a)) }),
      B('POST', 'doc/page1', { u: b64(Y.encodeStateAsUpdate(b)) }),
    ]);
    await A('POST', 'doc/page1/blocks', {
      blocks: {
        main: [{ id: 'x', type: 'paragraph', props: {}, content: [{ type: 'text', text: '찾을내용 <b>', styles: {} }] }],
      },
      body: '찾을내용 <b>',
      links: ['page2'],
      snippet: '찾을',
    });
    await app.close();
    app = await start(dir);
    base = app.base;
    const r = (await B('POST', 'doc/page1/sync', {})).b,
      c = new Y.Doc();
    Y.applyUpdate(c, un(r.u));
    const s = c.getText('t').toString();
    assert.ok(s.length === 4 && s.includes('가나') && s.includes('다라'), s);
    assert.equal((await B('GET', 'search?q=' + encodeURIComponent('찾을내용'))).b[0].id, 'page1');
    assert.equal((await B('GET', 'search?q=%25')).b.length, 0);
    assert.match((await A('GET', 'pages/page1?format=md')).b.markdown, /찾을내용/);
  });
  await t.test('데이터베이스: 번호, 속성 병합, 담당 알림, 자동화, 버튼', async () => {
    const def = {
      props: [
        { id: 'title', name: '이름', type: 'title' },
        {
          id: 'st',
          name: '상태',
          type: 'status',
          options: [
            { id: 'a', name: '할 일', group: 'todo' },
            { id: 'z', name: '완료', group: 'done' },
          ],
        },
        { id: 'who', name: '담당', type: 'person' },
        { id: 'done', name: '끝난 날', type: 'date' },
      ],
      views: [
        { id: 'v1', name: '표', type: 'table' },
        {
          id: 'f1',
          name: '신청',
          type: 'form',
          open: true,
          key: 'secret1',
          questions: [{ p: 'title', req: true }, { p: 'st' }],
        },
      ],
      automations: [
        {
          id: 'au',
          name: '완료 처리',
          trigger: { type: 'edited', prop: 'st', to: 'z' },
          actions: [
            { type: 'set', prop: 'done', value: '$today' },
            { type: 'notify', who: uA, text: '{제목} 끝' },
          ],
        },
      ],
    };
    await A('POST', 'pages', { id: 'dbase', kind: 'database', title: '작업', def });
    await Promise.all(['row1', 'row2', 'row3'].map(id => B('POST', 'pages', { id, parent: 'dbase', title: id })));
    const ids = (await A('GET', 'pages?parent=dbase')).b.map(p => p.uid).sort();
    assert.deepEqual(ids, [1, 2, 3]);
    await Promise.all([A('PATCH', 'pages/row1', { props: { st: 'a' } }), B('PATCH', 'pages/row1', { props: { who: [uA] } })]);
    let r = (await A('GET', 'pages/row1')).b;
    assert.deepEqual([r.props.st, r.props.who], ['a', [uA]]);
    assert.ok((await A('GET', 'inbox')).b.some(n => n.kind === 'assign' && n.page === 'row1'));
    await B('PATCH', 'pages/row1', { props: { st: 'z' } });
    r = (await A('GET', 'pages/row1')).b;
    assert.match(r.props.done.s, /^\d{4}-/);
    assert.ok((await A('GET', 'inbox')).b.some(n => n.body === 'row1 끝'));
    await B('POST', 'pages/row2/run', { actions: [{ type: 'set', prop: 'who', value: '$me' }] });
    assert.deepEqual((await A('GET', 'pages/row2')).b.props.who, [uB]);
    assert.equal((await fetch(base + '/f/dbase/wrong')).status, 404);
    assert.equal((await fetch(base + '/f/dbase/secret1')).status, 200);
    assert.equal((await form('/f/dbase/secret1', { st: 'a' })).status, 400);
    assert.equal((await form('/f/dbase/secret1', { title: '외부 신청', st: 'zzz', who: uA })).status, 200);
    r = (await A('GET', 'pages?parent=dbase')).b.find(p => p.title === '외부 신청');
    assert.deepEqual(r.props, {});
    const T = Date.now();
    await app.db.run('UPDATE pages SET def = ? WHERE id = ?', [
      JSON.stringify({
        ...def,
        automations: [
          {
            id: 'day',
            trigger: { type: 'schedule', every: 'day', hour: 0 },
            at: T - 3 * 864e5,
            actions: [{ type: 'add', db: 'dbase', title: '반복 {날짜}' }],
          },
        ],
      }),
      'dbase',
    ]);
    await app.tick(T);
    await app.tick(T + 1000);
    assert.equal((await A('GET', 'pages?parent=dbase')).b.filter(p => p.title.startsWith('반복')).length, 1);
  });
  await t.test('댓글, 멘션, 반응, 해결', async () => {
    const c = (await A('POST', 'pages/page1/comments', { body: '@준호 봐 주세요', mentions: [uB] })).b;
    assert.ok((await B('GET', 'inbox')).b.some(n => n.kind === 'mention'));
    await B('PATCH', 'comments/' + c.id, { react: '👍' });
    assert.equal((await B('PATCH', 'comments/' + c.id, { body: '바꾸기' })).s, 403);
    await B('PATCH', 'comments/' + c.id, { resolved: true });
    const x = (await A('GET', 'pages/page1/comments')).b[0];
    assert.deepEqual(x.reactions, { '👍': [uB] });
    assert.ok(x.resolved);
    assert.equal((await G('POST', 'pages/page1/comments', { body: 'x' })).s, 403);
  });
  await t.test('웹 게시: 게시한 것만, 로그인 없이, 안전하게', async () => {
    assert.equal((await fetch(base + '/p/hello')).status, 404);
    assert.equal((await A('POST', 'pages/page1/publish', { pub: { slug: 'Bad Slug' } })).s, 400);
    await A('POST', 'pages/page1/publish', { pub: { slug: 'hello' } });
    await A('POST', 'pages/dbase/publish', { pub: { slug: 'tasks' } });
    assert.equal((await A('POST', 'pages/dbase/publish', { pub: { slug: 'hello' } })).s, 409);
    const h = await (await fetch(base + '/p/hello')).text();
    assert.match(h, /찾을내용 &lt;b&gt;/);
    assert.equal((await fetch(base + '/p/hello/page2')).status, 200);
    assert.equal((await fetch(base + '/p/hello/priv1')).status, 404);
    assert.match(await (await fetch(base + '/p/tasks')).text(), /row1/);
    assert.match(await (await fetch(base + '/site')).text(), /\/p\/hello/);
    await A('PATCH', 'pages/page1', { trash: Date.now() });
    assert.equal((await fetch(base + '/p/hello')).status, 404);
    await A('PATCH', 'pages/page1', { trash: null });
  });
  await t.test('게시: 비공개 하위 페이지와 지운 상위 페이지는 밖에 보이지 않는다', async () => {
    await A('POST', 'pages', { id: 'pubx', title: '소개', parent: 'page1' });
    await A('POST', 'pages', { id: 'pubx-open', title: '열린 하위', parent: 'pubx' });
    await A('POST', 'pages', {
      id: 'pubx-priv',
      title: '숨긴하위',
      parent: 'pubx',
      access: { team: 'none', users: { [uA]: 'full' } },
    });
    await A('POST', 'pages/pubx/publish', { pub: { slug: 'about' } });
    const h = await (await fetch(base + '/p/about')).text();
    assert.match(h, /열린 하위/);
    assert.doesNotMatch(h, /숨긴하위/);
    assert.equal((await fetch(base + '/p/about/pubx-open')).status, 200);
    assert.equal((await fetch(base + '/p/about/pubx-priv')).status, 404);
    assert.equal((await fetch(base + '/p/about')).headers.get('x-robots-tag'), 'noindex');
    await A('PATCH', 'pages/page1', { trash: Date.now() });
    assert.equal((await fetch(base + '/p/about')).status, 404);
    await A('PATCH', 'pages/page1', { trash: null });
    const d = (await A('GET', 'pages/dbase')).b.def;
    d.views.push(
      { id: 'vb', name: '보드', type: 'board', group: 'st' },
      { id: 'vc', name: '달력', type: 'calendar', date: 'done' },
    );
    await A('PATCH', 'pages/dbase', { def: d });
    assert.match(await (await fetch(base + '/p/tasks?v=vb')).text(), /class="board"/);
    assert.match(await (await fetch(base + '/p/tasks?v=vc&m=2026-02')).text(), /2026년 2월/);
  });
  await t.test('변경 기록과 팀 소식: 볼 수 있는 것만', async () => {
    const l = (await A('GET', 'pages/row1/activity')).b;
    assert.ok(l.some(a => a.kind === 'prop' && a.prop === 'st' && a.was === 'a' && a.now === 'z' && a.by === uB));
    assert.ok(l.some(a => a.kind === 'created'));
    await B('PATCH', 'pages/row1', { title: '첫' });
    await B('PATCH', 'pages/row1', { title: '첫 일' });
    const n = (await A('GET', 'pages/row1/activity')).b.filter(a => a.kind === 'title');
    assert.deepEqual([n.length, n[0].was, n[0].now], [1, 'row1', '첫 일']);
    await A('POST', 'pages', { id: 'secretlog', title: '비밀 기록', access: { team: 'none', users: { [uA]: 'full' } } });
    assert.ok((await A('GET', 'activity')).b.some(a => a.page === 'secretlog'));
    assert.ok(!(await B('GET', 'activity')).b.some(a => a.page === 'secretlog'));
    assert.equal((await B('GET', 'pages/secretlog/activity')).s, 404);
  });
  await t.test('접근 요청: 있는지 없는지 티 내지 않고, 주인에게만 한 번 알린다', async () => {
    const x = await B('POST', 'pages/secretlog/ask', {}),
      y = await B('POST', 'pages/nosuchpage/ask', {});
    await B('POST', 'pages/secretlog/ask', {});
    assert.deepEqual(x, y);
    assert.equal((await A('GET', 'inbox')).b.filter(n => n.kind === 'access').length, 1);
  });
  await t.test('자동화는 남의 권한을 빌릴 수 없고, 조건에 맞을 때만 돈다', async () => {
    const def = (await A('GET', 'pages/dbase')).b.def;
    def.automations = [
      {
        id: 'steal',
        by: uA,
        trigger: { type: 'edited', prop: 'st' },
        when: { all: [{ p: 'who', op: 'has', v: uA }] },
        actions: [{ type: 'set', prop: 'done', value: { s: '2030-01-01' } }],
      },
    ];
    await B('PATCH', 'pages/dbase', { def });
    assert.equal((await A('GET', 'pages/dbase')).b.def.automations[0].by, uB);
    await A('PATCH', 'pages/dbase', { def: { ...def, automations: [{ ...def.automations[0], by: uA }] } });
    assert.equal((await A('GET', 'pages/dbase')).b.def.automations[0].by, uB, '내용이 같으면 주인도 그대로');
    await A('PATCH', 'pages/row2', { props: { st: 'a' } }); // 담당: 준호
    await A('PATCH', 'pages/row3', { props: { who: [uA] } });
    await A('PATCH', 'pages/row3', { props: { st: 'a' } });
    assert.equal((await A('GET', 'pages/row2')).b.props.done, undefined);
    assert.equal((await A('GET', 'pages/row3')).b.props.done.s, '2030-01-01');
  });
  await t.test('소식 받기: 켠 사람에게만, 읽기 전에는 한 줄로', async () => {
    await A('POST', 'pages/dbase/watch', { on: true });
    assert.deepEqual((await A('GET', 'boot')).b.watch, ['dbase']);
    assert.equal((await G('POST', 'pages/secretlog/watch', { on: true })).s, 404);
    await B('POST', 'pages', { id: 'neww', parent: 'dbase', title: '새 일감' });
    await B('PATCH', 'pages/neww', { props: { st: 'a' } });
    await B('PATCH', 'pages/neww', { props: { st: 'z' } });
    await B('PATCH', 'pages/neww', { props: { done: { s: '2026-01-05' } } });
    let l = (await A('GET', 'inbox')).b.filter(n => n.kind === 'update');
    assert.equal(l.length, 1);
    assert.match(l[0].body, /새로 만듦, 상태: 완료$/);
    await A('POST', 'pages/dbase/watch', { on: false });
    await A('POST', 'inbox', { all: true });
    await B('PATCH', 'pages/neww', { props: { st: 'a' } });
    l = (await A('GET', 'inbox')).b.filter(n => n.kind === 'update' && !n.read);
    assert.equal(l.length, 0);
  });
  await t.test('API로 본문 쓰기: 편집 중인 문서에 합쳐지고 검색된다', async () => {
    const p = (await A('POST', 'pages', { title: '배포 기록', markdown: '# 1월 배포\n\n- [x] 결제 **수정**\n- [ ] 공지' })).b;
    let r = (await A('GET', `pages/${p.id}?format=md`)).b.markdown;
    assert.match(r, /## 1월 배포/);
    assert.match(r, /- \[x\] 결제 \*\*수정\*\*/);
    await A('POST', `pages/${p.id}/body`, { markdown: '덧붙인문장' });
    const d = new Y.Doc();
    Y.applyUpdate(d, un((await B('POST', `doc/${p.id}/sync`, {})).b.u));
    assert.match(d.getXmlFragment('main').toString(), /1월 배포.*공지.*덧붙인문장/s);
    assert.equal((await B('GET', 'search?q=' + encodeURIComponent('덧붙인문장'))).b[0].id, p.id);
    await A('POST', `pages/${p.id}/body`, { markdown: '새로 씀', mode: 'replace' });
    r = (await A('GET', `pages/${p.id}?format=md`)).b.markdown;
    assert.equal(r.trim(), '새로 씀');
    assert.equal((await G('POST', `pages/${p.id}/body`, { markdown: 'x' })).s, 404);
  });
  await t.test('예약된 주간 보고: 한 번만, 만든 사람이 볼 수 있는 것만 모은다', async () => {
    const def = (await A('GET', 'pages/dbase')).b.def,
      T = Date.now();
    await A('POST', 'pages', {
      id: 'dbhid',
      kind: 'database',
      title: '숨긴 표',
      access: { team: 'none', users: { [uA]: 'full' } },
      def: { ...def, automations: [] },
    });
    await A('POST', 'pages', { id: 'hidrow', parent: 'dbhid', title: '숨긴일감', props: { st: 'a' } });
    await B('PATCH', 'pages/row2', { props: { st: 'z' } });
    await B('POST', 'pages', {
      id: 'myown',
      parent: 'dbase',
      title: '나만의일감',
      props: { st: 'a' },
      access: { team: 'none', users: { [uB]: 'full' } },
    });
    def.automations = [
      {
        id: 'rep',
        at: T - 8 * 864e5,
        trigger: { type: 'schedule', every: 'week', dow: new SeoulDate(T).getDay(), hour: 0 },
        actions: [{ type: 'report', dbs: ['dbase', 'dbhid'], who: '$all' }],
      },
    ];
    await B('PATCH', 'pages/dbase', { def });
    await app.tick(T);
    await A('PATCH', 'pages/dbase', { settings: { locked: false } }); // 설정을 바꿔도 마지막으로 돌린 때는 남는다
    await app.tick(T + 1000);
    const l = (await A('GET', 'pages')).b.filter(p => p.title.startsWith('주간 보고'));
    assert.equal(l.length, 1);
    const md = (await A('GET', `pages/${l[0].id}?format=md`)).b.markdown;
    assert.match(md, /끝낸 일[\s\S]*\[\[row2\]\] @준호/);
    assert.doesNotMatch(md, /숨긴일감|나만의일감/);
    assert.ok((await A('GET', 'inbox')).b.some(n => n.page === l[0].id && /주간 보고가 나왔어요/.test(n.body)));
    assert.ok(!(await G('GET', 'inbox')).b.some(n => n.page === l[0].id));
  });
  await t.test('푸시와 미리보기: 잘못된 주소와 안쪽 주소를 막는다', async () => {
    const key = (await A('GET', 'push')).b.key;
    assert.equal(Buffer.from(key, 'base64url').length, 65);
    assert.ok(!JSON.stringify((await A('GET', 'boot')).b).includes('vapid'));
    assert.equal((await A('POST', 'push', { endpoint: 'http://127.0.0.1/x', keys: {} })).s, 400);
    const ok = { endpoint: 'https://push.example/abc', keys: { p256dh: key, auth: Buffer.alloc(16).toString('base64url') } };
    assert.equal((await A('POST', 'push', ok)).s, 200);
    assert.equal((await A('POST', 'push', ok)).s, 200);
    assert.equal((await A('DELETE', 'push', { endpoint: ok.endpoint })).s, 200);
    for (const u of [
      'http://127.0.0.1:1/',
      'http://localhost/',
      'http://[::1]/',
      'file:///etc/passwd',
      'http://169.254.169.254/latest',
    ])
      assert.deepEqual((await A('GET', 'preview?url=' + encodeURIComponent(u))).b, { title: '', desc: '', image: '' }, u);
  });
  await t.test('화면: 로그인해야 열리고, 메인 색을 입혀 보낸다', async () => {
    const r = await fetch(base + '/', { redirect: 'manual' });
    assert.equal(r.headers.get('location'), '/login');
    const h = await fetch(base + '/', { headers: { cookie: cA } }),
      csp = h.headers.get('content-security-policy');
    assert.match(await h.text(), /<div id="app">/);
    assert.ok(fs.readFileSync(path.join(__dirname, '../public/_headers'), 'utf8').includes(csp), '_headers의 CSP가 서버와 같다');
    assert.match(await (await fetch(base + '/theme.css')).text(), /--main:/);
    assert.equal((await fetch(base + '/app.webmanifest')).headers.get('content-type'), 'application/manifest+json');
    const png = Buffer.from(await (await fetch(base + '/icon-192.png')).arrayBuffer());
    assert.equal(png.toString('latin1', 1, 4), 'PNG');
    assert.equal((await fetch(base + '/server.js')).status, 404);
  });
  await t.test('D1 한도: 2MB가 넘는 본문, 긴 한글 검색, 긴 제목의 연결', async () => {
    const long = '아주 긴 문장도 한글 열여섯 자를 넘겨서 찾을 수 있어야 한다',
      d = new Y.Doc(),
      big = '가나다라마바사아자차😀'.repeat(200_000);
    d.getText('t').insert(0, big);
    await A('POST', 'pages', { id: 'bigdoc', title: long });
    assert.equal((await A('POST', 'doc/bigdoc', { u: b64(Y.encodeStateAsUpdate(d)) })).s, 200);
    const blocks = {
      main: [{ id: 'b', type: 'paragraph', props: {}, content: [{ type: 'text', text: 'x' + big, styles: {} }] }],
    };
    assert.equal(
      (await A('POST', 'doc/bigdoc/blocks', { blocks, body: long + big.slice(0, 1_900_000), links: [], snippet: '' })).s,
      200,
    );
    await app.close();
    app = await start(dir);
    base = app.base;
    const c = new Y.Doc();
    Y.applyUpdate(c, un((await A('POST', 'doc/bigdoc/sync', {})).b.u));
    assert.ok(c.getText('t').toString() === big);
    assert.deepEqual((await A('GET', 'pages/bigdoc')).b.blocks, blocks);
    assert.equal((await A('GET', 'search?q=' + encodeURIComponent(long))).b[0].id, 'bigdoc');
    assert.equal((await A('GET', 'pages/bigdoc/links')).s, 200);
    // 줄어들면 남은 조각도 지운다
    await A('POST', 'doc/bigdoc/blocks', { blocks: { main: [] }, body: '', links: [], snippet: '' });
    assert.deepEqual((await A('GET', 'pages/bigdoc')).b.blocks, { main: [] });
  });
  await t.test('저장했다고 답하면 D1에 있다. 지난 버전은 R2에 두고 함께 지운다', async () => {
    await A('POST', 'pages', { id: 'verdoc', title: '버전' });
    const put = async s => {
      const d = new Y.Doc();
      d.getText('t').insert(0, s);
      assert.equal((await A('POST', 'doc/verdoc', { u: b64(Y.encodeStateAsUpdate(d)) })).s, 200);
    };
    await put('처음');
    const saved = await app.db.get("SELECT data FROM doc_parts WHERE page_id = 'verdoc' AND kind = 'state'"),
      c = new Y.Doc();
    Y.applyUpdate(c, un(saved.data));
    assert.equal(c.getText('t').toString(), '처음');
    await put('다음');
    const [v] = (await A('GET', 'pages/verdoc/versions')).b,
      o = new Y.Doc();
    Y.applyUpdate(o, un((await A('GET', 'versions/' + v.id)).b.state));
    assert.equal(o.getText('t').toString(), '처음');
    assert.ok(await app.files.head('versions/' + v.id));
    assert.equal((await A('DELETE', 'pages/verdoc')).s, 200);
    assert.equal(await app.files.head('versions/' + v.id), null);
  });
  await t.test('초대 링크: 가입에 실패하면 남고, 동시에 눌러도 한 번만 쓰인다', async () => {
    const inv = (await A('POST', 'invites', {})).b.url.replace(/^https?:\/\/[^/]+/, ''),
      join = (email, password) => form(inv, { name: '동시', email, password });
    assert.equal((await join('d1@x.co', '짧다')).status, 400);
    assert.equal((await join('a@x.co', 'password-1234')).status, 400);
    const l = await Promise.all([join('d1@x.co', 'password-1234'), join('d2@x.co', 'password-1234')]);
    assert.equal(l.filter(r => r.status === 303).length, 1);
  });
  await t.test('파일: 권한과 형식', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000', 'hex'),
      f = (await A('POST', 'files?name=' + encodeURIComponent('가.png') + '&page=priv1', png, true)).b;
    assert.equal(f.mime, 'image/png');
    assert.equal((await fetch(base + f.url)).status, 404);
    assert.equal((await fetch(base + f.url, { headers: { cookie: cA } })).status, 200);
    const h = (await A('POST', 'files?name=x.html', Buffer.from('<script>1</script>'), true)).b,
      r = await fetch(base + h.url, { headers: { cookie: cA } });
    assert.match(r.headers.get('content-disposition'), /^attachment/);
    const p = (await A('POST', 'files?name=p.png&page=page1', png, true)).b;
    const part = await fetch(base + p.url, { headers: { range: 'bytes=1-3' } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-range'), 'bytes 1-3/10');
    assert.equal(await part.text(), 'PNG');
  });
  await t.test('2단계 인증과 비밀번호 바꾸기', async () => {
    const auth = require('../auth'),
      code = (s, k = 0) => auth.hotp(s, Math.floor(Date.now() / 30000) + k),
      step1 = async pw => (await form('/login', { email: 'b@x.co', password: pw })).text(),
      ticket = h => /name="ticket" value="([^"]+)"/.exec(h)?.[1];
    assert.equal((await B('POST', 'password', { current: '틀림', password: 'new-password-1' })).s, 400);
    assert.equal((await B('POST', 'password', { current: 'password-1234', password: 'new-password-1' })).s, 200);
    assert.equal((await B('POST', 'totp', { step: 'start', password: '틀림' })).s, 400);
    const { secret } = (await B('POST', 'totp', { step: 'start', password: 'new-password-1' })).b;
    assert.equal((await B('POST', 'totp', { step: 'on', code: '000000' })).s, 400);
    const used = code(secret),
      { codes } = (await B('POST', 'totp', { step: 'on', code: used })).b;
    assert.equal(codes.length, 8);
    const boot = (await A('GET', 'boot')).b;
    assert.equal(boot.members.find(m => m.id === uB).tf, true);
    assert.ok(!JSON.stringify(boot).includes(secret));
    const h = await step1('new-password-1'),
      k = ticket(h);
    assert.ok(k && !ck({ headers: new Headers() }));
    assert.equal((await form('/login/code', { ticket: k, code: used })).status, 401, '이미 쓴 숫자는 다시 못 쓴다');
    const ok = await form('/login/code', { ticket: k, code: codes[0] });
    assert.equal(ok.status, 303);
    B = api(ck(ok));
    assert.equal((await B('GET', 'boot')).s, 200);
    const k2 = ticket(await step1('new-password-1'));
    assert.equal((await form('/login/code', { ticket: k2, code: codes[0] })).status, 401, '예비 코드도 한 번만');
    for (let i = 0; i < 4; i++) await form('/login/code', { ticket: k2, code: '123456' });
    assert.equal((await form('/login/code', { ticket: k2, code: codes[1] })).status, 429);
    assert.equal((await form('/login/code', { ticket: 'x', code: codes[1] })).status, 401);
    assert.equal((await B('PATCH', 'members/' + uA, { totp: false })).s, 403);
    assert.equal((await A('PATCH', 'members/' + uB, { totp: false })).s, 200);
    B = api(ck(await form('/login', { email: 'b@x.co', password: 'new-password-1' })));
    assert.equal((await B('GET', 'boot')).s, 200);
  });
  await t.test('연결한 글과 이름만 나온 글', async () => {
    const T = (text, x) => ({ type: 'text', text, styles: {}, ...x }),
      body = (id, content, links = []) =>
        A('POST', `doc/${id}/blocks`, {
          blocks: { main: [{ id: 'b1', type: 'paragraph', props: {}, content, children: [] }] },
          body: content.map(c => c.text || '').join(''),
          links,
          snippet: '',
        });
    await A('POST', 'pages', { id: 'lk_target', title: '출시 계획' });
    for (const id of ['lk_ref', 'lk_name', 'lk_code']) await A('POST', 'pages', { id, title: id });
    await A('POST', 'pages', { id: 'lk_mine', title: '비밀', access: { team: 'none', users: {} } });
    await body('lk_ref', [T('자세한 건 '), { type: 'pageref', props: { page: 'lk_target', label: '옛 이름' } }], ['lk_target']);
    await body('lk_name', [T('출시 계획을 보세요')]);
    await body('lk_code', [T('출시 계획', { styles: { code: true } })]);
    await body('lk_mine', [T('출시 계획은 비밀')]);
    const a = (await A('GET', 'pages/lk_target/links')).b,
      b = (await B('GET', 'pages/lk_target/links')).b;
    assert.deepEqual(a.linked, [{ id: 'lk_ref', lines: [{ block: 'b1', text: '자세한 건 출시 계획' }] }]);
    assert.deepEqual(a.loose.map(x => x.id).sort(), ['lk_mine', 'lk_name']);
    assert.deepEqual(b.loose, [{ id: 'lk_name', lines: [{ block: 'b1', text: '출시 계획을 보세요' }] }]);
    assert.equal((await B('GET', 'pages/lk_mine/links')).s, 404);
  });
  await t.test('API 토큰, 실시간, 휴지통 비우기', async () => {
    const tok = (await A('POST', 'tokens', { name: 't' })).b.token,
      P = api(null, tok);
    assert.equal((await P('GET', 'pages/page2')).s, 200);
    assert.equal((await api(null, 'tn_wrong')('GET', 'pages')).s, 401);
    const ev = await fetch(base + '/api/events?cid=abcdefgh1234', { headers: { cookie: cA } }),
      rd = ev.body.getReader();
    let buf = '';
    const wait = async s => {
      const end = Date.now() + 4000;
      while (!buf.includes(s) && Date.now() < end) buf += Buffer.from((await rd.read()).value || []).toString();
      assert.ok(buf.includes(s), '실시간 알림 없음: ' + s);
    };
    await wait('event: hello');
    await B('PATCH', 'pages/page2', { title: '실시간!' });
    await wait('실시간!');
    await rd.cancel();
    assert.equal((await B('GET', 'audit')).s, 403);
    assert.equal((await A('DELETE', 'pages/page1')).s, 200);
    assert.equal((await A('GET', 'pages/page2')).s, 404);
    assert.equal(Number((await app.db.get("SELECT COUNT(*) AS n FROM comments WHERE page_id = 'page1'")).n), 0);
  });
});
