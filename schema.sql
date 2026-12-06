-- XxX Clan secure schema for Supabase
-- Run in Supabase SQL Editor AFTER creating the owner's account in Authentication.
-- Replace OWNER_AUTH_USER_UUID with the owner's auth.users UUID.
create extension if not exists pgcrypto;

create table if not exists public.site_settings (
  id boolean primary key default true check (id = true),
  owner_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
-- IMPORTANT: run this once with the owner's real UUID. Never expose an update/delete policy for this table.
insert into public.site_settings(id, owner_id)
values (true, 'OWNER_AUTH_USER_UUID')
on conflict (id) do nothing;

create table if not exists public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 40),
  color text not null default '#c81d25' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  permissions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'عضو جديد' check (char_length(display_name) between 1 and 40),
  email text,
  player_id text,
  level text,
  country text,
  weapon text,
  game_mode text,
  avatar_url text,
  role_id uuid references public.admin_roles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 60),
  description text default '',
  image_url text,
  page_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_site_owner()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.site_settings where id = true and owner_id = auth.uid());
$$;

create or replace function public.has_permission(permission_name text)
returns boolean language sql stable security definer
set search_path = public
as $$
  select public.is_site_owner() or exists (
    select 1 from public.profiles p
    join public.admin_roles r on r.id = p.role_id
    where p.id = auth.uid() and coalesce((r.permissions ->> permission_name)::boolean, false)
  );
$$;

create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, display_name, email)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1)), new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_xxx on auth.users;
create trigger on_auth_user_created_xxx after insert on auth.users
for each row execute procedure public.create_profile_for_new_user();

-- Ensure the owner profile also exists when the owner account was created before this schema was run.
insert into public.profiles(id, display_name, email)
select u.id, coalesce(nullif(u.raw_user_meta_data->>'display_name',''), split_part(u.email,'@',1)), u.email
from auth.users u
join public.site_settings s on s.owner_id = u.id
on conflict (id) do nothing;

-- Non-owners with manage_members may edit member details, but cannot assign or change admin roles.
create or replace function public.protect_role_assignments()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_site_owner() and new.role_id is distinct from old.role_id then
    raise exception 'Only the site owner can assign administrative roles';
  end if;
  if old.id = (select owner_id from public.site_settings where id = true)
     and not public.is_site_owner() then
    raise exception 'The owner account is protected';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_roles on public.profiles;
create trigger protect_profile_roles before update on public.profiles
for each row execute procedure public.protect_role_assignments();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
for each row execute procedure public.touch_updated_at();

alter table public.site_settings enable row level security;
alter table public.admin_roles enable row level security;
alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.audit_logs enable row level security;

-- Public website can display active games and public member cards.
drop policy if exists "public read active games" on public.games;
create policy "public read active games" on public.games for select using (active = true or public.is_site_owner() or public.has_permission('manage_games'));

drop policy if exists "admins manage games" on public.games;
create policy "admins manage games" on public.games for all using (public.has_permission('manage_games')) with check (public.has_permission('manage_games'));

drop policy if exists "members read profiles" on public.profiles;
create policy "members read profiles" on public.profiles for select using (true);

drop policy if exists "users update own basic profile" on public.profiles;
create policy "users update own basic profile" on public.profiles for update
using (id = auth.uid() and not public.is_site_owner())
with check (id = auth.uid() and not public.is_site_owner() and role_id is not distinct from (select p.role_id from public.profiles p where p.id = auth.uid()));

drop policy if exists "admins manage member profiles" on public.profiles;
create policy "admins manage member profiles" on public.profiles for update
using (public.has_permission('manage_members') and id <> (select owner_id from public.site_settings where id = true))
with check (public.has_permission('manage_members') and id <> (select owner_id from public.site_settings where id = true));

-- Only the owner may create/edit/delete admin roles. Role permissions can never grant ownership.
drop policy if exists "owner manages roles" on public.admin_roles;
create policy "owner manages roles" on public.admin_roles for all
using (public.is_site_owner()) with check (public.is_site_owner());
drop policy if exists "authenticated read roles" on public.admin_roles;
create policy "authenticated read roles" on public.admin_roles for select
using (auth.uid() is not null);

-- Record changes made through authenticated database requests.
create or replace function public.write_audit_log()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  target text;
  details_json jsonb;
begin
  if tg_op = 'DELETE' then
    target := old.id::text;
    details_json := to_jsonb(old);
  elsif tg_op = 'UPDATE' then
    target := new.id::text;
    details_json := jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new));
  else
    target := new.id::text;
    details_json := to_jsonb(new);
  end if;
  insert into public.audit_logs(actor_id, action, target_id, details)
  values (auth.uid(), tg_table_name || ':' || lower(tg_op), target, details_json);
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
drop trigger if exists audit_profile_changes on public.profiles;
create trigger audit_profile_changes after insert or update or delete on public.profiles
for each row execute procedure public.write_audit_log();
drop trigger if exists audit_game_changes on public.games;
create trigger audit_game_changes after insert or update or delete on public.games
for each row execute procedure public.write_audit_log();
drop trigger if exists audit_role_changes on public.admin_roles;
create trigger audit_role_changes after insert or update or delete on public.admin_roles
for each row execute procedure public.write_audit_log();

-- No client policy for site_settings: the owner id cannot be read or changed by browser clients.
drop policy if exists "owner reads audit" on public.audit_logs;
create policy "owner reads audit" on public.audit_logs for select using (public.is_site_owner());
drop policy if exists "admins write audit" on public.audit_logs;
create policy "admins write audit" on public.audit_logs for insert with check (auth.uid() = actor_id and auth.uid() is not null);

-- Prevent self-promotion by blocking role_id changes in a user's own profile policy above.
-- The owner identity is the immutable UUID in site_settings, not a role name or editable profile field.

insert into public.games(name,description,page_url)
values ('Blood Strike','القسم الرئيسي لكلان XxX','players.html')
on conflict (name) do nothing;

grant usage on schema public to anon, authenticated;
grant select on public.games to anon, authenticated;\ngrant select (id, display_name, player_id, level, country, weapon, game_mode, avatar_url, role_id, created_at, updated_at) on public.profiles to authenticated;
grant select,insert,update,delete on public.games to authenticated;
grant select,insert,update,delete on public.admin_roles to authenticated;
grant update (display_name, player_id, level, country, weapon, game_mode, avatar_url, role_id) on public.profiles to authenticated;
grant select,insert on public.audit_logs to authenticated;
grant execute on function public.is_site_owner() to anon, authenticated;
grant execute on function public.has_permission(text) to anon, authenticated;
