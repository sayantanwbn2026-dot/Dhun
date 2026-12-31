-- What buyers say about a plan that arrived. One for each order, and only its buyer can write it.
-- A review that was taken down keeps its stars in the average.
create table reviews (
  id int generated always as identity primary key,
  order_id int not null unique references orders(id) on delete cascade,
  plan_id text not null,
  stars smallint not null check (stars between 1 and 5),
  text text not null default '',
  name text not null default '',
  -- Written about a practice order. Never shown by a real shop.
  practice boolean not null,
  hidden text check (hidden in ('abuse','private','offtopic')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_new on reviews (created_at desc);
alter table reviews enable row level security;
-- A page for someone else, as JSON: two names, a note and the key to it. Empty when the order isn't a gift.
alter table orders add column gift text;
