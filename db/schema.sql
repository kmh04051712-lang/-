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

-- 아이디만으로 구분하는 사용자 (D47). 비밀번호는 없다.
create table if not exists app_users (
  id         text        primary key default gen_random_uuid()::text,  -- notebook_files.user_id
  login_id   text        not null unique,                              -- 영문은 대문자로 바꿔 둔다.
  created_at timestamptz not null default now()
);
alter table app_users enable row level security;

-- 하루에 쓴 횟수. 'ai'는 모두, 'ai:번호'는 한 사람, 'signup:주소'는 한 인터넷 주소의 가입
create table if not exists daily_counts (
  day   date    not null,  -- 미국 태평양 시간
  name  text    not null,
  count integer not null,
  primary key (day, name)
);
alter table daily_counts enable row level security;
