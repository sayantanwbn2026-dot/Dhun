-- The site's content, edited at /admin.
--
-- The rules, all enforced here and not only in the website:
--   1. Anyone reads what is live. Only the editor reads drafts and old versions.
--   2. There is one editor. It is the first account made by hand in the Supabase
--      dashboard (Authentication, Users, Add user) that signs in at /admin.
--      An account made on the website can never become the editor.
--   3. Deleting that account in the dashboard frees the place for another.
--   4. A save that would write over someone else's newer save is refused.

create table private.editors (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index one_editor on private.editors ((true));
alter table private.editors enable row level security;
revoke all on private.editors from public, anon, authenticated;

create function private.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.editors where user_id = (select auth.uid()));
$$;
revoke all on function private.is_editor() from public, anon;
grant execute on function private.is_editor() to authenticated;

-- ---------- content ----------

create domain public.cms_name as text check (value ~ '^(site|shop|countries|design|words|page:[a-z0-9]([a-z0-9-]{0,58}[a-z0-9])?)$');
create table public.cms_live (
  id public.cms_name primary key,
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 400000),
  published_at timestamptz not null default now()
);
create sequence public.cms_rev;
-- A draft exists only while it differs from what is live.
create table public.cms_drafts (
  id public.cms_name primary key,
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 400000),
  rev bigint not null default nextval('public.cms_rev'),
  updated_at timestamptz not null default now()
);
create table public.cms_history (
  n bigint generated always as identity primary key,
  id public.cms_name not null,
  body jsonb not null,
  at timestamptz not null default now()
);
create index cms_history_of on public.cms_history (id, n desc);

alter table public.cms_live enable row level security;
alter table public.cms_drafts enable row level security;
alter table public.cms_history enable row level security;
revoke all on public.cms_live, public.cms_drafts, public.cms_history from public, anon, authenticated;
revoke all on sequence public.cms_rev from public, anon, authenticated;
grant select on public.cms_live to anon, authenticated;
grant insert, update, delete on public.cms_live to authenticated;
grant select, insert, update, delete on public.cms_drafts to authenticated;
grant select, insert, delete on public.cms_history to authenticated;
grant usage on sequence public.cms_rev to authenticated;

create policy "everyone reads what is live" on public.cms_live for select to anon, authenticated using (true);
create policy "the editor adds what is live" on public.cms_live for insert to authenticated with check ((select private.is_editor()));
create policy "the editor changes what is live" on public.cms_live for update to authenticated using ((select private.is_editor())) with check ((select private.is_editor()));
create policy "the editor removes what is live" on public.cms_live for delete to authenticated using ((select private.is_editor()));
create policy "drafts are the editor's" on public.cms_drafts for all to authenticated using ((select private.is_editor())) with check ((select private.is_editor()));
create policy "the editor reads old versions" on public.cms_history for select to authenticated using ((select private.is_editor()));
create policy "the editor keeps old versions" on public.cms_history for insert to authenticated with check ((select private.is_editor()));
create policy "the editor clears old versions" on public.cms_history for delete to authenticated using ((select private.is_editor()));

-- ---------- what /admin calls ----------

-- "in": this account is the editor. "taken": someone else is. "website": made on the site, so never.
create function public.cms_enter() returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); u auth.users;
begin
  if me is null then return 'out'; end if;
  if exists (select 1 from private.editors where user_id = me) then return 'in'; end if;
  if exists (select 1 from private.editors) then return 'taken'; end if;
  select * into u from auth.users where id = me;
  -- The dashboard confirms an account as it makes it and writes no email. The website always writes one first.
  if u.id is null or coalesce(u.raw_app_meta_data ->> 'provider', '') <> 'email' or coalesce(u.encrypted_password, '') = ''
    or coalesce(u.is_anonymous, false) or coalesce(u.is_sso_user, false)
    or exists (select 1 from auth.identities i where i.user_id = me and i.provider <> 'email')
    or u.confirmation_sent_at is not null or u.email_change_sent_at is not null or u.email_confirmed_at is null or u.email_confirmed_at > u.created_at + interval '10 seconds'
  then return 'website'; end if;
  insert into private.editors (user_id) values (me) on conflict do nothing;
  return case when exists (select 1 from private.editors where user_id = me) then 'in' else 'taken' end;
end $$;

-- `seen` is the draft this change was made on, 0 for none. Saving nothing throws the draft away.
create function public.cms_save(doc text, content jsonb, seen bigint) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare had bigint; now_ bigint;
begin
  if not private.is_editor() then raise exception 'not_editor' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('cms:' || doc, 7));
  select rev into had from public.cms_drafts where id = doc;
  if coalesce(had, 0) <> seen then raise exception 'cms_newer'; end if;
  if content is null then delete from public.cms_drafts where id = doc; return 0; end if;
  insert into public.cms_drafts (id, body) values (doc, content)
  on conflict (id) do update set body = excluded.body, rev = nextval('public.cms_rev'), updated_at = now()
  returning rev into now_;
  return now_;
end $$;

-- Puts the named drafts live, all or none, and keeps what was there before.
create function public.cms_publish(docs jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare d record; n_ integer := 0; got jsonb;
begin
  if not private.is_editor() then raise exception 'not_editor' using errcode = '42501'; end if;
  for d in select key as id, value::bigint as rev from jsonb_each_text(docs) order by key loop
    perform pg_advisory_xact_lock(hashtextextended('cms:' || d.id, 7));
    delete from public.cms_drafts where id = d.id and rev = d.rev returning body into got;
    if not found then raise exception 'cms_newer'; end if;
    insert into public.cms_history (id, body, at) select id, body, published_at from public.cms_live where id = d.id;
    insert into public.cms_live (id, body) values (d.id, got) on conflict (id) do update set body = excluded.body, published_at = now();
    delete from public.cms_history where id = d.id and n not in (select n from public.cms_history where id = d.id order by n desc limit 40);
    n_ := n_ + 1;
  end loop;
  return n_;
end $$;

-- Takes a page off the site. Its last version stays, so it can come back.
create function public.cms_remove(doc text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not private.is_editor() then raise exception 'not_editor' using errcode = '42501'; end if;
  if doc !~ '^page:' or doc in ('page:home', 'page:premium', 'page:side-b', 'page:privacy') then raise exception 'cms_fixed'; end if;
  insert into public.cms_history (id, body) select id, body from (select id, body from public.cms_drafts where id = doc union all select id, body from public.cms_live where id = doc) x limit 1;
  delete from public.cms_drafts where id = doc;
  delete from public.cms_live where id = doc;
end $$;

revoke all on function public.cms_enter(), public.cms_save(text, jsonb, bigint), public.cms_publish(jsonb), public.cms_remove(text) from public, anon;
grant execute on function public.cms_enter(), public.cms_save(text, jsonb, bigint), public.cms_publish(jsonb), public.cms_remove(text) to authenticated;

-- ---------- pictures ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site', 'site', true, 4500000, array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy "the editor lists site pictures" on storage.objects for select to authenticated using (bucket_id = 'site' and (select private.is_editor()));
create policy "the editor adds site pictures" on storage.objects for insert to authenticated with check (bucket_id = 'site' and (select private.is_editor()));
create policy "the editor deletes site pictures" on storage.objects for delete to authenticated using (bucket_id = 'site' and (select private.is_editor()));
