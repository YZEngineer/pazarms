-- Each store may promote one product for 24 hours, once in seven days. A row stays when its product is deleted, so the week still counts.
CREATE TABLE promotions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES stores ON DELETE CASCADE,
  product_id uuid REFERENCES products ON DELETE SET NULL,
  starts_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX promotions_store ON promotions (store_id, starts_at DESC);
CREATE INDEX promotions_product ON promotions (product_id);
