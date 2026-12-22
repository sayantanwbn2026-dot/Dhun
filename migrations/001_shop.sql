-- Orders and everything around them. Only the server reads or writes these
-- tables. Row level security is on and has no policies, so any other role that
-- can reach the database sees nothing.
create table orders (
  id int generated always as identity primary key,
  public_id text not null unique,
  token_hash text not null,
  plan_id text not null,
  months int not null,
  currency text not null,
  amount int not null check (amount > 0),
  email text not null,
  country text,
  status text not null default 'pending'
    check (status in ('pending','paid','failed','expired','preparing','delivered','refunded','disputed')),
  session_key text not null unique,
  provider text not null,
  provider_payment_id text unique,
  attempt int not null default 1,
  declines int not null default 0,
  fail_reason text,
  hold_reason text,
  pay_label text,
  account_email text,
  email_fixed boolean not null default false,
  reminders boolean not null default true,
  created_at timestamptz not null default now(),
  tried_at timestamptz not null default now(),
  paid_at timestamptz,
  preparing_at timestamptz,
  delivered_at timestamptz,
  refunded_at timestamptz,
  promise_at timestamptz,
  ends_at timestamptz
);
create index orders_queue on orders (status, promise_at);
create index orders_email on orders (email);

create table events (
  id int generated always as identity primary key,
  provider_event_id text not null unique,
  type text not null,
  payment_id text not null,
  order_id int references orders(id) on delete cascade,
  payload jsonb not null,
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
create index events_waiting on events (payment_id) where processed_at is null;

create table deliveries (
  id int generated always as identity primary key,
  order_id int not null unique references orders(id) on delete cascade,
  method text not null,
  secret_encrypted text,
  delivered_by text not null,
  created_at timestamptz not null default now()
);

create table refunds (
  id int generated always as identity primary key,
  order_id int not null references orders(id) on delete cascade,
  amount int not null,
  reason text not null,
  note text,
  status text not null default 'requested' check (status in ('requested','sent','declined')),
  created_at timestamptz not null default now()
);
create unique index refunds_one_open on refunds (order_id) where status = 'requested';

create table outbox (
  id int generated always as identity primary key,
  kind text not null,
  order_id int references orders(id) on delete cascade,
  payload jsonb not null default '{}',
  once text unique,
  attempts int not null default 0,
  next_try_at timestamptz default now(),
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
create index outbox_due on outbox (next_try_at) where sent_at is null;

create table desk_log (
  id int generated always as identity primary key,
  who text not null,
  action text not null,
  order_id int references orders(id) on delete set null,
  at timestamptz not null default now()
);
create table waiting (email text primary key, created_at timestamptz not null default now());
create table limits (key text primary key, hits int not null, until timestamptz not null);
create table measures (
  id int generated always as identity primary key,
  name text not null, plan text, method text, device text, country text, reason text, seconds int,
  at timestamptz not null default now()
);
create index measures_at on measures (at, name);

-- The pretend payment company used in test mode.
create table mock_payments (
  id text primary key,
  key text not null unique,
  amount int not null,
  currency text not null,
  status text not null default 'open',
  challenge boolean not null default false,
  reason text,
  label text,
  created_at timestamptz not null default now()
);

alter table orders enable row level security;
alter table events enable row level security;
alter table deliveries enable row level security;
alter table refunds enable row level security;
alter table outbox enable row level security;
alter table desk_log enable row level security;
alter table waiting enable row level security;
alter table limits enable row level security;
alter table measures enable row level security;
alter table mock_payments enable row level security;
