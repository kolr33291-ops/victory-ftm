-- =========================================================================
-- Victory FTM — Real Multi-User Backend Schema (Supabase / PostgreSQL)
-- Run this ONCE in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =========================================================================

create extension if not exists pgcrypto;

-- 1. Admin allowlist (replace with YOUR Supabase Auth user UUID after signup!)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

-- 2. Public Settings (UPI QR, UPI ID, pass price, contact, notice)
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  upi_id text not null default 'victoryftm@upi',
  payee_name text not null default 'Victory FTM Official',
  default_price integer not null default 99,
  pass_price integer not null default 299,
  pass_title text not null default 'Victory FTM Weekly Prime Pass',
  whatsapp text not null default '',
  telegram text not null default '',
  notice text not null default 'New Prime Football Team Screenshots uploaded before kickoff.',
  qr_image text not null default '',
  updated_at timestamptz default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- 3. Public Teams Metadata (NO unblurred Prime image stored here!)
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  match_title text not null,
  league text not null,
  sport text not null default 'Football',
  contest text not null default 'H2H / SL',
  tier text not null check (tier in ('free', 'prime')) default 'prime',
  price integer not null default 99 check (price >= 0),
  kickoff text not null default '',
  note text not null default '',
  preview_image text not null default '', -- HD if free, pre-blurred JPEG if prime
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 4. Private HD Screenshots Table (Only Admin or Approved Buyer via RPC can read)
create table if not exists public.teams_private (
  team_id uuid primary key references public.teams(id) on delete cascade,
  hd_image text not null,
  updated_at timestamptz default now()
);

-- 5. Unlock Requests (Payment proof + UTR + Buyer device token)
create table if not exists public.unlock_requests (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('team', 'pass')) default 'team',
  team_id uuid references public.teams(id) on delete cascade,
  buyer_token text not null,
  buyer_name text not null,
  contact text not null,
  utr text not null,
  amount integer not null check (amount >= 0),
  proof_image text not null default '',
  status text not null check (status in ('pending', 'approved', 'rejected')) default 'pending',
  created_at timestamptz default now(),
  reviewed_at timestamptz
);

create index if not exists idx_unlock_requests_buyer on public.unlock_requests(buyer_token);
create index if not exists idx_unlock_requests_status on public.unlock_requests(status);

-- =========================================================================
-- Enable Row Level Security (RLS)
-- =========================================================================
alter table public.admin_users enable row level security;
alter table public.settings enable row level security;
alter table public.teams enable row level security;
alter table public.teams_private enable row level security;
alter table public.unlock_requests enable row level security;

-- admin_users: only owner can check themselves
drop policy if exists "admin_read_self" on public.admin_users;
create policy "admin_read_self" on public.admin_users
  for select using (user_id = auth.uid());

-- settings: anyone can read public QR/pricing, only admin can edit
drop policy if exists "settings_public_read" on public.settings;
create policy "settings_public_read" on public.settings
  for select using (true);

drop policy if exists "settings_admin_write" on public.settings;
create policy "settings_admin_write" on public.settings
  for all using (public.is_admin()) with check (public.is_admin());

-- teams: anyone can read match cards & blurred previews, only admin writes
drop policy if exists "teams_public_read" on public.teams;
create policy "teams_public_read" on public.teams
  for select using (true);

drop policy if exists "teams_admin_write" on public.teams;
create policy "teams_admin_write" on public.teams
  for all using (public.is_admin()) with check (public.is_admin());

-- teams_private: ONLY admin can read/write directly (buyers must use RPC)
drop policy if exists "teams_private_admin_only" on public.teams_private;
create policy "teams_private_admin_only" on public.teams_private
  for all using (public.is_admin()) with check (public.is_admin());

-- unlock_requests: anyone can submit (insert as pending); ONLY admin can read/update/delete directly
drop policy if exists "requests_public_insert" on public.unlock_requests;
create policy "requests_public_insert" on public.unlock_requests
  for insert with check (status = 'pending');

drop policy if exists "requests_admin_manage" on public.unlock_requests;
create policy "requests_admin_manage" on public.unlock_requests
  for all using (public.is_admin()) with check (public.is_admin());

-- =========================================================================
-- Safe RPC Functions for Buyers (no admin login needed)
-- =========================================================================

-- Return a buyer's own request statuses (matches by private device token)
create or replace function public.get_my_unlock_state(p_buyer_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_approved_teams jsonb;
  v_pending_teams jsonb;
  v_has_pass boolean;
begin
  select exists(
    select 1 from public.unlock_requests
    where buyer_token = p_buyer_token
      and target_type = 'pass'
      and status = 'approved'
  ) into v_has_pass;

  select coalesce(jsonb_agg(distinct team_id), '[]'::jsonb)
  into v_approved_teams
  from public.unlock_requests
  where buyer_token = p_buyer_token
    and target_type = 'team'
    and status = 'approved'
    and team_id is not null;

  select coalesce(jsonb_agg(distinct coalesce(team_id::text, 'PASS_ALL')), '[]'::jsonb)
  into v_pending_teams
  from public.unlock_requests
  where buyer_token = p_buyer_token
    and status = 'pending';

  return jsonb_build_object(
    'hasPass', v_has_pass,
    'approvedTeams', v_approved_teams,
    'pendingTargets', v_pending_teams
  );
end;
$$;

-- Return clear HD Prime screenshot ONLY if free, admin, or buyer has approved request/pass
create or replace function public.get_unlocked_team_image(p_team_id uuid, p_buyer_token text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tier text;
  v_allowed boolean := false;
  v_hd text;
begin
  select tier into v_tier from public.teams where id = p_team_id;
  if not found then
    return null;
  end if;

  if v_tier = 'free' or public.is_admin() then
    v_allowed := true;
  else
    select exists(
      select 1 from public.unlock_requests
      where buyer_token = p_buyer_token
        and status = 'approved'
        and (
          target_type = 'pass'
          or (target_type = 'team' and team_id = p_team_id)
        )
    ) into v_allowed;
  end if;

  if not v_allowed then
    return null;
  end if;

  select hd_image into v_hd from public.teams_private where team_id = p_team_id;
  if v_hd is null then
    select preview_image into v_hd from public.teams where id = p_team_id;
  end if;
  return v_hd;
end;
$$;

grant execute on function public.get_my_unlock_state(text) to anon, authenticated;
grant execute on function public.get_unlocked_team_image(uuid, text) to anon, authenticated;

-- =========================================================================
-- AFTER RUNNING THIS SQL:
-- 1. Go to Authentication -> Users -> Add user (your email & strong password)
-- 2. Copy the new user's UUID and run:
--      insert into public.admin_users (user_id) values ('YOUR-USER-UUID-HERE');
-- 3. Go to Project Settings -> API and copy:
--      - Project URL
--      - anon public key
-- 4. Paste both inside Victory FTM -> Admin Panel -> Live Guide & Backup -> Cloud Sync
-- =========================================================================
