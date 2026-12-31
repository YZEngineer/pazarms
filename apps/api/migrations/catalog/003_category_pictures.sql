-- A category keeps its own picture (apps/shop/public/kinds), instead of the newest product's photo.
ALTER TABLE categories ADD COLUMN picture varchar(40);
UPDATE categories c SET picture = x.picture FROM (VALUES
  ('بقالة', 'grocery'),
  ('خضار-وفواكه', 'greens'),
  ('ألبان-وأجبان', 'dairy'),
  ('مخبوزات-وحلويات', 'bakery'),
  ('بهارات-ومكسرات', 'spices'),
  ('ورد-ونباتات', 'flowers'),
  ('قرطاسية', 'paper'),
  ('منظفات', 'cleaning'),
  ('إلكترونيات', 'tech')
) AS x(slug, picture) WHERE c.slug = x.slug;
