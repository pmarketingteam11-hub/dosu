create table if not exists users (
  id uuid primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists looks (
  id text primary key,
  user_id uuid not null references users (id) on delete cascade,
  title text not null,
  description text not null default '',
  base_id text not null default 'woman',
  layers jsonb not null,
  item_list jsonb not null,
  image bytea not null,
  image_type text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists looks_user_idx on looks (user_id, created_at desc);

create table if not exists voting_settings (
  id integer primary key,
  rules_text text not null default '',
  entry_start timestamptz,
  entry_end timestamptz,
  vote_start timestamptz,
  vote_end timestamptz,
  quarter_year integer,
  quarter_number integer,
  constraint voting_settings_singleton check (id = 1)
);

create table if not exists entries (
  id uuid primary key,
  user_id uuid not null references users (id) on delete cascade,
  entry_type text not null,
  title text not null,
  description text not null default '',
  photo_consent boolean not null default false,
  uses_real_dosu boolean not null default false,
  item_list jsonb not null,
  image bytea not null,
  image_type text not null,
  archive_look_id text,
  hidden boolean not null default false,
  rank integer,
  award_marked boolean not null default false,
  quarter_year integer,
  quarter_number integer,
  created_at timestamptz not null default now()
);

create index if not exists entries_user_idx on entries (user_id, created_at desc);
create index if not exists entries_public_idx on entries (hidden, photo_consent, created_at desc);

create table if not exists votes (
  entry_id uuid not null references entries (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_id, user_id)
);

insert into voting_settings (id, rules_text)
values (1, '한 사람당 항목마다 한 표. 사용자 투표 100%. 심사위원 점수는 없습니다.')
on conflict (id) do nothing;
