/* 진행상황 모으기. 홈의 진행 막대와 주간 보고가 쓰고, 예약된 주간 보고 때문에 서버도 함께 쓴다. */
(function (root) {
  const V = typeof module !== 'undefined' ? require('./values.js') : root.V;
  // 상태 속성이 있는 데이터베이스에서 상태, 담당, 날짜 속성을 찾는다
  function parts(d) {
    const ps = d.def?.props || [],
      s = ps.find(p => p.type === 'status');
    return s && { d, s, w: ps.filter(p => p.type === 'person'), t: ps.find(p => p.type === 'date') };
  }
  const due = (r, t) => (t && (r.props[t.id]?.e || r.props[t.id]?.s)?.slice(0, 10)) || '',
    group = (r, s) => s.options.find(o => o.id === r.props[s.id])?.group || 'todo',
    stuck = (r, s) => {
      const o = s.options.find(x => x.id === r.props[s.id]);
      return !!o && o.group !== 'done' && (/막|보류|중단|대기|block|hold/i.test(o.name) || o.color === 'red');
    };
  /* o: { list: [{ d, rows }], acts: 변경 기록, from, to: 'YYYY-MM-DD', by: 'kind' | 'who', name(id), today } -> { title, blocks, sum } */
  function build(o) {
    const { from, to } = o,
      now = o.today || V.ymd(new Date()),
      t0 = +V.toDate(from),
      t1 = +V.add(V.toDate(to), 1, 'd'),
      nxt = V.ymd(V.add(V.toDate(to), 7, 'd')),
      acts = o.acts.filter(x => x.kind === 'prop' && x.at >= t0 && x.at < t1),
      name = r => r.title?.trim() || '제목 없음',
      out = { done: [], doing: [], stuck: [], late: [], next: [] };
    for (const { d, rows } of o.list) {
      const x = parts(d);
      if (!x) continue;
      for (const r of rows) {
        const g = group(r, x.s),
          // 기간 안에 완료로 바뀐 기록이 있거나, 기록이 없으면(가져온 자료) 마감이 기간 안인 것
          log = acts.find(q => q.page === r.id && q.prop === x.s.id && x.s.options.find(p => p.id === q.now)?.group === 'done'),
          k = due(r, x.t),
          it = { ...x, r, k };
        if (g === 'done') {
          if (log || (k >= from && k <= to && r.at < t1 && r.uat >= t0)) out.done.push(it);
        } else if (stuck(r, x.s)) out.stuck.push(it);
        else if (k && k < now) out.late.push(it);
        else if (g === 'doing') out.doing.push(it);
        else if (k > to && k <= nxt) out.next.push(it);
      }
    }
    const H = (t, level = 2) => ({ type: 'heading', props: { level }, content: t }),
      T = (t, styles = {}) => ({ type: 'text', text: t, styles }),
      line = ({ r, w, d, k, s }, who = true) => {
        const ps = who ? [...new Set(w.flatMap(p => r.props[p.id] || []))] : [],
          say = d.def.props.find(p => p.type === 'text' && /상황|메모|비고|요약|note/i.test(p.name)),
          memo = say && r.props[say.id];
        return {
          type: 'bulletListItem',
          content: [
            { type: 'pageref', props: { page: r.id, label: name(r) } },
            ...ps.flatMap(i => [T(' '), { type: 'mention', props: { user: i, label: o.name(i) } }]),
            ...(k && group(r, s) !== 'done' ? [T(` (${V.fday(k)}까지)`)] : []),
            ...(memo ? [T(': ' + memo)] : []),
          ],
        };
      },
      S = [
        ['끝낸 일', out.done],
        ['진행 중', out.doing],
        ['막힌 일', out.stuck],
        ['기한이 지난 일', out.late],
        ['다음 주에 끝낼 일', out.next],
      ],
      sum = `끝낸 일 ${out.done.length}개, 진행 중 ${out.doing.length}개, 막힌 일 ${out.stuck.length}개${out.late.length ? `, 기한이 지난 일 ${out.late.length}개` : ''}`,
      blocks = [{ type: 'callout', props: { icon: '📈' }, content: sum }];
    if (o.by === 'who') {
      const all = S.flatMap(([, x]) => x),
        of = x => x.w.flatMap(p => x.r.props[p.id] || []),
        has = (x, i) => (i ? of(x).includes(i) : !of(x).length);
      for (const i of [...new Set(all.flatMap(of)), null]) {
        if (!all.some(x => has(x, i))) continue;
        blocks.push(H(i ? o.name(i) : '담당 없음'));
        for (const [n, x] of S) {
          const y = x.filter(q => has(q, i));
          if (y.length) blocks.push({ type: 'paragraph', content: [T(n, { bold: true })] }, ...y.map(q => line(q, false)));
        }
      }
    } else for (const [n, x] of S) if (x.length) blocks.push(H(n), ...x.map(q => line(q)));
    if (blocks.length === 1) blocks.push({ type: 'paragraph', content: '이 기간에 모을 일이 없었어요.' });
    blocks.push(H('덧붙일 말'), { type: 'paragraph', content: '' });
    return { title: `주간 보고 ${V.fday(from)} ~ ${V.fday(to)}`, blocks, sum };
  }
  // 팀 전체에 열려 있지 않은 행. 보고는 팀이 함께 보는 페이지라서 넣지 않는다
  const shut = p => !!p.access && (p.access.team || 'none') === 'none';
  const R = { shut, parts, due, group, stuck, build, FOLDER: '주간 보고 모음' };
  if (typeof module !== 'undefined') module.exports = R;
  else root.Report = R;
})(typeof self !== 'undefined' ? self : this);
