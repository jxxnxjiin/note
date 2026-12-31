/* 처음 온 팀이 둘러볼 예시. 한 페이지 아래에 모두 들어 있어서 그 페이지만 지우면 깨끗해진다. */
const day = n => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return V.ymd(d);
};
const H = (t, level = 2) => ({ type: 'heading', props: { level }, content: t }),
  T = (...c) => ({ type: 'paragraph', content: c.length === 1 && typeof c[0] === 'string' ? c[0] : c }),
  B = t => ({ type: 'bulletListItem', content: t }),
  C = (t, checked = false) => ({ type: 'checkListItem', props: { checked }, content: t }),
  bold = text => ({ type: 'text', text, styles: { bold: true } }),
  text = t => ({ type: 'text', text: t, styles: {} }),
  O = (name, color, group) => ({ id: DB.uid(), name, color, ...(group ? { group } : {}) });

export async function fill() {
  const team = TN.members.filter(m => m.active && m.role !== 'guest').map(m => m.id),
    who = i => team[i % team.length],
    id = () => 'p_' + TN.rid(14),
    root = id(),
    pj = id(),
    tk = id(),
    mt = id(),
    view = (type, name, def, x = {}) => ({ ...DB.newView(type, def), name, ...x });
  const step = [
      O('시작 전', 'gray', 'todo'),
      O('진행 중', 'blue', 'doing'),
      O('막힘', 'red', 'doing'),
      O('완료', 'green', 'done'),
    ],
    plan = [O('계획', 'gray', 'todo'), O('진행 중', 'blue', 'doing'), O('막힘', 'red', 'doing'), O('완료', 'green', 'done')],
    pri = [O('높음', 'red'), O('보통', 'yellow'), O('낮음', 'gray')],
    kind = [O('정기', 'blue'), O('기획', 'purple'), O('외부', 'orange')];
  await TN.create({ id: root, title: '예시: 앱 새 단장', icon: '🧭' });

  const tdef = {
    props: [
      { id: 'title', name: '이름', type: 'title' },
      { id: 'st', name: '상태', type: 'status', options: step },
      { id: 'who', name: '담당', type: 'person' },
      { id: 'due', name: '마감', type: 'date', fmt: 'rel' },
      { id: 'pri', name: '우선순위', type: 'select', options: pri },
      { id: 'pj', name: '프로젝트', type: 'relation', db: pj, pair: 'tk' },
    ],
    automations: [],
  };
  tdef.views = [
    view('board', '상태별', tdef, { group: 'st', show: ['who', 'due', 'pri'] }),
    view('table', '전체', tdef),
    view('calendar', '캘린더', tdef, { date: 'due' }),
    view('chart', '담당별 현황', tdef, { chart: { kind: 'bar', x: 'who', s: 'st', fn: 'count' } }),
  ];
  const pdef = {
    props: [
      { id: 'title', name: '이름', type: 'title' },
      { id: 'st', name: '상태', type: 'status', options: plan },
      { id: 'who', name: '책임자', type: 'person' },
      { id: 'due', name: '기간', type: 'date' },
      { id: 'say', name: '한 줄 상황', type: 'text' },
      { id: 'tk', name: '할 일', type: 'relation', db: tk, pair: 'pj' },
      { id: 'done', name: '끝낸 비율', type: 'rollup', rel: 'tk', target: 'st', fn: 'pchecked' },
    ],
    automations: [],
  };
  pdef.views = [
    view('board', '진행상황', pdef, { group: 'st', show: ['who', 'due', 'say', 'done'] }),
    view('timeline', '일정', pdef, { date: 'due' }),
    view('table', '표', pdef),
  ];
  await TN.create({ id: pj, parent: root, kind: 'database', title: '프로젝트', icon: '🚀', def: pdef });
  await TN.create({ id: tk, parent: root, kind: 'database', title: '할 일', icon: '✅', def: tdef });

  const P = [
    ['첫 화면 새 단장', 1, 0, -9, 9, '시안 확정, 개발 절반쯤 왔어요'],
    ['결제 다시 만들기', 2, 1, -4, 16, '카드사 심사 답을 기다리는 중'],
    ['알림 정리', 0, 2, 7, 21, '요구사항을 모으고 있어요'],
    ['로그인 간소화', 3, 0, -24, -5, '지난주에 배포했어요'],
  ].map(([title, s, w, a, b, say], ord) => ({
    id: id(),
    parent: pj,
    title,
    ord,
    props: { st: plan[s].id, who: [who(w)], due: { s: day(a), e: day(b) }, say },
  }));
  const K = [
    ['홈 배너 시안 확정', 3, 0, -3, 0, 0],
    ['첫 화면 마크업', 1, 0, 1, 0, 0],
    ['추천 목록 API 연결', 1, 1, 3, 1, 0],
    ['빈 화면 문구 다듬기', 0, 2, 5, 2, 0],
    ['카드사 심사 서류 보완', 2, 1, -1, 0, 1],
    ['환불 흐름 정리', 1, 2, 4, 1, 1],
    ['결제 실패 안내 문구', 0, 0, 8, 1, 1],
    ['알림 종류 조사', 0, 2, 10, 2, 2],
    ['소셜 로그인 점검', 3, 1, -6, 1, 3],
    ['비밀번호 찾기 개선', 3, 0, -5, 1, 3],
  ].map(([title, s, w, d, r, p], ord) => ({
    id: id(),
    parent: tk,
    title,
    ord,
    props: { st: step[s].id, who: [who(w)], due: { s: day(d) }, pri: pri[r].id, pj: [P[p].id] },
  }));
  P.forEach((p, i) => (p.props.tk = K.filter(k => k.props.pj[0] === P[i].id).map(k => k.id)));
  P[0].icon = '🏠';
  P[0].blocks = [
    { type: 'callout', props: { icon: '🎯' }, content: '처음 온 사람이 30초 안에 원하는 것을 찾게 한다.' },
    H('지금 상황'),
    B('시안은 확정했고 마크업을 하고 있어요.'),
    B('추천 목록 API가 붙으면 바로 테스트할 수 있어요.'),
    H('다음에 할 일'),
    C('배너 문구 최종 확인', true),
    C('추천 목록 자리 채우기'),
    C('느린 네트워크에서 확인'),
    H('일정'),
    {
      type: 'table',
      content: {
        type: 'tableContent',
        headerRows: 1,
        rows: [
          ['단계', '마감'],
          ['시안', '끝남'],
          ['개발', V.fday(day(5))],
          ['배포', V.fday(day(9))],
        ].map(cells => ({ cells })),
      },
    },
  ];
  for (const x of [...P, ...K]) await TN.create(x);

  const mdef = {
    props: [
      { id: 'title', name: '이름', type: 'title' },
      { id: 'at', name: '일시', type: 'date' },
      { id: 'who', name: '참석자', type: 'person' },
      { id: 'kind', name: '종류', type: 'select', options: kind },
    ],
    automations: [],
  };
  mdef.views = [
    view('list', '목록', mdef, { sorts: [{ p: 'at', desc: true }], show: ['at', 'kind'] }),
    view('calendar', '캘린더', mdef, { date: 'at' }),
  ];
  await TN.create({ id: mt, parent: root, kind: 'database', title: '회의록', icon: '🗒', def: mdef });
  await TN.create({
    parent: mt,
    title: '주간 회의',
    props: { at: { s: day(-2) }, who: team.slice(0, 6), kind: kind[0].id },
    blocks: [
      H('안건'),
      { type: 'numberedListItem', content: '첫 화면 진행상황' },
      { type: 'numberedListItem', content: '카드사 심사가 늦어지는 문제' },
      H('결정한 것'),
      { type: 'callout', props: { icon: '✅', backgroundColor: 'green' }, content: '심사가 길어지면 결제만 따로 배포한다.' },
      H('할 일'),
      C('심사 서류 보완해서 다시 보내기'),
      C('결제 분리 배포 방법 정리'),
    ],
  });
  await TN.create({ parent: mt, title: '알림 기획 회의', props: { at: { s: day(1) }, who: team.slice(0, 3), kind: kind[1].id } });
  const wiki = await TN.create({
    parent: root,
    title: '일하는 방식',
    icon: '📚',
    blocks: [
      H('진행상황은 이렇게 나눠요'),
      B('일을 시작하면 할 일의 상태를 바꿔요. 팀 화면에 바로 보여요.'),
      B('막히면 상태를 ‘막힘’으로 바꾸고 댓글에 이유를 적어요.'),
      B('금요일에는 홈의 ‘주간 보고 만들기’로 한 주를 정리해요.'),
      H('자주 묻는 질문'),
      {
        type: 'toggleListItem',
        content: '회의록은 어디에 쓰나요',
        children: [T('회의록 데이터베이스에서 새로 만들기를 누르세요.')],
      },
      {
        type: 'toggleListItem',
        content: '외부에 보여 줄 문서는요',
        children: [T('공유 → 웹에 게시를 켜면 로그인 없이 볼 수 있어요.')],
      },
    ],
  });
  const x = await TN.openDoc(root);
  (await TN.Ed()).append(x.doc, [
    {
      type: 'callout',
      props: { icon: '👋' },
      content: '둘러보라고 넣어 둔 예시예요. 마음껏 고쳐 보고, 다 봤으면 이 페이지를 휴지통으로 보내세요.',
    },
    H('지금 하는 일'),
    { type: 'database', props: { db: pj } },
    H('문서'),
    ...[wiki, mt, tk].map(page => ({ type: 'subpage', props: { page } })),
    T(bold('써 보세요: '), text('빈 줄에서 / 를 누르면 블록 목록이 나오고, @ 를 누르면 팀원을 부를 수 있어요.')),
  ]);
  await x.flush();
  x.close();
  return root;
}
