-- More than one person can run the shop.
--
--   1. There is one main account, as before: made by hand in the Supabase dashboard. Nobody can remove it from the website.
--   2. The main account names other email addresses, at /admin under Admins. Whoever signs in with one of them, once the
--      address is confirmed, can do what the main account can: the site, orders, customers and chats.
--   3. Only the main account adds and removes them. An admin can't add another, and can't touch the main account.
--   4. Taking an address off works at once, and signs that person out everywhere.

alter table private.editors add column main boolean not null default true;
drop index private.one_editor;
create unique index one_main on private.editors (main) where main;

create table private.admins (
  email text primary key check (email = lower(email) and char_length(email) <= 254 and email ~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$'),
  user_id uuid unique references auth.users (id) on delete set null,
  added_at timestamptz not null default now()
);
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

create function private.is_main() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.editors where user_id = (select auth.uid()) and main);
$$;
revoke all on function private.is_main() from public, anon;
grant execute on function private.is_main() to authenticated;

create or replace function public.me() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(p) || jsonb_build_object('owner', private.is_owner(), 'main', private.is_main()) from public.profiles p where p.id = (select auth.uid());
$$;

-- A confirmed address that has been named gets in, whether the account is made before or after.
create or replace function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null then return new; end if;
  insert into public.profiles (id, email) values (new.id, lower(new.email))
  on conflict (id) do update set email = excluded.email;
  update private.admins set user_id = new.id where email = lower(new.email) and user_id is null and not exists (select 1 from private.editors e where e.user_id = new.id);
  if found then insert into private.editors (user_id, main) values (new.id, false); end if;
  return new;
end $$;

-- The place of the main account is free only when no main account is left, however many admins there are.
create or replace function public.cms_enter() returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); u auth.users;
begin
  if me is null then return 'out'; end if;
  if exists (select 1 from private.editors where user_id = me) then return 'in'; end if;
  if exists (select 1 from private.editors where main) then return 'taken'; end if;
  select * into u from auth.users where id = me;
  -- The dashboard confirms an account as it makes it and writes no email. The website always writes one first.
  if u.id is null or coalesce(u.raw_app_meta_data ->> 'provider', '') <> 'email' or coalesce(u.encrypted_password, '') = ''
    or coalesce(u.is_anonymous, false) or coalesce(u.is_sso_user, false)
    or exists (select 1 from auth.identities i where i.user_id = me and i.provider <> 'email')
    or u.confirmation_sent_at is not null or u.email_change_sent_at is not null or u.email_confirmed_at is null or u.email_confirmed_at > u.created_at + interval '10 seconds'
  then return 'website'; end if;
  insert into private.editors (user_id, main) values (me, true) on conflict do nothing;
  return case when exists (select 1 from private.editors where user_id = me) then 'in' else 'taken' end;
end $$;

-- ---------- what /admin calls ----------

create function public.admins() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_owner();
  return jsonb_build_object('main', private.is_main(), 'list', (
    select coalesce(jsonb_agg(to_jsonb(x) - 'added' order by x.main desc, x.added, x.email), '[]') from (
      select lower(u.email) as email, true as main, true as joined, u.last_sign_in_at as last, e.created_at as added from private.editors e join auth.users u on u.id = e.user_id where e.main
      union all
      select a.email, false, a.user_id is not null, u.last_sign_in_at, a.added_at from private.admins a left join auth.users u on u.id = a.user_id) x));
end $$;

create function public.admin_add(address text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare a text := lower(btrim(coalesce(address, ''))); person uuid;
begin
  if not private.is_main() then raise exception 'admin_main' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('admins', 7));
  if char_length(a) > 254 or a !~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$' then raise exception 'admin_email'; end if;
  if exists (select 1 from private.admins where email = a) or exists (select 1 from private.editors e join auth.users u on u.id = e.user_id where lower(u.email) = a) then raise exception 'admin_known'; end if;
  if (select count(*) from private.admins) >= 20 then raise exception 'admin_full'; end if;
  if exists (select 1 from public.profiles p where p.email = a and p.blocked) then raise exception 'admin_blocked'; end if;
  -- An account nobody has confirmed may have been started by someone else, with a password they know.
  delete from auth.users where lower(email) = a and email_confirmed_at is null;
  select id into person from auth.users where lower(email) = a and email_confirmed_at is not null;
  insert into private.admins (email, user_id) values (a, person);
  if person is not null then insert into private.editors (user_id, main) values (person, false); end if;
  return person is not null;
end $$;

create function public.admin_remove(address text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare person uuid;
begin
  if not private.is_main() then raise exception 'admin_main' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('admins', 7));
  delete from private.admins where email = lower(btrim(coalesce(address, ''))) returning user_id into person;
  if not found then return false; end if;
  if person is not null then
    delete from private.editors where user_id = person and not main;
    delete from auth.sessions where user_id = person;
  end if;
  return true;
end $$;
revoke all on function public.admins(), public.admin_add(text), public.admin_remove(text) from public, anon;
grant execute on function public.admins(), public.admin_add(text), public.admin_remove(text) to authenticated;
