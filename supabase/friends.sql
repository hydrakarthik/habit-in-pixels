-- Habit in Pixels: friends, friend requests, and the opt-in leaderboard.
-- Self-contained: needs only Supabase Auth (auth.users). Safe to re-run.
-- Paste into Supabase Dashboard -> SQL Editor -> New query -> Run.
--
-- Privacy model
--   * community_profiles: each player can read and write only their own row.
--   * Other players are read only through the security-definer functions below, which return
--     name, avatar, and friend code to people you have a request or friendship with, and return
--     level, streak, and weekly XP only when that player has sharing turned on AND you are friends.
--   * friend_requests: you can read rows you sent or received. All writes go through functions,
--     so the rules (no self requests, no duplicates, only the receiver can accept) cannot be skipped.
--   * Stats are self-reported by the app. The check constraints bound them; they are not proof.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.community_profiles (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  friend_code   text not null unique,
  display_name  text not null,
  avatar_id     text not null default 'adventurer',
  sharing       boolean not null default false,
  level         int not null default 1,
  streak        int not null default 0,
  weekly_xp     int not null default 0,
  updated_at    timestamptz not null default now(),

  constraint community_profiles_code_format check (friend_code ~ '^HIP-[A-Z0-9]{4}$'),
  constraint community_profiles_name_length check (char_length(display_name) between 1 and 20),
  constraint community_profiles_avatar_length check (char_length(avatar_id) between 1 and 30),
  constraint community_profiles_level_range check (level between 1 and 1000),
  constraint community_profiles_streak_range check (streak between 0 and 100000),
  constraint community_profiles_weekly_xp_range check (weekly_xp between 0 and 100000)
);

create table if not exists public.friend_requests (
  id            uuid primary key default gen_random_uuid(),
  from_user     uuid not null references auth.users (id) on delete cascade,
  to_user       uuid not null references auth.users (id) on delete cascade,
  status        text not null default 'PENDING',
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,

  constraint friend_requests_not_self check (from_user <> to_user),
  constraint friend_requests_status_check check (status in ('PENDING', 'ACCEPTED'))
);

-- One row per pair, whichever direction it was sent in.
create unique index if not exists friend_requests_pair_key
  on public.friend_requests (least(from_user, to_user), greatest(from_user, to_user));
create index if not exists friend_requests_to_user_idx on public.friend_requests (to_user);
create index if not exists friend_requests_from_user_idx on public.friend_requests (from_user);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.community_profiles enable row level security;
alter table public.friend_requests enable row level security;

drop policy if exists community_profiles_select_own on public.community_profiles;
create policy community_profiles_select_own on public.community_profiles
  for select to authenticated using (user_id = auth.uid());

drop policy if exists community_profiles_update_own on public.community_profiles;
create policy community_profiles_update_own on public.community_profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
-- No insert policy: rows are created by ensure_community_profile so the friend code is assigned
-- server-side. No delete policy: the row goes away with the auth user.

-- The friend code is fixed once assigned.
create or replace function public.trg_community_profiles_keep_code()
returns trigger language plpgsql as $$
begin
  new.friend_code := old.friend_code;
  new.user_id := old.user_id;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists community_profiles_keep_code on public.community_profiles;
create trigger community_profiles_keep_code
  before update on public.community_profiles
  for each row execute function public.trg_community_profiles_keep_code();

drop policy if exists friend_requests_select_own on public.friend_requests;
create policy friend_requests_select_own on public.friend_requests
  for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());
-- No insert, update, or delete policies: use the functions below.

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

create or replace function public.require_uid()
returns uuid language plpgsql stable as $$
declare v uuid := auth.uid();
begin
  if v is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  return v;
end;
$$;

-- Creates the caller's community profile with a fresh unique friend code, or returns the existing one.
create or replace function public.ensure_community_profile(p_name text, p_avatar text)
returns public.community_profiles
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.require_uid();
  v_row public.community_profiles;
  v_code text;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  select * into v_row from public.community_profiles where user_id = v_uid;
  if found then
    return v_row;
  end if;

  loop
    v_code := 'HIP-';
    for i in 1..4 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.community_profiles where friend_code = v_code);
  end loop;

  insert into public.community_profiles (user_id, friend_code, display_name, avatar_id)
  values (
    v_uid,
    v_code,
    left(coalesce(nullif(trim(p_name), ''), 'Player'), 20),
    left(coalesce(nullif(trim(p_avatar), ''), 'adventurer'), 30)
  )
  returning * into v_row;
  return v_row;
end;
$$;

-- Sends a request by friend code. If that player already sent you one, it is accepted instead.
-- Returns 'SENT', 'ACCEPTED', 'ALREADY_FRIENDS', or 'ALREADY_SENT'.
create or replace function public.send_friend_request(p_code text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.require_uid();
  v_target uuid;
  v_req public.friend_requests;
begin
  select user_id into v_target
  from public.community_profiles
  where friend_code = upper(trim(p_code));

  if v_target is null then
    raise exception 'No player has the code %.', upper(trim(p_code)) using errcode = 'P0002';
  end if;
  if v_target = v_uid then
    raise exception 'That''s your own code.' using errcode = '22023';
  end if;

  select * into v_req from public.friend_requests
  where least(from_user, to_user) = least(v_uid, v_target)
    and greatest(from_user, to_user) = greatest(v_uid, v_target);

  if found then
    if v_req.status = 'ACCEPTED' then
      return 'ALREADY_FRIENDS';
    elsif v_req.from_user = v_uid then
      return 'ALREADY_SENT';
    else
      update public.friend_requests set status = 'ACCEPTED', responded_at = now() where id = v_req.id;
      return 'ACCEPTED';
    end if;
  end if;

  insert into public.friend_requests (from_user, to_user) values (v_uid, v_target);
  return 'SENT';
end;
$$;

-- Accepts or declines a request sent to you. Declining deletes it, so the sender may ask again later.
create or replace function public.respond_friend_request(p_request uuid, p_accept boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.require_uid();
begin
  if p_accept then
    update public.friend_requests
       set status = 'ACCEPTED', responded_at = now()
     where id = p_request and to_user = v_uid and status = 'PENDING';
  else
    delete from public.friend_requests
     where id = p_request and to_user = v_uid and status = 'PENDING';
  end if;
  if not found then
    raise exception 'That request is no longer pending.' using errcode = 'P0002';
  end if;
end;
$$;

-- Cancels a request you sent, or removes a friend. Either way the pair's row is deleted.
create or replace function public.remove_friend(p_other uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.require_uid();
begin
  delete from public.friend_requests
   where least(from_user, to_user) = least(v_uid, p_other)
     and greatest(from_user, to_user) = greatest(v_uid, p_other)
     and (status = 'ACCEPTED' or from_user = v_uid);
end;
$$;

-- Everyone you are connected to: friends, incoming requests, and outgoing requests.
-- Stats are returned only for friends who have sharing turned on.
create or replace function public.list_connections()
returns table (
  request_id    uuid,
  relation      text,
  other_user    uuid,
  display_name  text,
  avatar_id     text,
  friend_code   text,
  sharing       boolean,
  level         int,
  streak        int,
  weekly_xp     int,
  updated_at    timestamptz,
  created_at    timestamptz
)
language sql stable security definer set search_path = public as $$
  select
    r.id,
    case
      when r.status = 'ACCEPTED' then 'FRIEND'
      when r.to_user = auth.uid() then 'INCOMING'
      else 'OUTGOING'
    end,
    p.user_id,
    p.display_name,
    p.avatar_id,
    p.friend_code,
    p.sharing and r.status = 'ACCEPTED',
    case when p.sharing and r.status = 'ACCEPTED' then p.level end,
    case when p.sharing and r.status = 'ACCEPTED' then p.streak end,
    case when p.sharing and r.status = 'ACCEPTED' then p.weekly_xp end,
    case when p.sharing and r.status = 'ACCEPTED' then p.updated_at end,
    r.created_at
  from public.friend_requests r
  join public.community_profiles p
    on p.user_id = case when r.from_user = auth.uid() then r.to_user else r.from_user end
  where auth.uid() is not null
    and (r.from_user = auth.uid() or r.to_user = auth.uid())
  order by r.created_at desc;
$$;

revoke execute on function public.require_uid() from public, anon;
revoke execute on function public.ensure_community_profile(text, text) from public, anon;
revoke execute on function public.send_friend_request(text) from public, anon;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.remove_friend(uuid) from public, anon;
revoke execute on function public.list_connections() from public, anon;

grant execute on function public.require_uid() to authenticated;
grant execute on function public.ensure_community_profile(text, text) to authenticated;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.list_connections() to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: new and accepted requests reach the other player live.
-- RLS still applies, so each player only receives their own request rows.
-- ---------------------------------------------------------------------------

alter table public.friend_requests replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.friend_requests;
exception
  when duplicate_object then null;
end;
$$;
