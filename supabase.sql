create table if not exists app_users (
  id bigserial primary key,
  username text unique not null,
  password_hash text not null,
  role text default 'admin',
  created_at timestamptz default now()
);

create table if not exists social_accounts (
  id text primary key,
  type text not null,
  name text not null,
  page_id text,
  access_token text,
  profile_url text,
  created_at timestamptz default now()
);

create table if not exists scheduled_posts (
  id text primary key,
  account_id text not null,
  scheduled_at text,
  message text not null,
  link text,
  images jsonb default '[]'::jsonb,
  comments jsonb default '[]'::jsonb,
  status text default 'waiting',
  facebook_result jsonb,
  error text,
  posted_at text,
  created_at timestamptz default now()
);

insert into storage.buckets (id, name, public)
values ('post-images', 'post-images', true)
on conflict (id) do nothing;
