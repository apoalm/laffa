-- a customer sends a prescription, the pharmacy answers with items and prices, and an accepted quote becomes an order.

create type public.prescription_status as enum (
  'pending', 'quoted', 'accepted', 'declined', 'rejected', 'cancelled'
);

create table public.prescription_requests (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.request_number_seq'),
  customer_id uuid not null references public.profiles (id),
  store_id uuid not null references public.stores (id),
  zone_id bigint not null references public.zones (id),
  address_id uuid references public.customer_addresses (id) on delete set null,
  status public.prescription_status not null default 'pending',
  customer_name text not null,
  store_name text not null,
  store_name_en text,
  zone_name_ar text not null,
  zone_name_en text not null,
  customer_note text check (char_length(customer_note) <= 500),
  pharmacist_note text check (char_length(pharmacist_note) <= 500),
  delivery_fee_cents integer not null check (delivery_fee_cents >= 0),
  prep_minutes smallint check (prep_minutes > 0),
  quoted_at timestamptz,
  order_id uuid unique references public.orders (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint prescription_requests_accepted_has_order check ((status = 'accepted') = (order_id is not null)),
  constraint prescription_requests_quote_has_prep_time check (
    status not in ('quoted', 'accepted') or prep_minutes is not null
  )
);

create index prescription_requests_customer_id_created_at_idx on public.prescription_requests (customer_id, created_at desc);
create index prescription_requests_store_id_status_idx on public.prescription_requests (store_id, status);
create index prescription_requests_zone_id_idx on public.prescription_requests (zone_id);
create index prescription_requests_address_id_idx on public.prescription_requests (address_id);

comment on column public.prescription_requests.number is 'the order of an accepted quote takes the same number.';
comment on column public.prescription_requests.status is
  'declined: the customer refused the quote. rejected: the pharmacy could not help. cancelled: the customer stopped before the quote.';
comment on column public.prescription_requests.prep_minutes is
  'written with the quote. the order of an accepted quote starts as accepted at once, and needs it.';
comment on column public.prescription_requests.address_id is
  'the pharmacy sees this id but cannot read the address. null after the customer deletes the address.';

create table public.prescription_images (
  request_id uuid not null references public.prescription_requests (id),
  image_path text not null references public.media (path),
  created_at timestamptz not null default now(),
  primary key (request_id, image_path)
);

create index prescription_images_image_path_idx on public.prescription_images (image_path);

create table public.prescription_quote_items (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.prescription_requests (id),
  name text not null check (private.trim_whitespace(name) <> '' and char_length(name) <= 100),
  pieces integer not null check (pieces > 0),
  is_available boolean not null default true,
  unit_price_cents integer check (unit_price_cents > 0),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint prescription_quote_items_available_has_price check (is_available = (unit_price_cents is not null))
);

create index prescription_quote_items_request_id_position_idx on public.prescription_quote_items (request_id, position);

alter table public.prescription_requests enable row level security;
alter table public.prescription_images enable row level security;
alter table public.prescription_quote_items enable row level security;

create function private.guard_prescription_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'invalid_status_transition' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.status <> old.status and not (
    case old.status
      when 'pending' then new.status in ('quoted', 'rejected', 'cancelled')
      when 'quoted' then new.status in ('accepted', 'declined')
      else false
    end
  ) then
    raise exception 'invalid_status_transition' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger set_updated_at before update on public.prescription_requests
for each row execute function private.set_updated_at();
create trigger guard_status before insert or update of status on public.prescription_requests
for each row execute function private.guard_prescription_status();
create trigger check_image before insert or update of image_path on public.prescription_images
for each row execute function private.check_media('image_path', 'prescription');

-- privileges: everything is written by functions.

grant select on public.prescription_requests, public.prescription_images, public.prescription_quote_items to authenticated;

-- policies

create policy "customer and pharmacy read the request, admin all"
on public.prescription_requests for select
to authenticated
using (
  customer_id = (select auth.uid())
  or store_id = (select private.my_store_id())
  or (select private.has_role('admin'))
);

-- the subqueries follow the policy of prescription_requests.
create policy "read the images of the requests you read"
on public.prescription_images for select
to authenticated
using (exists (select 1 from public.prescription_requests as r where r.id = request_id));

create policy "read the quotes of the requests you read"
on public.prescription_quote_items for select
to authenticated
using (exists (select 1 from public.prescription_requests as r where r.id = request_id));
