-- Supabase setup for Crispi POS live website orders (online_orders)
-- Run this once in your Supabase SQL Editor when connecting your ordering website.

create table if not exists public.online_orders (
    id uuid primary key default gen_random_uuid(),
    order_number bigserial,
    customer_name text not null,
    customer_phone text not null,
    delivery_address text default '',
    location_url text default '',
    latitude double precision,
    longitude double precision,
    notes text default '',
    items jsonb not null default '[]'::jsonb,
    total numeric(10, 2) not null default 0,
    status text not null default 'pending' check (status in ('pending', 'accepted', 'delivering', 'delivered', 'rejected')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- Enable Realtime so new orders pop up immediately on the POS
alter publication supabase_realtime add table public.online_orders;

-- Basic RLS policies (public website inserts, POS reads & updates status)
alter table public.online_orders enable row level security;

create policy "Allow website insert online_orders"
    on public.online_orders for insert
    with check (true);

create policy "Allow POS read online_orders"
    on public.online_orders for select
    using (true);

create policy "Allow POS update online_orders"
    on public.online_orders for update
    using (true);

-- Example INSERT from your future website:
-- insert into public.online_orders
--   (customer_name, customer_phone, delivery_address, location_url, items, total, notes)
-- values
--   (
--     'Youssef',
--     '0612345678',
--     'Hay Salam, Rue 12',
--     'https://maps.google.com/?q=33.5731,-7.5898',
--     '[{"name":"Chawarma Mix","quantity":2,"price":30,"note":"Sans tomate"}]'::jsonb,
--     60.00,
--     'Sonner a la porte'
--   );
