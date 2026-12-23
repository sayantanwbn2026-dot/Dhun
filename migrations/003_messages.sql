-- What people write on the Help page. Staff read and answer it at /desk.
create table messages (
  id int generated always as identity primary key,
  email text not null,
  topic text not null default '',
  order_ref text,
  order_id int references orders(id) on delete set null,
  body text not null,
  status text not null default 'open' check (status in ('open','done')),
  answer text,
  answered_by text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index messages_open on messages (created_at) where status = 'open';
alter table messages enable row level security;
