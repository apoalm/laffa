-- reviews after a delivery or a job, and complaints.
-- the reviewer is not named here by id, because guests read these tables. the order or the request knows the customer.

create type public.complaint_kind as enum ('missing_item', 'wrong_item', 'quality', 'delay', 'refund_refused', 'other');
create type public.complaint_status as enum ('open', 'resolved', 'rejected');

create table public.store_reviews (
  order_id uuid primary key references public.orders (id),
  store_id uuid not null references public.stores (id),
  reviewer_name text not null,
  stars smallint not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  reply text check (char_length(reply) <= 1000),
  replied_at timestamptz,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint store_reviews_reply_has_its_time check ((reply is null) = (replied_at is null))
);

create index store_reviews_store_id_created_at_idx on public.store_reviews (store_id, created_at desc);

comment on column public.store_reviews.reviewer_name is 'first name only, copied when the review is written.';
comment on column public.store_reviews.is_hidden is 'an admin hid the review. its stars still count.';

create table public.driver_reviews (
  order_id uuid primary key references public.orders (id),
  driver_id uuid not null references public.profiles (id),
  stars smallint not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);

create index driver_reviews_driver_id_created_at_idx on public.driver_reviews (driver_id, created_at desc);

comment on table public.driver_reviews is 'for admins only. neither the driver nor the customer reads it.';

create table public.craftsman_reviews (
  request_id uuid primary key references public.service_requests (id),
  craftsman_id uuid not null references public.craftsmen (profile_id),
  reviewer_name text not null,
  stars smallint not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  reply text check (char_length(reply) <= 1000),
  replied_at timestamptz,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint craftsman_reviews_reply_has_its_time check ((reply is null) = (replied_at is null))
);

create index craftsman_reviews_craftsman_id_created_at_idx on public.craftsman_reviews (craftsman_id, created_at desc);

create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id),
  order_id uuid references public.orders (id),
  service_request_id uuid references public.service_requests (id),
  kind public.complaint_kind not null,
  description text not null check (private.trim_whitespace(description) <> '' and char_length(description) <= 1000),
  status public.complaint_status not null default 'open',
  resolution text check (char_length(resolution) <= 1000),
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint complaints_is_about_one_thing check (num_nonnulls(order_id, service_request_id) = 1),
  constraint complaints_resolution_matches_status check ((status = 'open') = (resolved_at is null))
);

create index complaints_reporter_id_created_at_idx on public.complaints (reporter_id, created_at desc);
create index complaints_status_created_at_idx on public.complaints (status, created_at);
create index complaints_order_id_idx on public.complaints (order_id);
create index complaints_service_request_id_idx on public.complaints (service_request_id);
create index complaints_resolved_by_idx on public.complaints (resolved_by);

comment on column public.complaints.resolution is 'the answer of the admin. the reporter reads it.';

create table public.complaint_photos (
  complaint_id uuid not null references public.complaints (id),
  photo_path text not null references public.media (path),
  created_at timestamptz not null default now(),
  primary key (complaint_id, photo_path)
);

create index complaint_photos_photo_path_idx on public.complaint_photos (photo_path);

-- refunds and compensations of a complaint.
alter table public.wallet_entries add foreign key (complaint_id) references public.complaints (id);
create index wallet_entries_complaint_id_idx on public.wallet_entries (complaint_id);

alter table public.store_reviews enable row level security;
alter table public.driver_reviews enable row level security;
alter table public.craftsman_reviews enable row level security;
alter table public.complaints enable row level security;
alter table public.complaint_photos enable row level security;

-- triggers

create function private.add_store_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.stores as s
  set rating_sum = s.rating_sum + new.stars, rating_count = s.rating_count + 1
  where s.id = new.store_id;
  return null;
end;
$$;

create function private.add_craftsman_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.craftsmen as c
  set rating_sum = c.rating_sum + new.stars, rating_count = c.rating_count + 1
  where c.profile_id = new.craftsman_id;
  return null;
end;
$$;

create trigger add_rating after insert on public.store_reviews
for each row execute function private.add_store_rating();
create trigger add_rating after insert on public.craftsman_reviews
for each row execute function private.add_craftsman_rating();
create trigger set_updated_at before update on public.complaints
for each row execute function private.set_updated_at();
create trigger check_photo before insert or update of photo_path on public.complaint_photos
for each row execute function private.check_media('photo_path', 'complaint_photo');

-- privileges: everything is written by functions.

grant select on public.store_reviews to anon, authenticated;
grant select on public.driver_reviews, public.craftsman_reviews, public.complaints, public.complaint_photos to authenticated;

-- policies

create policy "anyone reads shown reviews of public stores"
on public.store_reviews for select
to anon, authenticated
using (not is_hidden and store_id in (select private.public_store_ids()));

create policy "merchant and reviewer read the review, admin all"
on public.store_reviews for select
to authenticated
using (
  store_id = (select private.my_store_id())
  or exists (select 1 from public.orders as o where o.id = order_id and o.customer_id = (select auth.uid()))
  or (select private.has_role('admin'))
);

create policy "admin reads driver reviews"
on public.driver_reviews for select
to authenticated
using ((select private.has_role('admin')));

create policy "craftsman and customers of the craftsman read reviews, admin all"
on public.craftsman_reviews for select
to authenticated
using (
  (craftsman_id = (select auth.uid()) and (select private.has_role('craftsman')))
  or exists (
    select 1 from public.service_requests as r
    where r.customer_id = (select auth.uid())
      and (r.id = request_id or (r.craftsman_id = craftsman_reviews.craftsman_id and not is_hidden))
  )
  or (select private.has_role('admin'))
);

create policy "read own complaints, or all as admin"
on public.complaints for select
to authenticated
using (
  (reporter_id = (select auth.uid()) and (select private.is_active()))
  or (select private.has_role('admin'))
);

-- the subquery follows the policy of complaints.
create policy "read the photos of the complaints you read"
on public.complaint_photos for select
to authenticated
using (exists (select 1 from public.complaints as c where c.id = complaint_id));
