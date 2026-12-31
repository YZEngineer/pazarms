-- Until when the product is shown as promoted. Decided by its store app.
ALTER TABLE products ADD COLUMN promoted_until timestamptz;
CREATE INDEX products_promoted ON products (promoted_until) WHERE promoted_until IS NOT NULL;
-- Four more categories. One the admin already made with the same name keeps its own Turkish name and gets the picture.
INSERT INTO categories (name, name_tr, slug, sort_order, picture) VALUES
  ('ملابس', 'Giyim', 'ملابس', 9, 'clothes'),
  ('أحذية', 'Ayakkabı', 'أحذية', 10, 'shoes'),
  ('عطور', 'Parfüm', 'عطور', 11, 'perfume'),
  ('أدوات منزلية', 'Ev gereçleri', 'أدوات-منزلية', 12, 'home')
ON CONFLICT (name) DO UPDATE SET picture = excluded.picture, name_tr = coalesce(categories.name_tr, excluded.name_tr);
