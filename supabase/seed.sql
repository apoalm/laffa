-- WARNING: data for trying things out, on laffa-dev and in CI only. never run it on laffa-prod.
-- it runs with `supabase db push --include-seed`, and may run again without repeating anything.

-- example zones from the design of the cart. the real ones are added from the admin dashboard.
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, position)
select c.id, z.name_ar, z.name_en, z.fee, z.position
from public.centers as c
cross join (values
  ('الحمراء', 'El Hamra', 1500, 1),
  ('حي الجمهورية', 'El Gomhoreya', 1500, 2),
  ('الشرقية', 'El Sharqeya', 1500, 3),
  ('المحطة', 'El Mahatta', 2000, 4),
  ('الغربية', 'El Gharbeya', 2000, 5),
  ('نزلة الشيخ', 'Nazlet El Sheikh', 2500, 6)
) as z (name_ar, name_en, fee, position)
where c.slug = 'el-qusiya'
  and not exists (
    select 1 from public.zones as existing
    where existing.center_id = c.id and existing.name_en = z.name_en
  );
