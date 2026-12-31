-- Catalog: what visitors see, collected from every store app, plus what the platform itself decides
-- (categories, store approval, admins, API keys). No quantities, costs or owner accounts here.
CREATE TABLE categories (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(80) NOT NULL UNIQUE,
  name_tr varchar(80), -- falls back to name
  slug varchar(100) NOT NULL UNIQUE,
  sort_order int NOT NULL DEFAULT 0
);
CREATE TABLE stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source varchar(40) NOT NULL,           -- which app it came from: simple, inventory, erp...
  source_store_id varchar(100) NOT NULL, -- its id there
  name varchar(120) NOT NULL,
  slug varchar(140) NOT NULL UNIQUE,
  description varchar(2000),
  phone varchar(30),
  city varchar(80) NOT NULL,
  address varchar(300),
  latitude double precision,
  longitude double precision,
  logo_url varchar(500),
  status varchar(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Active', 'Inactive')), -- only an admin changes it
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_store_id),
  CONSTRAINT stores_location CHECK ((latitude IS NULL) = (longitude IS NULL))
);
CREATE INDEX stores_status_city ON stores (status, city);
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores ON DELETE CASCADE,
  source_product_id varchar(100) NOT NULL,
  name varchar(200) NOT NULL,
  description varchar(4000),
  price numeric(12,2) CHECK (price >= 0),
  is_available boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, source_product_id) -- sending the same product again can't duplicate it
);
CREATE INDEX products_created ON products (created_at DESC);
CREATE INDEX products_price ON products (price);
CREATE INDEX products_updated ON products (updated_at, id);
CREATE TABLE product_images (
  product_id uuid NOT NULL REFERENCES products ON DELETE CASCADE,
  position int NOT NULL,
  url varchar(500) NOT NULL,
  PRIMARY KEY (product_id, position)
);
CREATE TABLE product_categories (
  product_id uuid NOT NULL REFERENCES products ON DELETE CASCADE,
  category_id int NOT NULL REFERENCES categories ON DELETE RESTRICT,
  PRIMARY KEY (product_id, category_id)
);
CREATE INDEX product_categories_category ON product_categories (category_id);
CREATE TABLE admins (
  id uuid PRIMARY KEY,
  email varchar(254) NOT NULL UNIQUE,
  full_name varchar(120) NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES admins ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80) NOT NULL,
  source varchar(40), -- null: read only. Otherwise the key may write, and only this app's stores
  prefix varchar(20) NOT NULL, -- shown in the panel to tell keys apart
  key_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
