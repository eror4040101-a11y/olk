-- =====================================================================
--  Схема бази для сайту подобової оренди.
--  Supabase → SQL Editor → New query → вставити весь файл → Run.
--  Файл можна запускати повторно: він нічого не зламає.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Адміністратори ----------------------------------------------
-- Лише користувачі з цієї таблиці можуть змінювати сайт.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
-- (жодних політик: таблицю читає лише функція is_admin нижче)

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Налаштування сайту (один рядок) -----------------------------
create table if not exists public.settings (
  id         int primary key default 1 check (id = 1),
  site_name  text not null default 'Подобова оренда',
  tagline    text not null default 'Затишні квартири подобово',
  city       text not null default '',
  phone      text not null default '',
  telegram   text not null default '',
  viber      text not null default '',
  about      text not null default '',
  logo_url   text not null default '',
  accent     text not null default '#18181b',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ---------- Квартири ----------------------------------------------------
create table if not exists public.apartments (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  district    text not null default '',
  address     text not null default '',
  price       int  not null default 0 check (price >= 0),
  rooms       int  not null default 1 check (rooms between 0 and 20),
  guests      int  not null default 2 check (guests between 1 and 30),
  floor       int,
  area        numeric,
  description text not null default '',
  amenities   text[] not null default '{}',
  photos      text[] not null default '{}',
  published   boolean not null default true,
  sort        int not null default 0,
  min_nights  int not null default 1 check (min_nights between 1 and 60),
  created_at  timestamptz not null default now()
);
-- для баз, створених раніше:
alter table public.apartments add column if not exists min_nights int not null default 1 check (min_nights between 1 and 60);

-- ---------- Заявки на бронювання ----------------------------------------
create table if not exists public.bookings (
  id              uuid primary key default gen_random_uuid(),
  apartment_id    uuid references public.apartments (id) on delete set null,
  apartment_title text check (char_length(apartment_title) <= 200),
  name            text not null check (char_length(name) between 1 and 100),
  phone           text not null check (char_length(phone) between 5 and 30),
  check_in        date,
  check_out       date,
  guests          int check (guests between 1 and 30),
  comment         text check (char_length(comment) <= 1000),
  status          text not null default 'new' check (status in ('new', 'confirmed', 'cancelled')),
  created_at      timestamptz not null default now()
);

-- ---------- Права доступу (RLS) -----------------------------------------
alter table public.settings   enable row level security;
alter table public.apartments enable row level security;
alter table public.bookings   enable row level security;

drop policy if exists "settings: всі читають"      on public.settings;
drop policy if exists "settings: адмін змінює"      on public.settings;
drop policy if exists "apartments: всі читають"    on public.apartments;
drop policy if exists "apartments: адмін змінює"    on public.apartments;
drop policy if exists "bookings: гість створює"     on public.bookings;
drop policy if exists "bookings: адмін читає"       on public.bookings;
drop policy if exists "bookings: адмін змінює"      on public.bookings;
drop policy if exists "bookings: адмін видаляє"     on public.bookings;

create policy "settings: всі читають"   on public.settings for select using (true);
create policy "settings: адмін змінює"   on public.settings for update
  using (public.is_admin()) with check (public.is_admin());

-- гості бачать лише опубліковані квартири, адмін — усі
create policy "apartments: всі читають" on public.apartments for select
  using (published or public.is_admin());
create policy "apartments: адмін змінює" on public.apartments for all
  using (public.is_admin()) with check (public.is_admin());

-- будь-хто може надіслати заявку, але бачить і змінює заявки лише адмін
create policy "bookings: гість створює" on public.bookings for insert
  to anon, authenticated with check (status = 'new');
create policy "bookings: адмін читає"   on public.bookings for select using (public.is_admin());
create policy "bookings: адмін змінює"  on public.bookings for update
  using (public.is_admin()) with check (public.is_admin());
create policy "bookings: адмін видаляє" on public.bookings for delete using (public.is_admin());

grant usage on schema public to anon, authenticated;
grant select on public.settings, public.apartments to anon, authenticated;
grant update on public.settings to authenticated;
grant insert, update, delete on public.apartments to authenticated;
grant insert on public.bookings to anon, authenticated;
grant select, update, delete on public.bookings to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- Сховище фото ------------------------------------------------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do update set public = true;

drop policy if exists "photos: адмін завантажує" on storage.objects;
drop policy if exists "photos: адмін змінює"     on storage.objects;
drop policy if exists "photos: адмін видаляє"    on storage.objects;

create policy "photos: адмін завантажує" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_admin());
create policy "photos: адмін змінює" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and public.is_admin());
create policy "photos: адмін видаляє" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_admin());

-- =====================================================================
--  ПІСЛЯ ТОГО, ЯК СТВОРИТЕ КОРИСТУВАЧА (Authentication → Users → Add user),
--  виконайте окремо, підставивши його email:
--
--    insert into public.admins (user_id)
--    select id from auth.users where email = 'admin@example.com';
-- =====================================================================
