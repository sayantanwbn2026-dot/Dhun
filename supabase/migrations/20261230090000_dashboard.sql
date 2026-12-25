-- What the main account keeps for running the shop: answers it uses often, and what the plans cost it.
-- Nobody else can read or change these, and the tables stay out of reach of the public API.

create table private.main_kept (
  name text primary key check (name in ('replies', 'costs')),
  body jsonb not null check (octet_length(body::text) <= 60000),
  updated_at timestamptz not null default now()
);
alter table private.main_kept enable row level security;
revoke all on private.main_kept from public, anon, authenticated;

create function public.main_kept() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_owner();
  return (select coalesce(jsonb_object_agg(k.name, k.body), '{}') from private.main_kept k);
end $$;

create function public.main_keep(name_ text, body_ jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_owner();
  insert into private.main_kept (name, body) values (name_, body_)
  on conflict (name) do update set body = excluded.body, updated_at = now();
  return true;
end $$;

revoke all on function public.main_kept(), public.main_keep(text, jsonb) from public, anon;
grant execute on function public.main_kept(), public.main_keep(text, jsonb) to authenticated;
