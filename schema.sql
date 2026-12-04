-- Jalankan di Supabase SQL Editor pada project baru.
create extension if not exists pgcrypto;

create type public.app_role as enum ('admin','cashier');
create type public.payment_method as enum ('cash','qris','debit','transfer');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.app_role not null default 'cashier',
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Makanan',
  price numeric(14,2) not null check(price >= 0),
  barcode text unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit text not null,
  stock numeric(14,3) not null default 0 check(stock >= 0),
  cost_per_unit numeric(14,2) not null default 0 check(cost_per_unit >= 0),
  low_stock_threshold numeric(14,3) not null default 0
);

create table public.recipes (
  product_id uuid not null references public.products(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id),
  quantity numeric(14,3) not null check(quantity > 0),
  primary key(product_id,ingredient_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity unique,
  cashier_id uuid references auth.users(id),
  subtotal numeric(14,2) not null,
  discount numeric(14,2) not null default 0,
  total numeric(14,2) not null,
  payment_method public.payment_method not null,
  amount_paid numeric(14,2) not null,
  status text not null default 'paid',
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity integer not null check(quantity > 0),
  unit_price numeric(14,2) not null,
  unit_cost numeric(14,2) not null default 0
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  amount numeric(14,2) not null check(amount > 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid references public.ingredients(id),
  product_id uuid references public.products(id),
  quantity_change numeric(14,3) not null,
  note text,
  created_at timestamptz not null default now()
);

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid() $$;

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.ingredients enable row level security;
alter table public.recipes enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.expenses enable row level security;
alter table public.stock_movements enable row level security;

create policy "read own profile" on public.profiles for select to authenticated using(id=auth.uid() or public.current_role()='admin');
create policy "admin manage profiles" on public.profiles for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "staff read products" on public.products for select to authenticated using(true);
create policy "admin manage products" on public.products for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "admin ingredients" on public.ingredients for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "staff read recipes" on public.recipes for select to authenticated using(true);
create policy "admin manage recipes" on public.recipes for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "staff read orders" on public.orders for select to authenticated using(public.current_role() in ('admin','cashier'));
create policy "staff read items" on public.order_items for select to authenticated using(public.current_role() in ('admin','cashier'));
create policy "admin manage expenses" on public.expenses for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "admin read stock movements" on public.stock_movements for select to authenticated using(public.current_role()='admin');

-- Transaksi dibuat atomik di server. HPP dihitung dari resep bahan baku.
create or replace function public.create_order(
  p_items jsonb,
  p_discount numeric default 0,
  p_payment_method public.payment_method default 'cash',
  p_amount_paid numeric default 0
) returns bigint
language plpgsql security definer set search_path=public
as $$
declare
  v_order_id uuid;
  v_order_no bigint;
  v_subtotal numeric(14,2):=0;
  v_total numeric(14,2);
  v_cost numeric(14,2):=0;
  item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  rec record;
begin
  if auth.uid() is null then raise exception 'Login diperlukan'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items)=0 then raise exception 'Item pesanan kosong'; end if;

  for item in select * from jsonb_array_elements(p_items) loop
    v_qty := (item->>'quantity')::integer;
    if v_qty <= 0 then raise exception 'Jumlah item tidak valid'; end if;
    select * into v_product from public.products where id=(item->>'product_id')::uuid and active=true;
    if not found then raise exception 'Produk tidak ditemukan atau nonaktif'; end if;
    v_subtotal := v_subtotal + v_product.price*v_qty;
  end loop;

  if p_discount < 0 or p_discount > v_subtotal then raise exception 'Diskon tidak valid'; end if;
  v_total := v_subtotal-p_discount;
  if p_amount_paid < v_total then raise exception 'Pembayaran kurang'; end if;

  insert into public.orders(cashier_id,subtotal,discount,total,payment_method,amount_paid)
  values(auth.uid(),v_subtotal,p_discount,v_total,p_payment_method,p_amount_paid)
  returning id,order_no into v_order_id,v_order_no;

  for item in select * from jsonb_array_elements(p_items) loop
    v_qty := (item->>'quantity')::integer;
    select * into v_product from public.products where id=(item->>'product_id')::uuid for update;
    -- HPP resep; bahan baku dikunci dan dikurangi di transaksi yang sama.
    for rec in
      select r.ingredient_id,r.quantity,i.cost_per_unit,i.stock
      from public.recipes r join public.ingredients i on i.id=r.ingredient_id
      where r.product_id=v_product.id for update of i
    loop
      if rec.stock < rec.quantity*v_qty then raise exception 'Stok bahan baku tidak cukup'; end if;
      update public.ingredients set stock=stock-(rec.quantity*v_qty) where id=rec.ingredient_id;
      insert into public.stock_movements(ingredient_id,quantity_change,note)
      values(rec.ingredient_id,-(rec.quantity*v_qty),'Penjualan order '||v_order_no);
      v_cost := v_cost+(rec.quantity*rec.cost_per_unit*v_qty);
    end loop;
    insert into public.order_items(order_id,product_id,quantity,unit_price,unit_cost)
    values(v_order_id,v_product.id,v_qty,v_product.price,0);
  end loop;
  return v_order_no;
end $$;

revoke all on function public.create_order(jsonb,numeric,public.payment_method,numeric) from public;
grant execute on function public.create_order(jsonb,numeric,public.payment_method,numeric) to authenticated;

-- Buat user melalui Authentication > Users, lalu isi profile dengan UUID user:
-- insert into public.profiles(id,full_name,role) values('AUTH_USER_UUID','Pemilik','admin');
-- Jangan pernah menaruh service_role key di aplikasi browser.
