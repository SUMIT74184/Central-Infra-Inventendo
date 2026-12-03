-- Baseline schema (V1): generated from the JPA entities as of commit 7696128.
-- Existing databases created by Hibernate's ddl-auto=update are baselined at V1
-- (spring.flyway.baseline-on-migrate=true) and skip this script.
-- Every schema change from now on goes in a new V<n>__<description>.sql file.

CREATE TABLE inventory (
    max_stock_level integer NOT NULL,
    quantity integer NOT NULL,
    reorder_level integer NOT NULL,
    reserved_quantity integer NOT NULL,
    unit_price numeric(10,2) NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    id bigint NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    version bigint,
    location character varying(50),
    category character varying(100),
    sku character varying(100) NOT NULL,
    warehouse_name character varying(100),
    description character varying(255) NOT NULL,
    inventory_status character varying(255),
    product_name character varying(255) NOT NULL,
    tenant_id character varying(255) NOT NULL,
    warehouse_id character varying(255) NOT NULL
);

CREATE SEQUENCE inventory_seq
    START WITH 1
    INCREMENT BY 50
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE ONLY inventory
    ADD CONSTRAINT inventory_pkey PRIMARY KEY (id);

ALTER TABLE ONLY inventory
    ADD CONSTRAINT inventory_sku_key UNIQUE (sku);

CREATE INDEX idx_sku ON inventory USING btree (sku);

CREATE INDEX idx_warehouse ON inventory USING btree (warehouse_id);

