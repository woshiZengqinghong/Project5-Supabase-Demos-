-- Supabase Snake Game - Leaderboard & Auth Init Script
--
-- This script sets up:
-- 1. Extensions (pgcrypto, citext)
-- 2. profiles table (user profile data)
-- 3. leaderboard table (high scores)
-- 4. RLS policies for security
-- 5. Triggers and RPC functions
--
-- How to run:
--   Option A (psql/CLI, recommended):
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/init.sql
--   Option B (Supabase SQL Editor):
--     Open this file locally, copy all its contents, and paste+run in SQL Editor.

-- =====================================================
-- Extensions
-- =====================================================
create extension if not exists pgcrypto;
create extension if not exists citext;

-- =====================================================
-- PROFILES table (user profile data)
-- =====================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Create index on username for faster lookups
create index if not exists profiles_username_idx on public.profiles(username);

-- =====================================================
-- LEADERBOARD table (high scores)
-- =====================================================
create table if not exists public.leaderboard (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  score integer not null,
  game_length integer not null,
  achieved_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id) -- Ensure one record per user
);
alter table public.leaderboard enable row level security;

-- Create indexes for common queries
create index if not exists leaderboard_score_idx on public.leaderboard(score desc);
create index if not exists leaderboard_user_id_idx on public.leaderboard(user_id);

-- =====================================================
-- Helper function: set_updated_at
-- =====================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end; $$;

-- Apply updated_at trigger to profiles
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

-- Apply updated_at trigger to leaderboard
drop trigger if exists trg_leaderboard_updated_at on public.leaderboard;
create trigger trg_leaderboard_updated_at before update on public.leaderboard
for each row execute function public.set_updated_at();

-- =====================================================
-- RLS Policies
-- =====================================================

-- profiles: public read (for leaderboard), self update
create policy "profiles public read" on public.profiles
  for select using (true);

create policy "profiles self update" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- leaderboard: public read (for showing scores), authenticated insert/update
create policy "leaderboard public read" on public.leaderboard
  for select using (true);

create policy "leaderboard authenticated insert" on public.leaderboard
  for insert to authenticated
  with check (
    auth.uid() = (select id from public.profiles where id = auth.uid())
  );

create policy "leaderboard self update" on public.leaderboard
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- =====================================================
-- Trigger: Auto-create profile on signup
-- =====================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_username text;
  v_avatar_url text;
begin
  -- Extract metadata from signup
  if new.raw_user_meta_data ? 'username' then
    v_username := new.raw_user_meta_data->>'username';
  end if;
  if new.raw_user_meta_data ? 'avatar_url' then
    v_avatar_url := new.raw_user_meta_data->>'avatar_url';
  end if;

  -- Generate username if not provided
  if v_username is null then
    v_username := 'player_' || substr(new.id::text, 1, 8);
  end if;

  insert into public.profiles (id, username, avatar_url)
  values (new.id, v_username, v_avatar_url)
  on conflict (id) do nothing;

  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- =====================================================
-- Backfill: Create profiles for existing auth.users
-- =====================================================
insert into public.profiles (id, username)
select
  u.id,
  'player_' || substr(u.id::text, 1, 8)
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null;

-- =====================================================
-- RPC Function: submit_score
-- Atomically insert or update leaderboard entry
-- =====================================================
create or replace function public.submit_score(
  p_score integer,
  p_game_length integer
)
returns jsonb
language plpgsql
security definer
set search_path = public as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_score integer;
  v_username text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_score is null or p_score < 0 then
    raise exception 'Invalid score';
  end if;

  -- Check if user has an existing score
  select score into v_existing_score
  from public.leaderboard
  where user_id = v_user_id;

  -- Only update if new score is higher
  if v_existing_score is null or p_score > v_existing_score then
    insert into public.leaderboard (user_id, score, game_length)
    values (v_user_id, p_score, p_game_length)
    on conflict (user_id) do update
    set
      score = excluded.score,
      game_length = excluded.game_length,
      updated_at = now();
  end if;

  -- Get username for response
  select username into v_username
  from public.profiles
  where id = v_user_id;

  return jsonb_build_object(
    'success', true,
    'score', p_score,
    'username', v_username,
    'is_new_high', (v_existing_score is null or p_score > v_existing_score)
  );
end; $$;

revoke all on function public.submit_score(integer, integer) from public;
grant execute on function public.submit_score(integer, integer) to authenticated;

-- =====================================================
-- RPC Function: get_leaderboard
-- Returns top N scores and optionally user's rank
-- =====================================================
create or replace function public.get_leaderboard(
  limit_count integer default 10
)
returns table (
  rank integer,
  username text,
  score integer,
  game_length integer,
  achieved_at timestamptz
)
language sql
security definer
set search_path = public as $$
  select
    row_number() over (order by l.score desc, l.achieved_at asc) as rank,
    p.username,
    l.score,
    l.game_length,
    l.achieved_at
  from public.leaderboard l
  join public.profiles p on p.id = l.user_id
  order by l.score desc, l.achieved_at asc
  limit limit_count;
$$;

revoke all on function public.get_leaderboard(integer) from public;
grant execute on function public.get_leaderboard(integer) to authenticated;
grant execute on function public.get_leaderboard(integer) to anon;

-- =====================================================
-- RPC Function: get_my_rank
-- Returns current user's ranking info
-- =====================================================
create or replace function public.get_my_rank()
returns jsonb
language plpgsql
security definer
set search_path = public as $$
declare
  v_user_id uuid := auth.uid();
  v_rank integer;
  v_score integer;
  v_game_length integer;
  v_username text;
begin
  if v_user_id is null then
    return jsonb_build_object('logged_in', false);
  end if;

  select p.username, l.score, l.game_length
  into v_username, v_score, v_game_length
  from public.leaderboard l
  join public.profiles p on p.id = l.user_id
  where l.user_id = v_user_id;

  if v_score is null then
    return jsonb_build_object(
      'logged_in', true,
      'has_score', false,
      'username', v_username
    );
  end if;

  -- Calculate rank
  select count(*) + 1 into v_rank
  from public.leaderboard
  where score > v_score or (score = v_score and achieved_at < (
    select achieved_at from public.leaderboard where user_id = v_user_id
  ));

  return jsonb_build_object(
    'logged_in', true,
    'has_score', true,
    'rank', v_rank,
    'score', v_score,
    'game_length', v_game_length,
    'username', v_username
  );
end; $$;

revoke all on function public.get_my_rank() from public;
grant execute on function public.get_my_rank() to authenticated;

-- =====================================================
-- Complete
-- =====================================================
select 'Snake game init complete' as status;
