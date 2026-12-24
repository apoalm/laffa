-- saved addresses of customers. an order keeps its own copy in order_contacts.

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null default auth.uid() references public.profiles (id),
  label text not null check (private.trim_whitespace(label) <> '' and char_length(label) <= 40),
  zone_id bigint not null references public.zones (id),
  street text not null check (private.trim_whitespace(street) <> '' and char_length(street) <= 200),
  landmark text check (char_length(landmark) <= 200),
  floor text check (char_length(floor) <= 100),
  phone text not null check (phone ~ '^\+201[0125][0-9]{8}$'),
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_addresses_location_is_a_pair check ((latitude is null) = (longitude is null))
);

create index customer_addresses_customer_id_idx on public.customer_addresses (customer_id);
create index customer_addresses_zone_id_idx on public.customer_addresses (zone_id);

comment on table public.customer_addresses is
  'only the customer reads it, not even admins. what a delivery needs is copied to order_contacts.';

alter table public.customer_addresses enable row level security;

create trigger set_updated_at before update on public.customer_addresses
for each row execute function private.set_updated_at();

grant select, insert, update, delete on public.customer_addresses to authenticated;

create policy "customer reads own addresses"
on public.customer_addresses for select
to authenticated
using (customer_id = (select auth.uid()));

create policy "customer deletes own addresses"
on public.customer_addresses for delete
to authenticated
using (customer_id = (select auth.uid()));

create policy "customer adds own addresses in an open center"
on public.customer_addresses for insert
to authenticated
with check (
  customer_id = (select auth.uid())
  and (select private.has_role('customer'))
  and zone_id in (
    select z.id from public.zones as z join public.centers as c on c.id = z.center_id where c.status = 'active'
  )
);

create policy "customer updates own addresses in an open center"
on public.customer_addresses for update
to authenticated
using (customer_id = (select auth.uid()) and (select private.has_role('customer')))
with check (
  customer_id = (select auth.uid())
  and zone_id in (
    select z.id from public.zones as z join public.centers as c on c.id = z.center_id where c.status = 'active'
  )
);
