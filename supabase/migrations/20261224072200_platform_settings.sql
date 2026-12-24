-- numbers of the business that only admins see. public settings are in app_settings.

create table public.platform_settings (
  id boolean primary key default true check (id),
  default_commission_bps integer not null default 1000 check (default_commission_bps between 0 and 10000),
  driver_fee_cents integer not null default 300 check (driver_fee_cents >= 0),
  subscription_cents integer check (subscription_cents > 0),
  free_months smallint not null default 2 check (free_months >= 0),
  merchant_response_minutes smallint not null default 10 check (merchant_response_minutes > 0),
  driver_accept_minutes smallint not null default 10 check (driver_accept_minutes > 0),
  craftsman_accept_minutes smallint not null default 30 check (craftsman_accept_minutes > 0),
  complaint_hours smallint not null default 24 check (complaint_hours > 0),
  review_days smallint not null default 7 check (review_days > 0),
  failed_orders_alert smallint not null default 3 check (failed_orders_alert > 0),
  updated_at timestamptz not null default now()
);

comment on table public.platform_settings is 'one row, for admins only.';
comment on column public.platform_settings.default_commission_bps is '100 is 1%. store_terms can set another rate for one store.';
comment on column public.platform_settings.subscription_cents is 'null until the admin decides the monthly price of a craftsman.';

insert into public.platform_settings default values;

alter table public.platform_settings enable row level security;

create trigger set_updated_at before update on public.platform_settings
for each row execute function private.set_updated_at();

grant select on public.platform_settings to authenticated;
grant update (
  default_commission_bps, driver_fee_cents, subscription_cents, free_months, merchant_response_minutes,
  driver_accept_minutes, craftsman_accept_minutes, complaint_hours, review_days, failed_orders_alert
) on public.platform_settings to authenticated;

create policy "admin reads platform settings"
on public.platform_settings for select
to authenticated
using ((select private.has_role('admin')));

create policy "admin updates platform settings"
on public.platform_settings for update
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));
