# 팀 노트

팀이 함께 쓰는 문서·데이터베이스 웹앱입니다. Cloudflare Workers에서 돌고, 내용은 D1에, 파일은 R2에 둡니다. 노션 기능 가운데 무엇이 있고 없는지는 [FEATURES.md](FEATURES.md)에 정리했습니다.

자기 컴퓨터나 Docker에서 돌리던 예전 버전은 `backup/node-server` 브랜치에 있습니다.

## 개발하기

Node.js 22.19 이상이 필요합니다.

```
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

`http://localhost:8787/setup?key=local-setup`에서 관리자 계정을 만드세요. 개발용 D1과 R2는 `.wrangler` 폴더에 생기고 배포한 곳과는 따로입니다.

`npm test`는 서버를 묶어 실제 Workers 런타임에서 시험합니다. `src/`를 고쳤으면 `npm run build`로 편집기를 다시 묶습니다.

## 배포하기

처음 한 번:

1. `npx wrangler login`
2. `npx wrangler d1 create team-note --location apac` — 나온 `database_id`를 `wrangler.jsonc`에 적습니다.
3. `npx wrangler r2 bucket create team-note --location apac`
4. `npm run deploy`
5. `npx wrangler secret put SETUP_KEY` — 남이 짐작할 수 없는 긴 값을 넣습니다.
6. `https://<배포 주소>/setup?key=<SETUP_KEY>`에서 관리자 계정을 만듭니다. 팀원은 **설정과 팀원 → 팀원 → 팀원 초대** 링크나 QR 코드로 가입합니다.

그다음부터는 `npm run deploy`만 하면 됩니다. 새 표 정의가 있으면 함께 적용합니다.

예전 SQLite 데이터를 옮기려면 6번 대신 `npm run import -- data/team-note.db --remote`를 돌립니다. `data/uploads`의 파일과 지난 버전도 함께 옮기고, 원본은 그대로 둡니다. `--remote`를 빼면 개발용 저장소로 옮깁니다. 받는 쪽이 비어 있어야 합니다. 배포한 곳으로 옮겼으면 `npm run deploy`를 한 번 더 해서, 서버가 메모리에 둔 내용을 새로 읽게 하세요.

## 알아 둘 것

- **백업**: D1은 Time Travel로 지난 7일(유료 30일) 안의 시점으로 되돌릴 수 있습니다: `npx wrangler d1 time-travel restore team-note --timestamp=...`. 되돌린 뒤에도 `npm run deploy`를 한 번 해 주세요. R2의 파일은 여기에 들어가지 않습니다. 멀리 보관하려면 `npx wrangler d1 export team-note --remote --output=backup.sql`을 씁니다.
- **시각**: 오늘 날짜, 예약 자동화, 미리 알림은 한국 시각을 따릅니다(`seoul.js`).
- **한도**: 파일 하나는 100MB까지입니다. 검색은 글마다 앞쪽 60만 자까지 찾습니다.
- **푸시 알림**: **설정과 팀원 → 알림**에서 기기마다 켭니다. 아이폰은 홈 화면에 추가한 뒤에 켤 수 있습니다.
- **비밀번호를 잊은 관리자**: `npm run reset-link -- 이메일 --remote`. 인증 앱까지 잃어버렸다면 끝에 `--2fa-off`를 붙입니다.
- **표 바꾸기**: `migrations/0002_이름.sql`처럼 번호를 붙인 파일을 더합니다.

## 구조

화면 파일은 Cloudflare가 바로 보내고, 나머지 요청은 모두 Durable Object 하나(`main`)가 받습니다. 접속자, 편집 중인 본문, 권한을 그 메모리에 두기 때문에 여러 개로 나누면 안 됩니다.

| 파일 | 하는 일 |
|---|---|
| `worker.js`, `wrangler.jsonc` | 진입점, Durable Object, 1분마다 도는 알람, 배포 설정 |
| `server.js` | 주소 처리, API, 실시간 연결, 파일, 공개 게시와 양식 |
| `store.js` | 페이지, 권한, 본문, 댓글, 알림 |
| `auth.js` | 비밀번호, 세션, 초대, 2단계 인증 |
| `engine.js` | 자동화, 버튼, 반복, 예약된 주간 보고, 미리 알림 |
| `db.js`, `migrations/` | D1 연결과 표 정의 |
| `seoul.js` | 서버의 날짜를 한국 시각으로 |
| `public-db.js`, `views.js` | 게시한 데이터베이스와 페이지, 로그인 화면 |
| `push.js`, `net-safe.js` | 푸시 알림, 바깥으로 보내는 요청 |
| `ydoc.js` | 서버에서 본문 쓰기, 마크다운 읽기 |
| `theme.js` | 메인 색에서 나머지 색 계산. 색은 앱의 설정 → 화면에서 바꿈 |
| `scripts/` | 예전 데이터 옮기기, 비밀번호 재설정 링크 |
| `public/js/values.js` | 수식, 롤업, 필터, 정렬 (서버와 화면이 함께 씀) |
| `public/js/report.js` | 진행상황 모으기와 주간 보고 (서버와 화면이 함께 씀) |
| `public/js/home.js`, `phone.js` | 홈과 변경 기록, 휴대폰 탭 막대와 블록 도구 |
| `public/js/obsidian.js` | 옵시디언 노트의 속성과 연결 읽기 |
| `public/js/graph.js` | 페이지 연결 그래프 |
| `public/js/dbview.js` | 데이터베이스 보기와 속성 편집 |
| `public/js/app.js`, `core.js` | 화면 전체, 상태와 동기화 |
| `src/editor.jsx` | 블록 편집기 |

## API

설정의 **API**에서 토큰을 만들어 `Authorization: Bearer tn_...`으로 보냅니다. 토큰은 만든 사람의 권한을 그대로 가집니다.

| 요청 | 하는 일 |
|---|---|
| `GET /api/pages?parent={id}` | 페이지 목록. 데이터베이스 id를 주면 행 목록 |
| `GET /api/pages/{id}?format=md` | 페이지와 본문 (`md`, `html`, 생략하면 블록 JSON) |
| `POST /api/pages` | 만들기 `{"parent":"...","title":"...","props":{"속성id":값},"markdown":"본문"}`. 화면과 달리 `parent`와 `access`가 없으면 팀 모두가 봅니다. 나만 보려면 `"access":{"team":"none"}` |
| `PATCH /api/pages/{id}` | 고치기. `props`는 보낸 속성만 바뀌고 `null`이면 비움 |
| `POST /api/pages/{id}/body` | 본문 쓰기 `{"markdown":"..."}`. 끝에 붙고, `"mode":"replace"`면 새로 씀 |
| `GET /api/pages/{id}/activity` | 변경 기록 |
| `GET /api/pages/{id}/links` | 이 페이지를 연결한 글(`linked`)과 이름만 나온 글(`loose`) |
| `GET /api/search?q=...` | 검색 |
| `POST /api/pages/{id}/comments` | 댓글 `{"body":"..."}` |

속성 id는 데이터베이스 페이지의 `def.props`에 있습니다.

## 라이선스

블록 편집기는 [BlockNote](https://www.blocknotejs.org) (MPL-2.0)입니다. `src/editor.jsx`는 BlockNote를 고치지 않고 가져다 씁니다. QR 코드는 qrcode-generator(MIT)로 만듭니다.
