-- Pazar's database: the store app's tables (migrations/simple, run first), plus the stock. A change to those tables reaches both databases.
ALTER TABLE products ADD COLUMN barcode varchar(50), ADD COLUMN quantity int NOT NULL DEFAULT 0 CHECK (quantity >= 0);
CREATE UNIQUE INDEX products_barcode ON products (store_id, barcode);
-- Availability is never typed in here: it follows the stock.
CREATE FUNCTION available_from_stock() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.is_available := NEW.quantity > 0; RETURN NEW; END $$;
CREATE TRIGGER products_available BEFORE INSERT OR UPDATE ON products FOR EACH ROW EXECUTE FUNCTION available_from_stock();
