-- what a merchant may offer, what an item costs after a discount, and how an admin stops an offer.

create function private.discounted_cents(
  p_cents integer, p_type public.discount_type, p_percent integer, p_amount_cents integer
)
returns integer
language sql
immutable
set search_path = ''
as $$
  -- customers pay cash, so the price ends on a quarter of a pound.
  select greatest(
    least(
      round(
        case p_type
          when 'percent' then p_cents::numeric * (100 - p_percent) / 100
          else (p_cents - p_amount_cents)::numeric
        end / 25
      )::integer * 25,
      p_cents
    ),
    least(25, p_cents)
  );
$$;

comment on function private.discounted_cents(integer, public.discount_type, integer, integer) is
  'the price of one piece or one kilo after an offer: to the nearest quarter of a pound, never more than the price, never free. the app shows the same with discountedCents in packages/shared.';

create function private.check_offer()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.stopped_at is not null and not (select private.has_role('admin')) then
      raise exception 'offer_stopped' using errcode = 'P0001';
    end if;

    -- the price of an item may have fallen since. that must not keep the merchant from ending the offer.
    if (old.target, old.discount_type) = (new.target, new.discount_type)
      and (old.product_id, old.percent, old.amount_cents, old.min_order_cents)
        is not distinct from (new.product_id, new.percent, new.amount_cents, new.min_order_cents)
    then
      return new;
    end if;
  end if;

  if new.percent not between 1 and 99 then
    raise exception 'discount_invalid' using errcode = 'P0001';
  end if;

  if new.amount_cents >= new.min_order_cents
    or (
      new.target = 'product'
      and new.amount_cents >= (select p.price_cents from public.products as p where p.id = new.product_id)
    )
  then
    raise exception 'discount_too_big' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger check_offer before insert or update on public.offers
for each row execute function private.check_offer();

-- deleting a stopped offer and making it again would undo the decision of the admin.

create function private.keep_stopped_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- an item, a category or a store that is deleted takes its offers with it, and is gone by now.
  if exists (select 1 from public.stores as s where s.id = old.store_id)
    and (old.product_id is null or exists (select 1 from public.products as p where p.id = old.product_id))
    and (old.category_id is null or exists (select 1 from public.store_categories as c where c.id = old.category_id))
  then
    raise exception 'offer_stopped' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger keep_stopped_offer before delete on public.offers
for each row when (old.stopped_at is not null) execute function private.keep_stopped_offer();

create function public.stop_offer(p_offer_id uuid, p_stopped boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.has_role('admin')) or p_stopped is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  update public.offers as o
  set stopped_at = case when p_stopped then coalesce(o.stopped_at, now()) end
  where o.id = p_offer_id;
  if not found then
    raise exception 'offer_not_found' using errcode = 'P0001';
  end if;
end;
$$;

comment on function public.stop_offer(uuid, boolean) is
  'an admin stops an offer, or brings it back. the merchant cannot change or delete a stopped offer.';

grant execute on function public.stop_offer(uuid, boolean) to authenticated;
