# 팀 노트

팀이 함께 쓰는 문서·데이터베이스 웹앱입니다. 직접 설치해서 쓰고, DB는 SQLite로 시작해 Postgres로 옮길 수 있습니다. 노션 기능 가운데 무엇이 있고 없는지는 [FEATURES.md](FEATURES.md)에 정리했습니다.

## 실행하기

Node.js 22.13 이상이 필요합니다.

```
npm install --omit=dev
npm start
```

터미널이 낯설면 `start.bat`(윈도우)이나 `start.command`(맥)를 두 번 눌러도 됩니다. 처음 한 번은 필요한 것을 내려받느라 조금 걸립니다.

화면에 나오는 `http://localhost:3000/setup?key=...` 주소로 들어가 팀 이름과 관리자 계정을 만드세요. 팀원은 **설정과 팀원 → 팀원 → 팀원 초대** 링크나 QR 코드로 가입합니다. 비어 있는 홈에서 **예시로 둘러보기**를 누르면 채워진 예시로 먼저 써 볼 수 있습니다.

켠 컴퓨터와 같은 와이파이에 있는 기기는 함께 나오는 `http://192.168...` 주소로 들어올 수 있습니다. 방화벽이 물어보면 허용하세요.

팀원이 다른 컴퓨터나 휴대폰에서 쓰려면 이 프로그램을 늘 켜져 있는 서버에 올리고 https 주소를 연결해야 합니다. 그때 `.env.example`을 `.env`로 복사해 `BASE_URL`과 `TRUST_PROXY=1`을 적으세요. Docker를 쓴다면 `docker compose up -d`로 켜고, 설정 주소는 `docker compose logs app`에서 확인합니다.

서버가 외국 시각으로 돌면 `.env`에 `TZ=Asia/Seoul`을 적으세요. 오늘 날짜, 예약 자동화, 미리 알림의 기준이 됩니다. Docker 설정에는 이미 들어 있습니다.

휴대폰·컴퓨터 푸시 알림은 https 주소로 열었을 때 **설정과 팀원 → 알림**에서 기기마다 켭니다. 아이폰은 홈 화면에 추가한 뒤에 켤 수 있습니다. 서버가 구글, 애플, 모질라의 푸시 서버로 나갈 수 있어야 합니다.

## DB

| | SQLite (지금) | Postgres (나중에) |
|---|---|---|
| 설정 | 없음. `data/team-note.db` 파일 | `DATABASE_URL=postgres://사용자:비밀번호@호스트:5432/team_note` |
| 백업 | 하루에 한 번 저절로(최근 7개), 바로 뜨려면 `npm run backup` | `pg_dump` |

SQLite 백업은 `data/backups`에 쌓입니다. 되돌릴 때는 서버를 끄고 `data/team-note.db-wal`과 `data/team-note.db-shm`을 지운 뒤 백업 파일을 `data/team-note.db`로 복사하고 다시 켭니다. 같은 디스크에만 있으니 가끔 다른 곳에도 옮겨 두세요. 저절로 백업하는 것을 끄려면 `.env`에 `BACKUP=0`을 적습니다.

Postgres로 옮기는 순서입니다.

1. 서버를 끕니다.
2. 빈 Postgres DB를 만듭니다.
3. `npm run copy-db -- sqlite:./data/team-note.db postgres://사용자:비밀번호@호스트:5432/team_note`
4. `.env`의 `DATABASE_URL`을 바꾸고 다시 켭니다. 원본 SQLite 파일은 그대로 남습니다.

올린 파일은 DB가 아니라 `data/uploads`에 있으니 백업할 때 함께 복사하세요.

표를 바꿀 때는 `db/003_이름.sql`처럼 번호를 붙인 파일을 더하면 서버가 켜질 때 한 번 적용됩니다. SQL은 두 DB에서 모두 도는 문법으로 쓰고, 자리표시는 `?`를 씁니다.

서버는 한 대로만 돌리세요. 실시간 편집 내용과 접속자 정보를 서버 메모리에 두기 때문에, Postgres를 쓰더라도 여러 대로 늘리려면 이 부분을 Redis 같은 곳으로 옮겨야 합니다.

## 구조

| 파일 | 하는 일 |
|---|---|
| `server.js` | 주소 처리, API, 실시간 연결, 공개 게시와 양식 |
| `store.js` | 페이지, 권한, 본문, 댓글, 알림 (SQL은 여기와 `auth.js`에만) |
| `engine.js` | 자동화, 버튼, 반복, 예약된 주간 보고, 미리 알림 |
| `public-db.js`, `views.js` | 게시한 데이터베이스와 페이지, 로그인 화면 |
| `push.js`, `net-safe.js` | 푸시 알림, 바깥으로 보내는 요청(서버 안쪽 주소 차단) |
| `ydoc.js` | 서버에서 본문 쓰기, 마크다운 읽기 |
| `theme.js` | 메인 색에서 나머지 색 계산. 색은 앱의 설정 → 화면에서 바꿈 |
| `db/` | 표 정의와 SQLite·Postgres 연결 |
| `public/js/values.js` | 수식, 롤업, 필터, 정렬 (서버와 화면이 함께 씀) |
| `public/js/report.js` | 진행상황 모으기와 주간 보고 (서버와 화면이 함께 씀) |
| `public/js/home.js`, `phone.js` | 홈과 변경 기록, 휴대폰 탭 막대와 블록 도구 |
| `public/js/obsidian.js` | 옵시디언 노트의 속성과 연결 읽기 |
| `public/js/graph.js` | 페이지 연결 그래프 |
| `public/js/dbview.js` | 데이터베이스 보기와 속성 편집 |
| `public/js/app.js`, `core.js` | 화면 전체, 상태와 동기화 |
| `src/editor.jsx` | 블록 편집기. 고친 뒤 `npm install && npm run build` |

관리자가 비밀번호를 잊었다면 서버에서 `npm run reset-link -- 이메일`을 실행하세요. 인증 앱까지 잃어버렸다면 끝에 `--2fa-off`를 붙입니다.

`npm test`로 서버 시험을 돌립니다. `TEST_PG_URL`에 빈 Postgres 주소를 주면 같은 시험을 Postgres에서도 돌립니다.

## API

설정의 **API**에서 토큰을 만들어 `Authorization: Bearer tn_...`으로 보냅니다. 토큰은 만든 사람의 권한을 그대로 가집니다.

| 요청 | 하는 일 |
|---|---|
| `GET /api/pages?parent={id}` | 페이지 목록. 데이터베이스 id를 주면 행 목록 |
| `GET /api/pages/{id}?format=md` | 페이지와 본문 (`md`, `html`, 생략하면 블록 JSON) |
| `POST /api/pages` | 만들기 `{"parent":"...","title":"...","props":{"속성id":값},"markdown":"본문"}` |
| `PATCH /api/pages/{id}` | 고치기. `props`는 보낸 속성만 바뀌고 `null`이면 비움 |
| `POST /api/pages/{id}/body` | 본문 쓰기 `{"markdown":"..."}`. 끝에 붙고, `"mode":"replace"`면 새로 씀 |
| `GET /api/pages/{id}/activity` | 변경 기록 |
| `GET /api/pages/{id}/links` | 이 페이지를 연결한 글(`linked`)과 이름만 나온 글(`loose`) |
| `GET /api/search?q=...` | 검색 |
| `POST /api/pages/{id}/comments` | 댓글 `{"body":"..."}` |

속성 id는 데이터베이스 페이지의 `def.props`에 있습니다.

## 라이선스

블록 편집기는 [BlockNote](https://www.blocknotejs.org) (MPL-2.0)입니다. `src/editor.jsx`는 BlockNote를 고치지 않고 가져다 씁니다. QR 코드는 qrcode-generator(MIT)로 만듭니다.
