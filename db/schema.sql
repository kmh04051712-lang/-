-- 표현노트의 기록. 기준은 docs/08-db.md 3장이다. 여러 번 실행해도 된다.
create table if not exists notebook_files (
  user_id    text        not null,            -- 로그인한 사용자의 번호. 서버가 넣는다.
  path       text        not null,            -- '단어장.json', '자료/2026-12-30_제목.json'
  body       json        not null,            -- 파일 내용 그대로 (PRD 9장). jsonb는 항목의 순서를 바꿔 쓰지 않는다.
  revision   integer     not null default 1,  -- 저장할 때마다 1씩 는다.
  updated_at timestamptz not null default now(),
  primary key (user_id, path)
);

-- 서버는 테이블의 주인으로 접속하므로 그대로 읽고 쓴다.
-- 다른 역할(Neon의 Data API 등)은 허용 규칙이 없어 한 줄도 볼 수 없다.
alter table notebook_files enable row level security;
