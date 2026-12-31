/* 데이터베이스 값: 수식, 롤업, 표시, 필터, 정렬, 계산. 서버와 화면이 함께 쓴다.
   ctx = { page(id), rows(dbId), person(id) } */
(function (root) {
  const two = n => String(n).padStart(2, '0'),
    ymd = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const toDate = s => {
    if (s instanceof Date) return s;
    if (typeof s === 'number') return new Date(s);
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(s || '');
    return m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
  };
  const TYPES = {
    title: '이름',
    text: '텍스트',
    number: '숫자',
    select: '선택',
    multi: '다중 선택',
    status: '상태',
    date: '날짜',
    person: '사람',
    files: '파일과 미디어',
    checkbox: '체크박스',
    url: 'URL',
    email: '이메일',
    phone: '전화번호',
    place: '장소',
    formula: '수식',
    relation: '관계형',
    rollup: '롤업',
    button: '버튼',
    uid: '고유 ID',
    ctime: '생성 일시',
    cby: '생성자',
    etime: '최종 편집 일시',
    eby: '최종 편집자',
  };
  const FNS = {
    show: '원본 표시',
    count: '모두 세기',
    values: '값 개수',
    unique: '고유 값 개수',
    empty: '빈 값 개수',
    filled: '채워진 개수',
    pfilled: '채워진 비율',
    checked: '완료 개수',
    pchecked: '완료 비율',
    sum: '합계',
    avg: '평균',
    median: '중앙값',
    min: '최소',
    max: '최대',
    range: '범위',
    earliest: '가장 이른 날짜',
    latest: '가장 늦은 날짜',
  };

  /* ---------- 수식 ---------- */
  function lex(s) {
    const re =
        /\s*(?:(\d+(?:\.\d+)?)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([A-Za-z_가-힣][\w가-힣]*)|(==|!=|>=|<=|&&|\|\||[-+*\/%^()<>,.?:!\[\]]))/y,
      out = [];
    let i = 0;
    while (i < s.length) {
      if (/^\s*$/.test(s.slice(i))) break;
      re.lastIndex = i;
      const m = re.exec(s);
      if (!m) throw new Error(`${i + 1}번째 글자를 읽을 수 없어요`);
      i = re.lastIndex;
      const un = x => x.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
      out.push(
        m[1] !== undefined
          ? { n: +m[1] }
          : m[2] !== undefined
            ? { s: un(m[2]) }
            : m[3] !== undefined
              ? { s: un(m[3]) }
              : m[4]
                ? { id: m[4] }
                : { op: m[5] },
      );
    }
    return out;
  }
  const BP = {
    '?': 1,
    or: 2,
    '||': 2,
    and: 3,
    '&&': 3,
    '==': 4,
    '!=': 4,
    '>': 5,
    '<': 5,
    '>=': 5,
    '<=': 5,
    '+': 6,
    '-': 6,
    '*': 7,
    '/': 7,
    '%': 7,
    '^': 9,
  };
  function compile(src) {
    const t = lex(src);
    let i = 0;
    const pk = () => t[i],
      op = () => t[i]?.op ?? (['and', 'or'].includes(t[i]?.id) ? t[i].id : undefined),
      eat = o => {
        if (t[i]?.op !== o) throw new Error(`'${o}' 가 필요해요`);
        i++;
      };
    const args = end => {
      const a = [];
      if (t[i]?.op === end) {
        i++;
        return a;
      }
      for (;;) {
        a.push(ex(0));
        if (t[i]?.op === ',') {
          i++;
          continue;
        }
        eat(end);
        return a;
      }
    };
    function atom() {
      const x = t[i++];
      if (!x) throw new Error('수식이 끝나지 않았어요');
      if ('n' in x) return () => x.n;
      if ('s' in x) return () => x.s;
      if (x.op === '(') {
        const e = ex(0);
        eat(')');
        return e;
      }
      if (x.op === '[') {
        const a = args(']');
        return c => a.map(f => f(c));
      }
      if (x.op === '-') {
        const e = ex(8);
        return c => -num(e(c));
      }
      if (x.op === '!' || x.id === 'not') {
        const e = ex(8);
        return c => !truth(e(c));
      }
      if (x.id === 'true') return () => true;
      if (x.id === 'false') return () => false;
      if (x.id === 'current') return c => c.cur;
      if (x.id === 'index') return c => c.idx;
      if (x.id) {
        eat('(');
        return call(x.id, args(')'));
      }
      throw new Error(`'${x.op}' 자리가 맞지 않아요`);
    }
    function ex(bp) {
      let l = atom();
      for (;;) {
        if (t[i]?.op === '.') {
          i++;
          const n = t[i++]?.id;
          eat('(');
          l = call(n, [l, ...args(')')]);
          continue;
        }
        const o = op(),
          b = BP[o];
        if (!b || b <= bp) return l;
        i++;
        if (o === '?') {
          const a = ex(0);
          eat(':');
          const c = ex(0),
            q = l;
          l = x => (truth(q(x)) ? a(x) : c(x));
          continue;
        }
        const a = l,
          r = ex(o === '^' ? b - 1 : b);
        l =
          o === 'and' || o === '&&'
            ? x => truth(a(x)) && truth(r(x))
            : o === 'or' || o === '||'
              ? x => truth(a(x)) || truth(r(x))
              : x => {
                  const p = a(x),
                    q = r(x);
                  switch (o) {
                    case '+':
                      return typeof p === 'string' || typeof q === 'string' ? show(p) + show(q) : num(p) + num(q);
                    case '-':
                      return num(p) - num(q);
                    case '*':
                      return num(p) * num(q);
                    case '/':
                      return num(p) / num(q);
                    case '%':
                      return num(p) % num(q);
                    case '^':
                      return num(p) ** num(q);
                    case '==':
                      return eq(p, q);
                    case '!=':
                      return !eq(p, q);
                    case '>':
                      return cmp(p, q) > 0;
                    case '<':
                      return cmp(p, q) < 0;
                    case '>=':
                      return cmp(p, q) >= 0;
                    case '<=':
                      return cmp(p, q) <= 0;
                  }
                };
      }
    }
    const e = ex(0);
    if (i < t.length) throw new Error('수식 뒤에 남은 글자가 있어요');
    return e;
  }
  const truth = v => (Array.isArray(v) ? v.length > 0 : !!v),
    num = v => (v instanceof Date ? +v : typeof v === 'boolean' ? +v : v == null || v === '' ? 0 : Number(v)),
    show = v =>
      v == null
        ? ''
        : v instanceof Date
          ? ymd(v)
          : Array.isArray(v)
            ? v.map(show).join(', ')
            : typeof v === 'number'
              ? String(Math.round(v * 1e10) / 1e10)
              : typeof v === 'boolean'
                ? v
                  ? '✓'
                  : ''
                : String(v);
  const cmp = (a, b) => {
      if (a == null || a === '') return b == null || b === '' ? 0 : -1;
      if (b == null || b === '') return 1;
      if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, 'ko', { numeric: true });
      const x = num(a),
        y = num(b);
      return x < y ? -1 : x > y ? 1 : 0;
    },
    eq = (a, b) =>
      a instanceof Date || b instanceof Date
        ? cmp(a, b) === 0
        : Array.isArray(a) || Array.isArray(b)
          ? show(a) === show(b)
          : (a ?? '') === (b ?? '');
  const UNIT = { years: 'y', quarters: 'q', months: 'M', weeks: 'w', days: 'd', hours: 'h', minutes: 'm' };
  const add = (d, n, u) => {
    d = new Date(toDate(d));
    n = num(n);
    u = UNIT[u] || u;
    if (u === 'y') d.setFullYear(d.getFullYear() + n);
    else if (u === 'q') d.setMonth(d.getMonth() + 3 * n);
    else if (u === 'M') d.setMonth(d.getMonth() + n);
    else if (u === 'w') d.setDate(d.getDate() + 7 * n);
    else if (u === 'd') d.setDate(d.getDate() + n);
    else d.setTime(+d + n * (u === 'h' ? 36e5 : 6e4));
    return d;
  };
  const between = (a, b, u) => {
    a = toDate(a);
    b = toDate(b);
    if (!a || !b) return null;
    u = UNIT[u] || u;
    const M = (a.getFullYear() - b.getFullYear()) * 12 + a.getMonth() - b.getMonth() - (a.getDate() < b.getDate() ? 1 : 0);
    return u === 'y'
      ? Math.trunc(M / 12)
      : u === 'q'
        ? Math.trunc(M / 3)
        : u === 'M'
          ? M
          : Math.trunc((a - b) / { w: 6048e5, d: 864e5, h: 36e5, m: 6e4 }[u || 'd']);
  };
  const fdate = (d, f) => {
    d = toDate(d);
    if (!d) return '';
    const m = {
      YYYY: d.getFullYear(),
      YY: two(d.getFullYear() % 100),
      MM: two(d.getMonth() + 1),
      M: d.getMonth() + 1,
      DD: two(d.getDate()),
      D: d.getDate(),
      HH: two(d.getHours()),
      H: d.getHours(),
      mm: two(d.getMinutes()),
      ddd: '일월화수목금토'[d.getDay()],
      dddd: '일월화수목금토'[d.getDay()] + '요일',
    };
    return String(f || 'YYYY-MM-DD').replace(/YYYY|YY|MM|M|DD|D|HH|H|mm|dddd|ddd/g, x => m[x]);
  };
  const flat = a => a.flatMap(x => (Array.isArray(x) ? x : [x])),
    nums = a =>
      flat(a)
        .filter(x => x !== null && x !== undefined && x !== '')
        .map(num);
  const med = a => {
    a = [...a].sort((x, y) => x - y);
    const m = a.length >> 1;
    return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : null;
  };
  const LZ = {
    if: a => c => (truth(a[0](c)) ? a[1]?.(c) : a[2]?.(c)),
    ifs: a => c => {
      for (let i = 0; i + 1 < a.length; i += 2) if (truth(a[i](c))) return a[i + 1](c);
      return a.length % 2 ? a.at(-1)(c) : null;
    },
    map: a => c => (a[0](c) || []).map((x, i) => a[1]({ ...c, cur: x, idx: i })),
    filter: a => c => (a[0](c) || []).filter((x, i) => truth(a[1]({ ...c, cur: x, idx: i }))),
    some: a => c => (a[0](c) || []).some((x, i) => truth(a[1]({ ...c, cur: x, idx: i }))),
    every: a => c => (a[0](c) || []).every((x, i) => truth(a[1]({ ...c, cur: x, idx: i }))),
    prop: a => c => c.prop(a.length > 1 ? a[1](c) : a[0](c), a.length > 1 ? a[0](c) : undefined),
  };
  const FN = {
    and: (...a) => a.every(truth),
    or: (...a) => a.some(truth),
    not: a => !truth(a),
    empty: a => a == null || a === '' || a === 0 || a === false || (Array.isArray(a) && !a.length),
    length: a => (Array.isArray(a) ? a.length : [...show(a)].length),
    contains: (a, b) => (Array.isArray(a) ? a.some(x => eq(x, b)) : show(a).includes(show(b))),
    includes: (a, b) => FN.contains(a, b),
    test: (a, r) => {
      try {
        return new RegExp(show(r).slice(0, 200)).test(show(a).slice(0, 5000));
      } catch {
        return false;
      }
    },
    substring: (s, a, b) => show(s).substring(num(a), b === undefined ? undefined : num(b)),
    replace: (s, a, b) => show(s).replace(show(a), show(b)),
    replaceAll: (s, a, b) => show(s).replaceAll(show(a), show(b)),
    lower: s => show(s).toLowerCase(),
    upper: s => show(s).toUpperCase(),
    trim: s => show(s).trim(),
    repeat: (s, n) => show(s).repeat(Math.min(1000, Math.max(0, num(n)))),
    concat: (...a) => (Array.isArray(a[0]) ? flat(a) : a.map(show).join('')),
    join: (a, s) => (a || []).map(show).join(show(s)),
    split: (s, x) => show(s).split(show(x)),
    format: show,
    toNumber: num,
    style: a => a,
    unstyle: a => a,
    link: a => a,
    add: (a, b) => num(a) + num(b),
    subtract: (a, b) => num(a) - num(b),
    multiply: (a, b) => num(a) * num(b),
    divide: (a, b) => num(a) / num(b),
    mod: (a, b) => num(a) % num(b),
    pow: (a, b) => num(a) ** num(b),
    round: (n, d) => {
      const k = 10 ** (num(d) || 0);
      return Math.round(num(n) * k) / k;
    },
    ceil: n => Math.ceil(num(n)),
    floor: n => Math.floor(num(n)),
    abs: n => Math.abs(num(n)),
    sqrt: n => Math.sqrt(num(n)),
    cbrt: n => Math.cbrt(num(n)),
    exp: n => Math.exp(num(n)),
    ln: n => Math.log(num(n)),
    log10: n => Math.log10(num(n)),
    log2: n => Math.log2(num(n)),
    sign: n => Math.sign(num(n)),
    pi: () => Math.PI,
    e: () => Math.E,
    min: (...a) => {
      const n = nums(a);
      return n.length ? Math.min(...n) : null;
    },
    max: (...a) => {
      const n = nums(a);
      return n.length ? Math.max(...n) : null;
    },
    sum: (...a) => nums(a).reduce((x, y) => x + y, 0),
    mean: (...a) => {
      const n = nums(a);
      return n.length ? n.reduce((x, y) => x + y, 0) / n.length : null;
    },
    median: (...a) => med(nums(a)),
    now: () => new Date(),
    today: () => toDate(ymd(new Date())),
    date: d => toDate(d)?.getDate() ?? null,
    day: d => toDate(d)?.getDay() ?? null,
    week: d => {
      d = toDate(d);
      if (!d) return null;
      const t = new Date(d);
      t.setHours(0, 0, 0, 0);
      t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));
      const f = new Date(t.getFullYear(), 0, 4);
      return 1 + Math.round(((t - f) / 864e5 - 3 + ((f.getDay() + 6) % 7)) / 7);
    },
    month: d => {
      d = toDate(d);
      return d ? d.getMonth() + 1 : null;
    },
    year: d => toDate(d)?.getFullYear() ?? null,
    hour: d => toDate(d)?.getHours() ?? null,
    minute: d => toDate(d)?.getMinutes() ?? null,
    dateAdd: (d, n, u) => (toDate(d) ? add(d, n, u) : null),
    dateSubtract: (d, n, u) => (toDate(d) ? add(d, -num(n), u) : null),
    dateBetween: between,
    formatDate: fdate,
    parseDate: s => toDate(s),
    timestamp: d => +toDate(d),
    fromTimestamp: n => new Date(num(n)),
    dateStart: d => toDate(d),
    dateEnd: d => d?.end || toDate(d),
    at: (a, i) => (a || []).at(num(i)) ?? null,
    first: a => a?.[0] ?? null,
    last: a => a?.at?.(-1) ?? null,
    slice: (a, x, y) => (a || []).slice(num(x), y === undefined ? undefined : num(y)),
    sort: a => [...(a || [])].sort(cmp),
    reverse: a => [...(a || [])].reverse(),
    unique: a => [...new Set((a || []).map(show))],
    flat: a => flat(a || []),
    id: (_, c) => c,
    name: p => p,
  };
  function call(n, a) {
    if (Object.hasOwn(LZ, n)) return LZ[n](a);
    const f = Object.hasOwn(FN, n) && FN[n];
    if (!f) throw new Error(`'${n}' 이라는 함수가 없어요`);
    return c => f(...a.map(x => x(c)));
  }
  const cache = new Map(),
    prep = s => {
      let f = cache.get(s);
      if (!f) {
        try {
          f = compile(s);
        } catch (e) {
          const m = e.message;
          f = () => {
            throw new Error(m);
          };
        }
        if (cache.size > 500) cache.clear();
        cache.set(s, f);
      }
      return f;
    };

  /* ---------- 값 읽기 ---------- */
  const optName = (p, id) => p.options?.find(o => o.id === id)?.name ?? '';
  // raw: 정렬·수식·차트에 쓰는 값
  function raw(row, p, def, ctx, depth = 0) {
    const v = row.props[p.id];
    if (depth > 8) return null;
    switch (p.type) {
      case 'title':
        return row.title || '';
      case 'select':
      case 'status':
        return v ? optName(p, v) : '';
      case 'multi':
        return (v || []).map(x => optName(p, x)).filter(Boolean);
      case 'number':
        return typeof v === 'number' ? v : null;
      case 'checkbox':
        return !!v;
      case 'date': {
        const d = v?.s ? toDate(v.s) : null;
        if (d && v.e) d.end = toDate(v.e);
        return d;
      }
      case 'person':
        return (v || []).map(x => ctx.person(x));
      case 'files':
        return (v || []).map(x => x.name);
      case 'relation':
        return (v || []).map(x => ctx.page(x)).filter(x => x && !x.trash);
      case 'ctime':
        return new Date(row.at);
      case 'etime':
        return new Date(row.uat);
      case 'cby':
        return ctx.person(row.by);
      case 'eby':
        return ctx.person(row.uby);
      case 'uid':
        return row.uid == null ? '' : (p.prefix ? p.prefix + '-' : '') + row.uid;
      case 'button':
        return null;
      case 'formula':
        try {
          const c = {
            prop: (name, of) => {
              const r = of === undefined ? row : of,
                d = r === row ? def : r && ctx.page(r.parent)?.def;
              if (!r || !d) return null;
              const q = d.props.find(x => x.name === name);
              if (!q) throw new Error(`'${name}' 속성이 없어요`);
              if (q === p && r === row) throw new Error('자기 자신을 쓸 수 없어요');
              const x = raw(r, q, d, ctx, depth + 1);
              if (x instanceof Error) throw x;
              return x;
            },
            cur: null,
            idx: 0,
          };
          return prep(p.expr || '""')(c) ?? null;
        } catch (e) {
          return e instanceof Error ? e : new Error(String(e));
        }
      case 'rollup': {
        const rel = def.props.find(x => x.id === p.rel);
        if (!rel) return null;
        const rs = (row.props[rel.id] || []).map(x => ctx.page(x)).filter(x => x && !x.trash),
          d = (rs[0] && ctx.page(rs[0].parent)?.def) || ctx.page(rel.db)?.def,
          q = d?.props.find(x => x.id === p.target);
        return q
          ? agg(
              p.fn || 'show',
              rs.map(r => raw(r, q, d, ctx, depth + 1)),
              q,
            )
          : null;
      }
      default:
        return v ?? '';
    }
  }
  const blank = v => v == null || v === '' || v === false || (Array.isArray(v) && !v.length);
  function agg(fn, vs, p) {
    const f = vs.filter(v => !blank(v)),
      n = nums(f).filter(Number.isFinite),
      pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 + '%' : '0%'),
      done = p?.type === 'status' ? new Set((p.options || []).filter(o => o.group === 'done').map(o => o.name)) : null,
      ck = vs.filter(v => (done ? done.has(v) : v === true)).length,
      ds = flat(f)
        .filter(x => x instanceof Date)
        .map(Number);
    switch (fn) {
      case 'show':
        return flat(f);
      case 'count':
        return vs.length;
      case 'values':
        return flat(f).length;
      case 'unique':
        return new Set(flat(f).map(show)).size;
      case 'empty':
        return vs.length - f.length;
      case 'filled':
        return f.length;
      case 'pfilled':
        return pct(f.length, vs.length);
      case 'checked':
        return ck;
      case 'pchecked':
        return pct(ck, vs.length);
      case 'sum':
        return n.reduce((a, b) => a + b, 0);
      case 'avg':
        return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null;
      case 'median':
        return med(n);
      case 'min':
        return n.length ? Math.min(...n) : null;
      case 'max':
        return n.length ? Math.max(...n) : null;
      case 'range':
        return n.length ? Math.max(...n) - Math.min(...n) : null;
      case 'earliest':
        return ds.length ? new Date(Math.min(...ds)) : null;
      case 'latest':
        return ds.length ? new Date(Math.max(...ds)) : null;
    }
    return null;
  }
  function fnum(n, f) {
    if (n == null || n === '' || !Number.isFinite(+n)) return '';
    n = +n;
    const c = { won: ['₩', 0], dollar: ['$', 2], euro: ['€', 2], yen: ['¥', 0] }[f];
    if (c) return (n < 0 ? '-' : '') + c[0] + Math.abs(n).toLocaleString('ko-KR', { maximumFractionDigits: c[1] });
    if (f === 'percent') return (Math.round(n * 1000) / 10).toLocaleString('ko-KR') + '%';
    if (f === 'plain') return String(Math.round(n * 1e6) / 1e6);
    return n.toLocaleString('ko-KR', { maximumFractionDigits: 4 });
  }
  function fday(s, f, t) {
    const d = toDate(s);
    if (!d) return '';
    const now = new Date(),
      diff = Math.round((toDate(ymd(d)) - toDate(ymd(now))) / 864e5),
      hm = t ? ` ${two(d.getHours())}:${two(d.getMinutes())}` : '';
    if (f === 'rel' && Math.abs(diff) <= 1) return ['어제', '오늘', '내일'][diff + 1] + hm;
    if (f === 'iso') return ymd(d) + hm;
    if (f === 'full') return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})` + hm;
    return (
      (d.getFullYear() === now.getFullYear() || Math.abs(diff) < 150 ? '' : d.getFullYear() + '년 ') +
      `${d.getMonth() + 1}월 ${d.getDate()}일` +
      hm
    );
  }
  function fmt(row, p, def, ctx) {
    // 글자로 보여 줄 값
    const v = row.props[p.id];
    if (p.type === 'date') return v?.s ? fday(v.s, p.fmt, v.t) + (v.e ? ' → ' + fday(v.e, p.fmt, v.t) : '') : '';
    const r = raw(row, p, def, ctx);
    if (r instanceof Error) return '⚠ ' + r.message;
    if (p.type === 'number') return fnum(r, p.fmt);
    if (r instanceof Date)
      return fday(
        ymd(r) + `T${two(r.getHours())}:${two(r.getMinutes())}`,
        p.fmt,
        p.type !== 'formula' || r.getHours() + r.getMinutes() > 0,
      );
    if (typeof r === 'number') return fnum(r, p.fmt);
    if (Array.isArray(r))
      return r
        .map(x => (x?.title !== undefined ? x.title || '제목 없음' : x instanceof Date ? fday(ymd(x)) : show(x)))
        .join(', ');
    return show(r);
  }

  /* ---------- 필터, 정렬 ---------- */
  const OPS = {
    has: '포함',
    hasnt: '포함하지 않음',
    is: '같음',
    isnt: '같지 않음',
    starts: '시작 글자',
    ends: '끝 글자',
    gt: '보다 큼',
    lt: '보다 작음',
    gte: '이상',
    lte: '이하',
    before: '이전',
    after: '이후',
    onbefore: '이전(당일 포함)',
    onafter: '이후(당일 포함)',
    within: '기간 안',
    empty: '비어 있음',
    filled: '비어 있지 않음',
  };
  const opsFor = t =>
    ({
      number: ['is', 'isnt', 'gt', 'lt', 'gte', 'lte', 'empty', 'filled'],
      checkbox: ['is'],
      select: ['is', 'isnt', 'empty', 'filled'],
      status: ['is', 'isnt', 'empty', 'filled'],
      multi: ['has', 'hasnt', 'empty', 'filled'],
      person: ['has', 'hasnt', 'empty', 'filled'],
      cby: ['has', 'hasnt'],
      eby: ['has', 'hasnt'],
      relation: ['has', 'hasnt', 'empty', 'filled'],
      files: ['empty', 'filled'],
      date: ['is', 'before', 'after', 'onbefore', 'onafter', 'within', 'empty', 'filled'],
      ctime: ['is', 'before', 'after', 'onbefore', 'onafter', 'within'],
      etime: ['is', 'before', 'after', 'onbefore', 'onafter', 'within'],
    })[t] || ['has', 'hasnt', 'is', 'isnt', 'starts', 'ends', 'empty', 'filled'];
  const RANGE = {
    today: '오늘',
    tomorrow: '내일',
    yesterday: '어제',
    week: '이번 주',
    nextweek: '다음 주',
    lastweek: '지난주',
    month: '이번 달',
    past7: '지난 7일',
    next7: '앞으로 7일',
    past30: '지난 30일',
    next30: '앞으로 30일',
  };
  function span(k) {
    const t = toDate(ymd(new Date())),
      a = n => add(t, n, 'd'),
      w = a(-((t.getDay() + 6) % 7));
    return (
      {
        today: [t, t],
        tomorrow: [a(1), a(1)],
        yesterday: [a(-1), a(-1)],
        week: [w, add(w, 6, 'd')],
        nextweek: [add(w, 7, 'd'), add(w, 13, 'd')],
        lastweek: [add(w, -7, 'd'), add(w, -1, 'd')],
        month: [new Date(t.getFullYear(), t.getMonth(), 1), new Date(t.getFullYear(), t.getMonth() + 1, 0)],
        past7: [a(-6), t],
        next7: [t, a(6)],
        past30: [a(-29), t],
        next30: [t, a(29)],
      }[k] || [t, t]
    );
  }
  function test(f, row, def, ctx) {
    // f = {all|any:[...]} 묶음 또는 {p, op, v}
    if (!f) return true;
    if (f.any || f.all) {
      const l = (f.any || f.all).filter(x => x.any || x.all || x.p);
      return !l.length || (f.any ? l.some(x => test(x, row, def, ctx)) : l.every(x => test(x, row, def, ctx)));
    }
    const p = def.props.find(x => x.id === f.p);
    if (!p) return true;
    const o = f.op || opsFor(p.type)[0],
      st = row.props[p.id];
    let v = f.v;
    const r = raw(row, p, def, ctx);
    if (o === 'empty') return blank(r);
    if (o === 'filled') return !blank(r);
    if (p.type !== 'checkbox' && (v === undefined || v === '' || v === null)) return true;
    if (p.type === 'checkbox') return !!st === (v !== false);
    if (['select', 'status'].includes(p.type)) {
      const a = [].concat(v),
        hit = a.includes(st) || a.some(x => x[0] === '~' && p.options?.find(y => y.id === st)?.group === x.slice(1));
      return o === 'isnt' ? !hit : hit;
    }
    if (['multi', 'person', 'relation', 'cby', 'eby'].includes(p.type)) {
      const have = p.type === 'cby' ? [row.by] : p.type === 'eby' ? [row.uby] : st || [],
        hit = [].concat(v).some(x => have.includes(x === '$me' ? ctx.me : x));
      return o === 'hasnt' ? !hit : hit;
    }
    if (r instanceof Date || ['date', 'ctime', 'etime'].includes(p.type)) {
      if (!(r instanceof Date)) return false;
      const d = toDate(ymd(r)),
        e = st?.e ? toDate(st.e.slice(0, 10)) : d;
      if (o === 'within') {
        const [a, b] = span(v);
        return d <= b && e >= a;
      }
      const x = RANGE[v] ? span(v)[0] : toDate(v);
      if (!x) return true;
      return { is: +d === +x, before: d < x, after: d > x, onbefore: d <= x, onafter: d >= x }[o] ?? true;
    }
    if (p.type === 'number' || typeof r === 'number') {
      if (r === null) return false;
      const x = +v;
      return { is: r === x, isnt: r !== x, gt: r > x, lt: r < x, gte: r >= x, lte: r <= x }[o] ?? show(r).includes(v);
    }
    const a = show(Array.isArray(r) ? r.map(x => x?.title ?? x) : r).toLowerCase(),
      b = String(v).toLowerCase();
    return (
      { has: a.includes(b), hasnt: !a.includes(b), is: a === b, isnt: a !== b, starts: a.startsWith(b), ends: a.endsWith(b) }[
        o
      ] ?? true
    );
  }
  function sorted(rows, sorts, def, ctx) {
    const S = (sorts || []).map(s => [def.props.find(p => p.id === s.p), s.desc ? -1 : 1]).filter(x => x[0]);
    const key = (r, p) => {
      if (['select', 'status'].includes(p.type)) {
        const i = p.options?.findIndex(o => o.id === r.props[p.id]);
        return i == null || i < 0 ? null : i;
      }
      const v = raw(r, p, def, ctx);
      return v instanceof Error ? null : Array.isArray(v) ? show(v.map(x => x?.title ?? x)) : v;
    };
    return S.length
      ? rows
          .map(r => [r, S.map(([p]) => key(r, p))])
          .sort((a, b) => {
            for (let i = 0; i < S.length; i++) {
              const x = a[1][i],
                y = b[1][i],
                ex = x == null || x === '',
                ey = y == null || y === '';
              if (ex !== ey) return ex ? 1 : -1;
              const c = cmp(x, y) * S[i][1];
              if (c) return c;
            }
            return (a[0].ord || 0) - (b[0].ord || 0);
          })
          .map(x => x[0])
      : [...rows].sort((a, b) => (a.ord || 0) - (b.ord || 0) || a.at - b.at);
  }
  function query(rows, view, def, ctx) {
    return sorted(
      rows.filter(r => test(view.filter, r, def, ctx)),
      view.sorts,
      def,
      ctx,
    );
  }
  /* ---------- 보기에서 쓰는 판단 (화면과 게시가 같이 쓴다) ---------- */
  // 글에서 페이지 이름이 나온 자리. 한글 이름 뒤에는 조사만 올 수 있다(‘회의’가 ‘회의록’에 걸리지 않게). 없으면 -1
  const JOSA =
    /^(?:은|는|이|가|을|를|의|에|에서|에게|께|한테|로|으로|와|과|랑|이랑|하고|도|만|나|이나|부터|까지|마다|처럼|보다|라는|이라는|이다|입니다|이고)(?:은|는|도|만|의)?(?![가-힣])/;
  function mention(text, name, from = 0) {
    const t = text.toLowerCase(),
      n = name.trim().toLowerCase();
    if (n.length < 2 || t.length !== text.length) return -1;
    for (let i = t.indexOf(n, from); i >= 0; i = t.indexOf(n, i + 1)) {
      const next = t.slice(i + n.length);
      if (i && /[\p{L}\p{N}]/u.test(t[i - 1]) && /[\p{L}\p{N}]/u.test(n[0])) continue;
      if (/^[가-힣]/.test(next) ? JOSA.test(next) : !/^[\p{L}\p{N}]/u.test(next) || !/[\p{L}\p{N}]$/u.test(n)) return i;
    }
    return -1;
  }
  // 이 보기에서 속성을 보일지
  const shown = (v, p) =>
    v.type === 'table'
      ? !(v.hide || []).includes(p.id)
      : v.show
        ? v.show.includes(p.id)
        : ['status', 'person', 'date', 'select'].includes(p.type) && p.id !== v.group;
  // 조건부 색
  const tint = (row, v, def) => {
    for (const r of v.color || []) {
      const p = def.props.find(x => x.id === r.p);
      if (!p) continue;
      const a = row.props[p.id];
      if (p.type === 'checkbox' ? a : r.v && [].concat(a ?? []).includes(r.v)) return ' bg-' + r.color;
    }
    return '';
  };
  // 상태 속성의 색. 캘린더와 타임라인에서 일의 상태가 바로 보이게 한다
  const stateOf = (row, def) => {
    const p = def.props.find(x => x.type === 'status');
    return p?.options?.find(o => o.id === row.props[p.id]) || null;
  };
  const hue = (row, def) => {
    const o = stateOf(row, def);
    return o ? ' bg-' + (o.color || 'gray') : '';
  };
  // 상태가 있는데 아직 끝나지 않았고 날짜가 지났는지
  const late = (row, p, def) => {
    if (p.type !== 'date' || !def.props.some(x => x.type === 'status')) return false;
    const v = row.props[p.id],
      e = v?.e || v?.s;
    return !!e && stateOf(row, def)?.group !== 'done' && String(e).slice(0, 10) < ymd(new Date());
  };
  /* ---------- 찾기: 띄어쓰기를 무시하고, ㅎㅇㄹ처럼 초성만 적어도 찾는다 ---------- */
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ',
    cho = t => t.replace(/[가-힣]/g, c => CHO[Math.floor((c.charCodeAt(0) - 0xac00) / 588)]),
    tight = t =>
      String(t ?? '')
        .toLowerCase()
        .replace(/\s+/g, '');
  function hit(text, q) {
    const k = tight(q);
    if (!k) return true;
    const t = tight(text);
    return t.includes(k) || (/^[ㄱ-ㅎ]+$/.test(k) && cho(t).includes(k));
  }
  const V = {
    hit,
    mention,
    TYPES,
    FNS,
    OPS,
    RANGE,
    opsFor,
    compile,
    raw,
    fmt,
    fnum,
    fday,
    agg,
    test,
    sorted,
    query,
    toDate,
    ymd,
    add,
    between,
    show,
    cmp,
    blank,
    span,
    shown,
    tint,
    hue,
    late,
    stateOf,
    FN: [...Object.keys(LZ), ...Object.keys(FN)].sort(),
  };
  if (typeof module !== 'undefined') module.exports = V;
  else root.V = V;
})(typeof self !== 'undefined' ? self : this);
