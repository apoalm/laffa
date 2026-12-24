-- who may open a private file.

create function public.can_read_media(p_path text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    -- owners and admins. the policy of media hides everything else, and a file that never arrived cannot be opened.
    exists (
      select 1 from public.media as m where m.path = p_path and m.uploaded_at is not null
    )
    -- a linked file was uploaded: check_media makes sure. each table below shows only the rows the caller may read.
    or exists (select 1 from public.prescription_images as i where i.image_path = p_path)
    or exists (select 1 from public.service_request_photos as p where p.photo_path = p_path)
    -- a driver reads the items of the order too, so the pharmacy is named here.
    or exists (
      select 1
      from public.order_items as i
      join public.orders as o on o.id = i.order_id
      where i.prescription_path = p_path
        and o.store_id = (select private.my_store_id())
    );
$$;

comment on function public.can_read_media(text) is
  'security invoker on purpose: the policies of the tables decide. the signed-media-url edge function calls it with the token of the user.';

grant execute on function public.can_read_media(text) to authenticated;
