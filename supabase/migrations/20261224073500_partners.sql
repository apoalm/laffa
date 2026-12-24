-- partners: the review of their documents, drivers and craftsmen.
-- a row here does not let anybody work. profiles.status does.

create type public.subscription_status as enum ('trial', 'active', 'expired');

create table public.partner_applications (
  profile_id uuid primary key references public.profiles (id),
  id_card_front_path text references public.media (path),
  id_card_back_path text references public.media (path),
  selfie_path text references public.media (path),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id),
  rejection_reason text,
  updated_at timestamptz not null default now()
);

create index partner_applications_id_card_front_path_idx on public.partner_applications (id_card_front_path);
create index partner_applications_id_card_back_path_idx on public.partner_applications (id_card_back_path);
create index partner_applications_selfie_path_idx on public.partner_applications (selfie_path);
create index partner_applications_reviewed_by_idx on public.partner_applications (reviewed_by);

create table public.drivers (
  profile_id uuid primary key references public.profiles (id),
  center_id bigint not null references public.centers (id),
  is_available boolean not null default false,
  free_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index drivers_center_id_idx on public.drivers (center_id);

comment on column public.drivers.free_until is 'laffa takes no fee for orders before this time. null means no free period.';

create table public.craftsmen (
  profile_id uuid primary key references public.profiles (id),
  center_id bigint not null references public.centers (id),
  photo_path text references public.media (path),
  is_available boolean not null default false,
  rating_sum integer not null default 0 check (rating_sum >= 0),
  rating_count integer not null default 0 check (rating_count >= 0),
  rating_avg numeric(2, 1) generated always as (
    case when rating_count > 0 then round(rating_sum::numeric / rating_count, 1) end
  ) stored,
  completed_jobs integer not null default 0 check (completed_jobs >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index craftsmen_center_id_idx on public.craftsmen (center_id);
create index craftsmen_photo_path_idx on public.craftsmen (photo_path);

comment on table public.craftsmen is
  'what the customer of an accepted request sees. the subscription is in its own table, because customers must not see it.';

create table public.craftsman_trades (
  craftsman_id uuid not null references public.craftsmen (profile_id) on delete cascade,
  trade_id bigint not null references public.trades (id),
  created_at timestamptz not null default now(),
  primary key (craftsman_id, trade_id)
);

create index craftsman_trades_trade_id_idx on public.craftsman_trades (trade_id);

create table public.craftsman_subscriptions (
  craftsman_id uuid primary key references public.craftsmen (profile_id) on delete cascade,
  status public.subscription_status not null default 'trial',
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.craftsman_subscriptions.ends_at is 'end of the free period, or of the last paid month.';

alter table public.partner_applications enable row level security;
alter table public.drivers enable row level security;
alter table public.craftsmen enable row level security;
alter table public.craftsman_trades enable row level security;
alter table public.craftsman_subscriptions enable row level security;

create trigger set_updated_at before update on public.partner_applications
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.drivers
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.craftsmen
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.craftsman_subscriptions
for each row execute function private.set_updated_at();

create trigger check_id_card_front before insert or update of id_card_front_path on public.partner_applications
for each row execute function private.check_media('id_card_front_path', 'id_card');
create trigger check_id_card_back before insert or update of id_card_back_path on public.partner_applications
for each row execute function private.check_media('id_card_back_path', 'id_card');
create trigger check_selfie before insert or update of selfie_path on public.partner_applications
for each row execute function private.check_media('selfie_path', 'selfie');
create trigger check_photo before insert or update of photo_path on public.craftsmen
for each row execute function private.check_media('photo_path', 'craftsman_photo');

-- privileges. columns that only an admin decides are changed by functions,
-- because admins and partners share the authenticated role.

grant select on
  public.partner_applications, public.drivers, public.craftsmen, public.craftsman_trades, public.craftsman_subscriptions
to authenticated;
grant update (is_available) on public.drivers to authenticated;
grant update (is_available) on public.craftsmen to authenticated;

-- policies

create policy "read own application, or all as admin"
on public.partner_applications for select
to authenticated
using (profile_id = (select auth.uid()) or (select private.has_role('admin')));

create policy "driver reads own row, admin all"
on public.drivers for select
to authenticated
using (
  (profile_id = (select auth.uid()) and (select private.has_role('driver')))
  or (select private.has_role('admin'))
);

create policy "driver updates own row"
on public.drivers for update
to authenticated
using (profile_id = (select auth.uid()) and (select private.has_role('driver')))
with check (profile_id = (select auth.uid()) and (select private.has_role('driver')));

create policy "craftsman reads own row, admin all"
on public.craftsmen for select
to authenticated
using (
  (profile_id = (select auth.uid()) and (select private.has_role('craftsman')))
  or (select private.has_role('admin'))
);

create policy "craftsman updates own row"
on public.craftsmen for update
to authenticated
using (profile_id = (select auth.uid()) and (select private.has_role('craftsman')))
with check (profile_id = (select auth.uid()) and (select private.has_role('craftsman')));

create policy "craftsman reads own trades, admin all"
on public.craftsman_trades for select
to authenticated
using (
  (craftsman_id = (select auth.uid()) and (select private.has_role('craftsman')))
  or (select private.has_role('admin'))
);

create policy "craftsman reads own subscription, admin all"
on public.craftsman_subscriptions for select
to authenticated
using (
  (craftsman_id = (select auth.uid()) and (select private.has_role('craftsman')))
  or (select private.has_role('admin'))
);
