-- the data every project starts with, production included.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select results_eq(
  $$select g.slug, g.name_ar, g.name_en, c.slug, c.name_ar, c.name_en, c.status::text
    from public.centers as c join public.governorates as g on g.id = c.governorate_id
    order by c.position$$,
  $$values
    ('assiut', 'أسيوط', 'Assiut', 'el-qusiya', 'القوصية', 'El Qusiya', 'active'),
    ('assiut', 'أسيوط', 'Assiut', 'manfalut', 'منفلوط', 'Manfalut', 'coming_soon'),
    ('assiut', 'أسيوط', 'Assiut', 'dairut', 'ديروط', 'Dairut', 'coming_soon')$$,
  'Assiut starts with El Qusiya open, and Manfalut and Dairut coming soon'
);
select results_eq(
  $$select slug, name_ar, name_en, kind::text, color::text, icon, is_returnable from public.sections order by position$$,
  $$values
    ('restaurants', 'مطاعم', 'Restaurants', 'products', 'yellow', 'utensils', false),
    ('supermarket', 'سوبر ماركت', 'Supermarket', 'products', 'orange', 'shopping-cart', true),
    ('meat-poultry', 'لحوم ودواجن', 'Meat & poultry', 'products', 'purple', 'drumstick', true),
    ('pharmacies', 'صيدليات', 'Pharmacies', 'products', 'teal', 'pill', true),
    ('fruit-veg', 'فاكهة وخضروات', 'Fruit & veg', 'products', 'yellow', 'apple', true),
    ('cleaning', 'منظفات', 'Cleaning', 'products', 'teal', 'spray-can', true),
    ('beauty', 'مستحضرات تجميل', 'Beauty', 'products', 'purple', 'sparkle', true),
    ('phone-accessories', 'إكسسوارات موبايل', 'Phone accessories', 'products', 'orange', 'smartphone', true),
    ('spices-herbs', 'عطارة', 'Spices & herbs', 'products', 'yellow', 'leaf', true),
    ('home-services', 'صنايعية', 'Home services', 'service', 'teal', 'wrench', null)$$,
  'the ten sections, in the order of the home page'
);
select results_eq(
  $$select c.slug, count(*) from public.center_sections as cs join public.centers as c on c.id = cs.center_id
    group by c.slug order by c.slug$$,
  $$values ('dairut', 10::bigint), ('el-qusiya', 10), ('manfalut', 10)$$, 'every section is enabled in every center'
);
select results_eq(
  $$select slug, name_ar, name_en, icon from public.trades order by position$$,
  $$values
    ('plumber', 'سباك', 'Plumber', 'droplet'),
    ('electrician', 'كهربائي', 'Electrician', 'zap'),
    ('carpenter', 'نجار', 'Carpenter', 'hammer'),
    ('painter', 'نقاش', 'Painter', 'paint-roller'),
    ('ac-repair', 'تكييف', 'AC repair', 'snowflake'),
    ('aluminium', 'ألوميتال', 'Aluminium', 'grid-2x2'),
    ('appliance-repair', 'صيانة أجهزة', 'Appliance repair', 'washing-machine'),
    ('satellite', 'دش ورسيفر', 'Satellite', 'satellite-dish')$$,
  'the eight trades, in the order of the request page'
);

select * from finish();
rollback;
