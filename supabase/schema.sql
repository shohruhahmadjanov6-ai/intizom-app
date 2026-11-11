-- Run once in Supabase SQL editor. RLS is mandatory.
create extension if not exists pgcrypto;
create table if not exists public.profiles (id uuid primary key references auth.users(id) on delete cascade,full_name text not null default '',goal text not null default '',avatar_url text,quiet_start time default '22:00',quiet_end time default '07:00',created_at timestamptz not null default now());
create table if not exists public.items (id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,title text not null check(length(title) between 1 and 300),kind text not null check(kind in ('task','habit')),done boolean not null default false,created_at timestamptz not null default now());
create table if not exists public.money_entries(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,kind text not null check(kind in ('income','expense')),amount numeric(14,2) not null check(amount>0),category text not null,note text not null default '',entry_date date not null default current_date,created_at timestamptz not null default now());
create table if not exists public.telegram_links(id uuid primary key default gen_random_uuid(),user_id uuid not null unique references auth.users(id) on delete cascade,code text not null unique,chat_id bigint unique,created_at timestamptz not null default now());
alter table public.profiles enable row level security;alter table public.items enable row level security;alter table public.money_entries enable row level security;alter table public.telegram_links enable row level security;
create policy "profile owner read" on public.profiles for select to authenticated using(id=auth.uid());
create policy "profile owner insert" on public.profiles for insert to authenticated with check(id=auth.uid());
create policy "profile owner update" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy "items owner all" on public.items for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "money owner all" on public.money_entries for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "telegram owner read" on public.telegram_links for select to authenticated using(user_id=auth.uid());
create policy "telegram owner insert" on public.telegram_links for insert to authenticated with check(user_id=auth.uid() and chat_id is null);
-- The bot service role updates telegram_links.chat_id, never the browser.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('avatars','avatars',false,5242880,array['image/png','image/jpeg','image/webp']) on conflict(id) do nothing;
create policy "avatar owner upload" on storage.objects for insert to authenticated with check(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "avatar owner read" on storage.objects for select to authenticated using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "avatar owner delete" on storage.objects for delete to authenticated using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
