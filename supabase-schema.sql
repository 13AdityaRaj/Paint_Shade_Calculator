-- Run this whole script in Supabase Dashboard > SQL Editor.
-- Each colour code + product combination has one assigned base.
-- Base prices are separate so a rate update affects every matching shade.

create table if not exists public.shade_products (
  id uuid primary key default gen_random_uuid(),
  colour_code text not null check (colour_code ~ '^[0-9A-Fa-f]{6}$'),
  colour_name text not null,
  product text not null check (product in ('Walmasta','AntiDust','Silk Glamour','Easy Clean','Bison')),
  base text not null check (base in ('P1','P0','N2','N1','Yellow','Ultra White')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (colour_code, product)
);

create table if not exists public.colourant_rates (
  id uuid primary key default gen_random_uuid(),
  shade_product_id uuid not null references public.shade_products(id) on delete cascade,
  pack_l integer not null check (pack_l in (1,4,10,20)),
  price numeric(12,2) null check (price is null or price >= 0),
  unique (shade_product_id, pack_l)
);

create table if not exists public.base_rates (
  id uuid primary key default gen_random_uuid(),
  product text not null check (product in ('Walmasta','AntiDust','Silk Glamour','Easy Clean','Bison')),
  base text not null check (base in ('P1','P0','N2','N1','Yellow','Ultra White')),
  pack_l integer not null check (pack_l in (1,4,10,20)),
  price numeric(12,2) null check (price is null or price >= 0),
  updated_at timestamptz not null default now(),
  unique (product, base, pack_l)
);

create table if not exists public.app_settings (
  key text primary key,
  value text not null
);

insert into public.app_settings(key, value)
values
  ('base_gst_percent', '13'),
  ('colourant_gst_percent', '18')
on conflict (key) do nothing;

alter table public.shade_products enable row level security;
alter table public.colourant_rates enable row level security;
alter table public.base_rates enable row level security;
alter table public.app_settings enable row level security;

-- Any signed-in account in this private project can read/write the shop data.
-- Do not expose the service_role key in the website.
create policy "signed in users can manage shades"
on public.shade_products for all to authenticated
using (true) with check (true);

create policy "signed in users can manage colourant rates"
on public.colourant_rates for all to authenticated
using (true) with check (true);

create policy "signed in users can manage base rates"
on public.base_rates for all to authenticated
using (true) with check (true);

create policy "signed in users can manage settings"
on public.app_settings for all to authenticated
using (true) with check (true);

-- Helpful lookup indexes
create index if not exists shade_products_lookup_idx
on public.shade_products (colour_code, product);
create index if not exists base_rates_lookup_idx
on public.base_rates (product, base, pack_l);
