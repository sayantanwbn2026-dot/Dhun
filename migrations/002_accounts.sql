-- An order made while signed in remembers whose it is. Guests can still buy.
alter table orders add column user_id uuid;
create index orders_user on orders (user_id) where user_id is not null;
-- When the shop shares a database with a public API, its own bookkeeping stays private too.
alter table migrations enable row level security;
