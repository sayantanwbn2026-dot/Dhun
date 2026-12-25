-- Codes and links that go out by themselves the moment an order is paid. Sealed like a delivery. A used one keeps only
-- its fingerprint, so the same code can't be added a second time.
create table stock (
  id int generated always as identity primary key,
  plan_id text not null,
  method text not null check (method in ('code','link')),
  fingerprint text not null unique,
  secret_encrypted text,
  added_at timestamptz not null default now(),
  used_at timestamptz,
  order_id int references orders(id) on delete set null
);
create index stock_waiting on stock (plan_id, method, id) where used_at is null;
alter table stock enable row level security;
-- The same for a code that a person sends.
alter table deliveries add column fingerprint text unique;

-- People the main account lets help with orders. DESK_STAFF still counts too.
create table staff (email text primary key, added_at timestamptz not null default now());
alter table staff enable row level security;

-- What the numbers on the dashboard look for.
create index orders_paid on orders (paid_at) where paid_at is not null;
create index orders_ends on orders (ends_at) where ends_at is not null;
create index orders_buyer on orders (lower(email));
create index events_disputed on events (order_id) where type = 'disputed';
create index desk_log_order on desk_log (order_id);
create index outbox_order on outbox (order_id);
