-- Cloudflare D1. 표를 바꿀 때는 이 파일을 고치지 말고 0002_이름.sql을 더한다.
--   시각: 1970년부터의 밀리초(BIGINT) / 참거짓: 0, 1(INTEGER) / JSON: TEXT
CREATE TABLE workspace (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  settings TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  color         TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'member', 'guest')),
  active        INTEGER NOT NULL DEFAULT 1,
  password_hash TEXT NOT NULL,
  prefs         TEXT NOT NULL DEFAULT '{}',
  totp          TEXT,                      -- 2단계 인증. 비어 있으면 꺼짐: {열쇠, 마지막으로 쓴 단계, 예비 코드 해시}
  created_at    BIGINT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- user_id가 비어 있으면 가입 초대, 있으면 그 사람의 비밀번호 재설정
CREATE TABLE invites (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'member',
  page_id    TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);

-- 모든 것이 페이지다. kind: page(문서) / database(데이터베이스) / space(팀스페이스)
-- 데이터베이스의 한 줄도 페이지이고, parent_id가 그 데이터베이스를 가리킨다.
CREATE TABLE pages (
  id         TEXT PRIMARY KEY,
  parent_id  TEXT REFERENCES pages(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('page', 'database', 'space')),
  title      TEXT NOT NULL DEFAULT '',
  icon       TEXT,
  cover      TEXT,
  ord        DOUBLE PRECISION NOT NULL DEFAULT 0,
  props      TEXT NOT NULL DEFAULT '{}',   -- 데이터베이스 속성 값 {속성id: 값}
  def        TEXT,                         -- 데이터베이스 정의 {props, views, templates, automations}
  settings   TEXT NOT NULL DEFAULT '{}',   -- 글꼴, 너비, 잠금, 확인 표시 등
  access     TEXT,                         -- 비어 있으면 상위 페이지의 권한을 따른다
  pub        TEXT,                         -- 웹 게시 {slug, ...}
  slug       TEXT UNIQUE,
  uid        BIGINT,                       -- 데이터베이스 안의 고유 번호
  inline_db  INTEGER NOT NULL DEFAULT 0,
  template   INTEGER NOT NULL DEFAULT 0,   -- 데이터베이스 템플릿이면 1
  links      TEXT NOT NULL DEFAULT '[]',
  snippet    TEXT NOT NULL DEFAULT '',
  trashed_at BIGINT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at BIGINT NOT NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX pages_parent ON pages(parent_id);

-- 검색용 글
CREATE TABLE page_docs (
  page_id    TEXT PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  body       TEXT NOT NULL DEFAULT '',
  updated_at BIGINT NOT NULL
);

-- 본문. D1은 한 행이 2MB까지라서 긴 글은 n = 0, 1, 2 ... 로 나눠 둔다
-- kind: state(공동 편집 원본, Yjs base64) / blocks(읽기용 JSON)
CREATE TABLE doc_parts (
  page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  kind    TEXT NOT NULL CHECK (kind IN ('state', 'blocks')),
  n       INTEGER NOT NULL,
  data    TEXT NOT NULL,
  PRIMARY KEY (page_id, kind, n)
) WITHOUT ROWID;

-- 버전의 본문은 R2의 versions/{id}에 있다
CREATE TABLE page_versions (
  id         TEXT PRIMARY KEY,
  page_id    TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  title      TEXT NOT NULL DEFAULT '',
  author_id  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX page_versions_page ON page_versions(page_id, created_at);

CREATE TABLE comments (
  id          TEXT PRIMARY KEY,
  page_id     TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  thread_id   TEXT NOT NULL,
  anchor      TEXT,                        -- {block, quote} 또는 {prop}, 비어 있으면 페이지 댓글
  body        TEXT NOT NULL,
  mentions    TEXT NOT NULL DEFAULT '[]',
  reactions   TEXT NOT NULL DEFAULT '{}',
  author_id   TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  BIGINT NOT NULL,
  edited_at   BIGINT,
  resolved_at BIGINT
);
CREATE INDEX comments_page ON comments(page_id, created_at);

CREATE TABLE notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  page_id    TEXT REFERENCES pages(id) ON DELETE CASCADE,
  actor_id   TEXT REFERENCES users(id) ON DELETE SET NULL,
  body       TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  read_at    BIGINT
);
CREATE INDEX notifications_user ON notifications(user_id, created_at);

CREATE TABLE reminders (
  id         TEXT PRIMARY KEY,
  page_id    TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at         BIGINT NOT NULL,
  note       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX reminders_at ON reminders(at);

-- 올린 파일의 내용은 R2의 files/{id}에 있다
CREATE TABLE files (
  id          TEXT PRIMARY KEY,
  page_id     TEXT REFERENCES pages(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  mime        TEXT NOT NULL,
  size        BIGINT NOT NULL,
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  BIGINT NOT NULL
);

CREATE TABLE api_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE audit_log (
  id         TEXT PRIMARY KEY,
  user_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL
);
CREATE INDEX audit_log_time ON audit_log(created_at);

CREATE TABLE page_views (
  page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  viewer  TEXT NOT NULL,                   -- 팀원 id, 게시 페이지 방문은 'public'
  n       INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (page_id, day, viewer)
);

-- 누가 무엇을 언제 바꿨는지. 페이지의 변경 기록, 홈의 팀 소식, 주간 보고가 이 표를 읽는다.
CREATE TABLE activity (
  id      TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind    TEXT NOT NULL,                   -- created, prop, title, body, trash, restore, moved
  prop    TEXT,                            -- kind가 prop일 때 속성 id
  was     TEXT,                            -- 바뀌기 전 값(JSON)
  now     TEXT,                            -- 바뀐 뒤 값(JSON)
  at      BIGINT NOT NULL
);
CREATE INDEX activity_page ON activity(page_id, at);
CREATE INDEX activity_at ON activity(at);

-- 휴대폰·컴퓨터 푸시 알림을 켠 기기
CREATE TABLE push_subs (
  endpoint   TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX push_subs_user ON push_subs(user_id);

-- 화면으로 절대 내보내지 않는 서버 전용 값(푸시 서명 열쇠 등)
CREATE TABLE secrets (
  name  TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- 페이지나 데이터베이스의 소식을 받기로 한 사람
CREATE TABLE watchers (
  page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (page_id, user_id)
);
CREATE INDEX watchers_user ON watchers(user_id);
