-- Google answers 410 (unsubscribed or expired) for an address that it has just given out, now and then during its first seconds.
-- Measured on 2027-01-01: 6 of 15 new devices, none of them after 8 seconds. Somebody who turned notifications on a moment before an order
-- would be forgotten, and their screen would still say that they are on. So an address stays for its first hour, and one that is really dead
-- goes with the first message after it.

create or replace function public.forget_push_devices(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.push_devices as d where d.id = any (p_ids) and d.created_at < now() - interval '1 hour';
$$;

comment on function public.forget_push_devices(uuid[]) is
  'the browsers gave these addresses up. a new one stays, because google may say so by mistake. only the send-push edge function calls it.';
