-- the data every project starts with, production included. admins change it from their dashboard afterwards.
-- data for trying things out is in supabase/seed.sql, which never reaches production.

insert into public.governorates (slug, name_ar, name_en, position) values
  ('assiut', 'أسيوط', 'Assiut', 1);

insert into public.centers (governorate_id, slug, name_ar, name_en, status, position)
select g.id, c.slug, c.name_ar, c.name_en, c.status::public.center_status, c.position
from public.governorates as g
cross join (values
  ('el-qusiya', 'القوصية', 'El Qusiya', 'active', 1),
  ('manfalut', 'منفلوط', 'Manfalut', 'coming_soon', 2),
  ('dairut', 'ديروط', 'Dairut', 'coming_soon', 3)
) as c (slug, name_ar, name_en, status, position)
where g.slug = 'assiut';

insert into public.sections (slug, name_ar, name_en, kind, color, icon, is_returnable, position) values
  ('restaurants', 'مطاعم', 'Restaurants', 'products', 'yellow', 'utensils', false, 1),
  ('supermarket', 'سوبر ماركت', 'Supermarket', 'products', 'orange', 'shopping-cart', true, 2),
  ('meat-poultry', 'لحوم ودواجن', 'Meat & poultry', 'products', 'purple', 'drumstick', true, 3),
  ('pharmacies', 'صيدليات', 'Pharmacies', 'products', 'teal', 'pill', true, 4),
  ('fruit-veg', 'فاكهة وخضروات', 'Fruit & veg', 'products', 'yellow', 'apple', true, 5),
  ('cleaning', 'منظفات', 'Cleaning', 'products', 'teal', 'spray-can', true, 6),
  ('beauty', 'مستحضرات تجميل', 'Beauty', 'products', 'purple', 'sparkle', true, 7),
  ('phone-accessories', 'إكسسوارات موبايل', 'Phone accessories', 'products', 'orange', 'smartphone', true, 8),
  ('spices-herbs', 'عطارة', 'Spices & herbs', 'products', 'yellow', 'leaf', true, 9),
  ('home-services', 'صنايعية', 'Home services', 'service', 'teal', 'wrench', null, 10);

insert into public.center_sections (center_id, section_id)
select c.id, s.id from public.centers as c cross join public.sections as s;

insert into public.trades (slug, name_ar, name_en, icon, position) values
  ('plumber', 'سباك', 'Plumber', 'droplet', 1),
  ('electrician', 'كهربائي', 'Electrician', 'zap', 2),
  ('carpenter', 'نجار', 'Carpenter', 'hammer', 3),
  ('painter', 'نقاش', 'Painter', 'paint-roller', 4),
  ('ac-repair', 'تكييف', 'AC repair', 'snowflake', 5),
  ('aluminium', 'ألوميتال', 'Aluminium', 'grid-2x2', 6),
  ('appliance-repair', 'صيانة أجهزة', 'Appliance repair', 'washing-machine', 7),
  ('satellite', 'دش ورسيفر', 'Satellite', 'satellite-dish', 8);
