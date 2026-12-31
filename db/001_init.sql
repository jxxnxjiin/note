-- SQLite와 Postgres에서 그대로 도는 문법만 쓴다.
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

-- state: 공동 편집 원본(Yjs, base64) / blocks: 읽기용 JSON / body: 검색용 글
CREATE TABLE page_docs (
  page_id    TEXT PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  state      TEXT NOT NULL,
  blocks     TEXT NOT NULL DEFAULT '{}',
  body       TEXT NOT NULL DEFAULT '',
  updated_at BIGINT NOT NULL
);

CREATE TABLE page_versions (
  id         TEXT PRIMARY KEY,
  page_id    TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  title      TEXT NOT NULL DEFAULT '',
  state      TEXT NOT NULL,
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
