-- Accounts. Runs on the Supabase project "dhun", where auth.users lives.
-- The shop's own tables are in /migrations and are applied by the server.
--
-- The rules, all enforced here and not only in the website:
--   1. Only Google accounts exist.
--   2. A person reads and changes their own rows, and nobody else's.
--   3. The owner reads every profile and can block one. Who the owner is lives
--      in a schema the API can't reach.
--   4. Email and the blocked flag can't be changed by the person themselves.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table private.owners (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table private.owners enable row level security;
revoke all on private.owners from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text check (char_length(btrim(name)) between 2 and 80),
  country text check (country ~ '^[A-Z]{2}$'),
  city text check (char_length(btrim(city)) between 1 and 80),
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  blocked boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_created on public.profiles (created_at desc);

create table public.beats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  recipe text not null check (char_length(recipe) between 40 and 1500 and recipe ~ '^[A-Za-z0-9_-]+$'),
  created_at timestamptz not null default now()
);
create index beats_mine on public.beats (user_id, created_at desc);

-- ---------- who is asking ----------

create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.identities i
    join private.owners o on o.email = lower(i.identity_data ->> 'email')
    where i.user_id = (select auth.uid()) and i.provider = 'google'
      and coalesce((i.identity_data ->> 'email_verified')::boolean, false)
  );
$$;
-- Finished signing up, and not blocked.
create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.completed_at is not null and not p.blocked);
$$;
revoke all on function private.is_owner(), private.is_member() from public, anon;
grant execute on function private.is_owner(), private.is_member() to authenticated;

-- ---------- triggers ----------

create function private.google_only() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') <> 'google' or new.email is null then
    raise exception 'Accounts are made with Google only';
  end if;
  return new;
end $$;
create trigger google_only before insert on auth.users for each row execute function private.google_only();

create function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, lower(new.email))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
create trigger new_user after insert or update of email on auth.users for each row execute function private.new_user();

create function private.touch_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.name := btrim(new.name); new.city := btrim(new.city); new.updated_at := now();
  if new.name is not null and new.country is not null and new.city is not null and new.phone is not null
    then new.completed_at := coalesce(old.completed_at, now());
    else new.completed_at := null;
  end if;
  return new;
end $$;
create trigger touch_profile before update on public.profiles for each row execute function private.touch_profile();

create function private.beat_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 1));
  if (select count(*) from public.beats where user_id = new.user_id) >= 100 then raise exception 'beat_limit'; end if;
  return new;
end $$;
create trigger beat_limit before insert on public.beats for each row execute function private.beat_limit();
revoke all on function private.google_only(), private.new_user(), private.touch_profile(), private.beat_limit() from public, anon, authenticated;

-- ---------- access ----------

alter table public.profiles enable row level security;
alter table public.beats enable row level security;
revoke all on public.profiles, public.beats from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, country, city, phone) on public.profiles to authenticated;
grant select, delete on public.beats to authenticated;
grant insert (name, recipe) on public.beats to authenticated;

create policy "read your own profile, or all as owner" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_owner()));
create policy "change your own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid()) and not blocked) with check (id = (select auth.uid()) and not blocked);
create policy "read your own beats" on public.beats for select to authenticated using (user_id = (select auth.uid()));
create policy "delete your own beats" on public.beats for delete to authenticated using (user_id = (select auth.uid()));
create policy "save beats once signed up" on public.beats for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_member()));

-- ---------- what the website calls ----------

-- One round trip for "who am I".
create function public.me() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(p) || jsonb_build_object('owner', private.is_owner()) from public.profiles p where p.id = (select auth.uid());
$$;
-- The owner's customer list. Row level security decides what comes back.
create function public.people(find text default '') returns setof public.profiles
language sql stable security invoker set search_path = '' as $$
  select * from public.profiles p
  where private.is_owner() and (btrim(find) = '' or strpos(lower(concat_ws(' ', p.name, p.email, p.phone, p.city)), lower(btrim(find))) > 0)
  order by p.created_at desc limit 200;
$$;
create function public.set_blocked(person uuid, on_ boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
  if person = (select auth.uid()) then raise exception 'not_yourself' using errcode = '42501'; end if;
  update public.profiles set blocked = on_ where id = person;
  if not found then return false; end if;
  if on_ then delete from auth.sessions where user_id = person; end if;
  return true;
end $$;
-- Removes the account and everything tied to it here. Orders are kept by the shop, without the link.
create function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = (select auth.uid()) and blocked) then raise exception 'blocked' using errcode = '42501'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;
revoke all on function public.me(), public.people(text), public.set_blocked(uuid, boolean), public.delete_me() from public, anon;
grant execute on function public.me(), public.people(text), public.set_blocked(uuid, boolean), public.delete_me() to authenticated;
