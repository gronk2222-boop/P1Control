ALTER TABLE erp_item_request ADD COLUMN completed boolean NOT NULL DEFAULT true;
ALTER TABLE erp_item_request ALTER COLUMN completed SET DEFAULT false;
