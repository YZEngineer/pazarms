-- Store app, kind 1: manual entry, no quantities, optional price. The source of truth for its own products.
CREATE TABLE users (
  id uuid PRIMARY KEY,
  email varchar(254) NOT NULL UNIQUE, -- stored lower-case
  full_name varchar(120) NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY, -- the cookie holds the token, never stored here
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE stores (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL UNIQUE REFERENCES users, -- one store per owner
  name varchar(120) NOT NULL,
  description varchar(2000),
  phone varchar(30),
  city varchar(80) NOT NULL,
  address varchar(300),
  latitude double precision,
  longitude double precision,
  logo_path varchar(100),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stores_location CHECK ((latitude IS NULL) = (longitude IS NULL))
);
CREATE TABLE products (
  id uuid PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES stores ON DELETE CASCADE,
  name varchar(200) NOT NULL,
  description varchar(4000),
  price numeric(12,2) CHECK (price >= 0), -- optional: a seller may hide the price
  is_available boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_store ON products (store_id, created_at DESC);
CREATE TABLE product_images (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products ON DELETE CASCADE,
  path varchar(100) NOT NULL, -- file name in storage, never the bytes
  sort_order int NOT NULL
);
CREATE INDEX product_images_product ON product_images (product_id);
CREATE TABLE product_categories (
  product_id uuid NOT NULL REFERENCES products ON DELETE CASCADE,
  category_id int NOT NULL, -- lives in the catalog database, so no foreign key
  PRIMARY KEY (product_id, category_id)
);
-- What still has to reach the catalog. Written in the same transaction as the change itself.
CREATE TABLE outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id uuid NOT NULL,
  product_id uuid, -- null: the store's own details changed
  attempts int NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_store ON outbox (store_id, id);
