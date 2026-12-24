-- The main account, its customers, and the chat on the website.
--
-- The rules, all enforced here and not only in the website:
--   1. The main account is the one account that signs in at /admin. It runs the
--      whole shop. Nothing else gives anyone these powers any more.
--   2. The main account is not a customer. It is in no customer list, can't be
--      blocked or deleted from the website, and can't write to itself.
--   3. A visitor reads and writes one chat: their account's, or the one their own
--      browser holds the secret to. Only the secret's hash is kept.
--   4. The tables below can't be reached through the API at all. Every read and
--      write goes through one of the functions at the end.

create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_editor(); $$;
drop table private.owners;

create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_editor() or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.completed_at is not null and not p.blocked);
$$;

create function private.need_owner() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
end $$;

-- ---------- tables ----------

-- What the main account writes down about a customer. The customer never sees it.
create table private.customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 4000),
  labels text[] not null default '{}' check (cardinality(labels) <= 8),
  updated_at timestamptz not null default now()
);

create table private.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete cascade,
  key_hash text unique check (key_hash ~ '^[0-9a-f]{64}$'),
  email text check (char_length(email) <= 254), -- what a guest typed. Nobody has checked that it is theirs
  page text check (char_length(page) <= 80),
  done boolean not null default false,
  seen_us timestamptz,
  seen_them timestamptz,
  last_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (num_nonnulls(user_id, key_hash) = 1)
);
create index chats_last on private.chats (last_at desc);
create table private.chat_messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references private.chats (id) on delete cascade,
  us boolean not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  at timestamptz not null default now()
);
create index chat_messages_of on private.chat_messages (chat_id, id desc);
-- How many new chats came from one network address. Hashed, and gone after an hour.
create table private.chat_hits (who text primary key, hits integer not null, until timestamptz not null);

alter table private.customers enable row level security;
alter table private.chats enable row level security;
alter table private.chat_messages enable row level security;
alter table private.chat_hits enable row level security;
revoke all on private.customers, private.chats, private.chat_messages, private.chat_hits from public, anon, authenticated;

-- ---------- the visitor's side ----------

create function private.chat_key(secret text) returns text
language sql immutable set search_path = '' as $$
  select case when secret ~ '^[A-Za-z0-9_-]{43}$' then encode(sha256(convert_to(secret, 'UTF8')), 'hex') end;
$$;

-- The chat of whoever is asking. What someone wrote before signing in goes along into their account's chat.
create function private.my_chat(secret text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); mine uuid; guest uuid;
begin
  if secret is not null then select c.id into guest from private.chats c where c.key_hash = private.chat_key(secret) for update; end if;
  if me is null then return guest; end if;
  if private.is_editor() or not exists (select 1 from public.profiles p where p.id = me and not p.blocked) then return null; end if;
  select c.id into mine from private.chats c where c.user_id = me;
  if guest is null then return mine; end if;
  if mine is null then
    update private.chats set user_id = me, key_hash = null, email = null where id = guest;
    return guest;
  end if;
  update private.chat_messages set chat_id = mine where chat_id = guest;
  update private.chats m set last_at = greatest(m.last_at, g.last_at), done = m.done and g.done, seen_us = least(coalesce(m.seen_us, '-infinity'), coalesce(g.seen_us, '-infinity')) from private.chats g where m.id = mine and g.id = guest;
  delete from private.chats where id = guest;
  return mine;
end $$;

-- `looking`: the chat is open on their screen, so what we wrote counts as read.
create function public.chat_read(secret text default null, since bigint default 0, looking boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare chat uuid := private.my_chat(secret); c private.chats;
begin
  if chat is null then return null; end if;
  select * into c from private.chats where id = chat;
  if looking and (c.seen_them is null or c.seen_them < c.last_at or c.seen_them < now() - interval '20 seconds') then update private.chats set seen_them = now() where id = chat; end if;
  return jsonb_build_object(
    'email', c.email, 'account', c.user_id is not null,
    'unread', (select count(*) from private.chat_messages m where m.chat_id = chat and m.us and m.at > coalesce(c.seen_them, '-infinity')),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'us', x.us, 'text', x.body, 'at', x.at) order by x.id), '[]')
      from (select * from private.chat_messages m where m.chat_id = chat and m.id > since order by m.id desc limit 200) x));
end $$;

create function public.chat_say(words text, secret text default null, from_page text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); chat uuid; n integer; made private.chat_messages; address text; waiting boolean;
begin
  if me is null and coalesce(private.chat_key(secret), '') = '' then raise exception 'chat_key'; end if;
  if me is not null and private.is_editor() then raise exception 'chat_main'; end if;
  if me is not null and not exists (select 1 from public.profiles p where p.id = me and not p.blocked) then raise exception 'blocked' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(words, ''))) not between 1 and 2000 then raise exception 'chat_size'; end if;
  chat := private.my_chat(secret);
  if chat is null then
    -- A year after the last message. A guest nobody answered, after ninety days.
    delete from private.chats c where c.last_at < now() - interval '365 days' or (c.key_hash is not null and c.last_at < now() - interval '90 days' and not exists (select 1 from private.chat_messages m where m.chat_id = c.id and m.us));
    if me is null then
      -- Our own website, and anyone who goes around it, can start only so many.
      delete from private.chat_hits where until < now();
      address := coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip', 'none');
      insert into private.chat_hits as h (who, hits, until) values (encode(sha256(convert_to(address, 'UTF8')), 'hex'), 1, now() + interval '1 hour')
        on conflict (who) do update set hits = h.hits + 1 returning h.hits into n;
      if n > 120 or (select count(*) from private.chats c where c.key_hash is not null and c.created_at > now() - interval '1 hour') >= 400
        or (select count(*) from private.chats c where c.key_hash is not null and not exists (select 1 from private.chat_messages m where m.chat_id = c.id and m.us)) >= 3000 then raise exception 'chat_busy'; end if;
      insert into private.chats (key_hash, page) values (private.chat_key(secret), left(from_page, 80)) on conflict (key_hash) do update set last_at = now() returning id into chat;
    else
      insert into private.chats (user_id, page) values (me, left(from_page, 80)) on conflict (user_id) do update set last_at = now() returning id into chat;
    end if;
  end if;
  perform 1 from private.chats c where c.id = chat for update;
  if (select count(*) from private.chat_messages m where m.chat_id = chat and not m.us and m.at > now() - interval '10 minutes') >= 20 then raise exception 'chat_slow'; end if;
  -- Until someone has answered, thirty messages are enough to say it, and ten without an account.
  if (select count(*) from private.chat_messages m where m.chat_id = chat and m.id > coalesce((select max(a.id) from private.chat_messages a where a.chat_id = chat and a.us), 0)) >= (case when me is null then 10 else 30 end) then raise exception 'chat_wait'; end if;
  waiting := exists (select 1 from private.chat_messages m where m.chat_id = chat and not m.us and m.id > coalesce((select max(a.id) from private.chat_messages a where a.chat_id = chat and a.us), 0));
  insert into private.chat_messages (chat_id, us, body) values (chat, false, btrim(words)) returning * into made;
  update private.chats set last_at = now(), done = false, seen_them = now() where id = chat;
  delete from private.chat_messages where chat_id = chat and id not in (select m.id from private.chat_messages m where m.chat_id = chat order by m.id desc limit 1000);
  return jsonb_build_object('id', made.id, 'us', false, 'text', made.body, 'at', made.at, 'first', not waiting);
end $$;

-- Where a guest wants the answer to go as well.
create function public.chat_email(address text, secret text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare chat uuid := private.my_chat(secret);
begin
  if chat is null or (select auth.uid()) is not null then return false; end if;
  if address <> '' and (char_length(address) > 254 or address !~ '^[^[:space:]@<>",;]+@[^[:space:]@<>",;]+[.][^[:space:]@<>",;]{2,}$') then raise exception 'chat_email'; end if;
  update private.chats set email = nullif(address, '') where id = chat;
  return true;
end $$;

-- ---------- the main account's side: chats ----------

create function public.chats(find text default '', show_ text default 'open') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_owner();
  return (
    with every as (
      select c.id, c.user_id as person, p.name, coalesce(p.email, c.email) as email, c.user_id is null as guest, c.page, c.done, c.last_at, m.body as last, coalesce(m.us, false) as last_us,
        (select count(*) from private.chat_messages x where x.chat_id = c.id and not x.us and x.at > coalesce(c.seen_us, '-infinity')) as unread
      from private.chats c left join public.profiles p on p.id = c.user_id
      left join lateral (select x.body, x.us from private.chat_messages x where x.chat_id = c.id order by x.id desc limit 1) m on true
    ), found as (
      select * from every e where
        case when btrim(find) <> '' then strpos(lower(concat_ws(' ', e.name, e.email)), lower(btrim(find))) > 0 or exists (select 1 from private.chat_messages x where x.chat_id = e.id and strpos(lower(x.body), lower(btrim(find))) > 0)
          when show_ = 'done' then e.done when show_ = 'all' then true else not e.done end
    )
    select jsonb_build_object(
      'open', (select count(*) from every where not done), 'unread', (select count(*) from every where unread > 0),
      'chats', (select coalesce(jsonb_agg(to_jsonb(x) - 'last' || jsonb_build_object('last', left(x.last, 160)) order by x.last_at desc), '[]') from (select * from found order by last_at desc limit 200) x)));
end $$;

create function public.chat_count() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_owner();
  return (select count(*) from private.chats c where exists (select 1 from private.chat_messages m where m.chat_id = c.id and not m.us and m.at > coalesce(c.seen_us, '-infinity')));
end $$;

create function public.chat_open(chat uuid, since bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.chats;
begin
  perform private.need_owner();
  select * into c from private.chats where id = chat;
  if c.id is null then return null; end if;
  if c.seen_us is null or c.seen_us < c.last_at then update private.chats set seen_us = now() where id = chat; end if;
  return jsonb_build_object('id', c.id, 'person', c.user_id, 'name', (select p.name from public.profiles p where p.id = c.user_id), 'blocked', coalesce((select p.blocked from public.profiles p where p.id = c.user_id), false),
    'email', coalesce((select p.email from public.profiles p where p.id = c.user_id), c.email), 'guest', c.user_id is null, 'page', c.page, 'done', c.done, 'seen', c.seen_them, 'since', c.created_at,
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'us', x.us, 'text', x.body, 'at', x.at) order by x.id), '[]')
      from (select * from private.chat_messages m where m.chat_id = chat and m.id > since order by m.id desc limit 500) x));
end $$;

-- `tell`: where the answer should also go, when they aren't looking at the chat right now.
create function public.chat_answer(chat uuid, words text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.chats; made private.chat_messages;
begin
  perform private.need_owner();
  select * into c from private.chats where id = chat for update;
  if c.id is null then return null; end if;
  if char_length(btrim(coalesce(words, ''))) not between 1 and 2000 then raise exception 'chat_size'; end if;
  insert into private.chat_messages (chat_id, us, body) values (chat, true, btrim(words)) returning * into made;
  update private.chats set last_at = now(), seen_us = now(), done = false where id = chat;
  return jsonb_build_object('id', made.id, 'us', true, 'text', made.body, 'at', made.at,
    'tell', case when c.seen_them is null or c.seen_them < now() - interval '1 minute' then coalesce((select p.email from public.profiles p where p.id = c.user_id and not p.blocked), c.email) end);
end $$;

-- Writing to a customer first.
create function public.chat_with(person uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare chat uuid;
begin
  perform private.need_owner();
  if exists (select 1 from private.editors e where e.user_id = person) or not exists (select 1 from public.profiles p where p.id = person) then return null; end if;
  insert into private.chats (user_id, seen_us) values (person, now()) on conflict (user_id) do nothing;
  select c.id into chat from private.chats c where c.user_id = person;
  return chat;
end $$;

create function public.chat_close(chat uuid, done_ boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_owner();
  update private.chats set done = done_, seen_us = now() where id = chat;
  return found;
end $$;
create function public.chat_delete(chat uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_owner();
  delete from private.chats where id = chat;
  return found;
end $$;

-- ---------- the main account's side: customers ----------

drop function public.people(text);
create function public.customers(find text default '', show_ text default 'all', label text default '', skip_ integer default 0, take_ integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_owner();
  return (
    with every as (
      select p.id, p.name, p.email, p.phone, p.city, p.country, p.blocked, p.completed_at is not null as complete, p.created_at, u.last_sign_in_at as last_in, coalesce(c.labels, '{}') as labels, coalesce(c.note, '') as note
      from public.profiles p join auth.users u on u.id = p.id left join private.customers c on c.user_id = p.id
      where not exists (select 1 from private.editors e where e.user_id = p.id)
    ), found as (
      select * from every e where (btrim(find) = '' or strpos(lower(concat_ws(' ', e.name, e.email, e.phone, e.city, e.note, array_to_string(e.labels, ' '))), lower(btrim(find))) > 0)
        and (label = '' or label = any (e.labels))
        and case show_ when 'new' then e.created_at > now() - interval '30 days' when 'unfinished' then not e.complete when 'blocked' then e.blocked else true end
    )
    select jsonb_build_object(
      'total', (select count(*) from found),
      'counts', (select jsonb_build_object('all', count(*), 'new', count(*) filter (where created_at > now() - interval '30 days'), 'unfinished', count(*) filter (where not complete), 'blocked', count(*) filter (where blocked)) from every),
      'labels', (select coalesce(jsonb_agg(distinct l order by l), '[]') from every e, unnest(e.labels) l),
      'people', (select coalesce(jsonb_agg(to_jsonb(x) - 'note' || jsonb_build_object('noted', x.note <> '') order by x.created_at desc, x.id), '[]')
        from (select * from found order by created_at desc, id limit least(greatest(take_, 1), 1000) offset greatest(skip_, 0)) x)));
end $$;

create function public.customer(person uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_owner();
  return (
    select jsonb_build_object('id', p.id, 'name', p.name, 'email', p.email, 'phone', p.phone, 'city', p.city, 'country', p.country, 'blocked', p.blocked, 'complete', p.completed_at is not null, 'created_at', p.created_at,
      'last_in', u.last_sign_in_at, 'note', coalesce(c.note, ''), 'labels', to_jsonb(coalesce(c.labels, '{}')),
      'ways', (select coalesce(jsonb_agg(distinct i.provider), '[]') from auth.identities i where i.user_id = p.id),
      'signed_in', (select count(*) from auth.sessions s where s.user_id = p.id), 'pieces', (select count(*) from public.beats b where b.user_id = p.id),
      'chat', (select h.id from private.chats h where h.user_id = p.id))
    from public.profiles p join auth.users u on u.id = p.id left join private.customers c on c.user_id = p.id
    where p.id = person and not exists (select 1 from private.editors e where e.user_id = p.id));
end $$;

create function public.customer_save(person uuid, note_ text, labels_ text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare tidy text[];
begin
  perform private.need_owner();
  if exists (select 1 from private.editors e where e.user_id = person) or not exists (select 1 from public.profiles p where p.id = person) then return false; end if;
  select coalesce(array_agg(distinct btrim(l)), '{}') into tidy from unnest(coalesce(labels_, '{}')) l where btrim(l) <> '';
  if exists (select 1 from unnest(tidy) l where char_length(l) > 24) then raise exception 'label_size'; end if;
  insert into private.customers (user_id, note, labels) values (person, coalesce(note_, ''), tidy)
  on conflict (user_id) do update set note = excluded.note, labels = excluded.labels, updated_at = now();
  return true;
end $$;

-- Ends every sign-in a customer has, on all their devices.
create function public.customer_out(person uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_owner();
  if exists (select 1 from private.editors e where e.user_id = person) then return false; end if;
  delete from auth.sessions where user_id = person;
  return exists (select 1 from public.profiles p where p.id = person);
end $$;

-- Takes away the account with its details, pieces, chat and notes. The shop's record of paid orders stays.
create function public.customer_delete(person uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_owner();
  if exists (select 1 from private.editors e where e.user_id = person) then return false; end if;
  delete from auth.users where id = person;
  return found;
end $$;

create or replace function public.set_blocked(person uuid, on_ boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_owner();
  if exists (select 1 from private.editors e where e.user_id = person) then raise exception 'not_yourself' using errcode = '42501'; end if;
  update public.profiles set blocked = on_ where id = person;
  if not found then return false; end if;
  if on_ then delete from auth.sessions where user_id = person; end if;
  return true;
end $$;
-- Deleting the main account frees its place, so that is only possible in the Supabase dashboard.
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if private.is_editor() then raise exception 'not_main' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = (select auth.uid()) and blocked) then raise exception 'blocked' using errcode = '42501'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;

-- ---------- who may call what ----------

revoke all on function private.need_owner(), private.chat_key(text), private.my_chat(text) from public, anon, authenticated;
revoke all on function public.chat_read(text, bigint, boolean), public.chat_say(text, text, text), public.chat_email(text, text) from public;
grant execute on function public.chat_read(text, bigint, boolean), public.chat_say(text, text, text), public.chat_email(text, text) to anon, authenticated;
revoke all on function public.chats(text, text), public.chat_count(), public.chat_open(uuid, bigint), public.chat_answer(uuid, text), public.chat_with(uuid), public.chat_close(uuid, boolean), public.chat_delete(uuid),
  public.customers(text, text, text, integer, integer), public.customer(uuid), public.customer_save(uuid, text, text[]), public.customer_out(uuid), public.customer_delete(uuid) from public, anon;
grant execute on function public.chats(text, text), public.chat_count(), public.chat_open(uuid, bigint), public.chat_answer(uuid, text), public.chat_with(uuid), public.chat_close(uuid, boolean), public.chat_delete(uuid),
  public.customers(text, text, text, integer, integer), public.customer(uuid), public.customer_save(uuid, text, text[]), public.customer_out(uuid), public.customer_delete(uuid) to authenticated;
