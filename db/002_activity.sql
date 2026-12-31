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

-- 2단계 인증. 비어 있으면 꺼짐: {열쇠, 마지막으로 쓴 단계, 예비 코드 해시}
ALTER TABLE users ADD COLUMN totp TEXT;
