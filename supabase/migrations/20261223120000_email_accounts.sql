-- Accounts can now also be made with an email address and a password.
--
-- An address counts only once its owner has confirmed it. Until then there is no
-- profile, so nothing on the site treats that person as someone. This matters
-- because an account sees the orders made with its address.
-- The owner's powers still need the owner's own Google sign-in (private.is_owner).

create function private.known_ways() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') not in ('google', 'email') or coalesce(new.email, '') = '' then
    raise exception 'Accounts are made with Google or an email address only';
  end if;
  return new;
end $$;
drop trigger google_only on auth.users;
drop function private.google_only();
create trigger known_ways before insert on auth.users for each row execute function private.known_ways();

create or replace function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null then return new; end if;
  insert into public.profiles (id, email) values (new.id, lower(new.email))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
drop trigger new_user on auth.users;
create trigger new_user after insert or update of email, email_confirmed_at on auth.users for each row execute function private.new_user();

revoke all on function private.known_ways(), private.new_user() from public, anon, authenticated;
