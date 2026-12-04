-- Warehouse codes are chosen by each business, so they only need to be unique within a tenant.
-- The global constraint stopped two businesses from both having a warehouse "WH-01".
ALTER TABLE warehouse DROP CONSTRAINT IF EXISTS warehouse_warehouse_code_key;
ALTER TABLE warehouse ADD CONSTRAINT uk_warehouse_tenant_code UNIQUE (tenant_id, warehouse_code);
