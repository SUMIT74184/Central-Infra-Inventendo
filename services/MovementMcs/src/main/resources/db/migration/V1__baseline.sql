-- Baseline schema (V1): generated from the JPA entities as of commit 7696128.
-- Existing databases created by Hibernate's ddl-auto=update are baselined at V1
-- (spring.flyway.baseline-on-migrate=true) and skip this script.
-- Every schema change from now on goes in a new V<n>__<description>.sql file.

CREATE TABLE movement_tracking (
    latitude double precision NOT NULL,
    longitude double precision NOT NULL,
    id bigint NOT NULL,
    movement_id bigint NOT NULL,
    "timestamp" timestamp(6) without time zone NOT NULL,
    status character varying(255) NOT NULL
);

CREATE SEQUENCE movement_tracking_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE movement_tracking_id_seq OWNED BY movement_tracking.id;

CREATE TABLE stock_movements (
    quantity integer NOT NULL,
    unit_price numeric(10,2),
    created_at timestamp(6) without time zone NOT NULL,
    id bigint NOT NULL,
    product_id bigint NOT NULL,
    updated_at timestamp(6) without time zone,
    version bigint,
    warehouse_id bigint NOT NULL,
    reason character varying(500),
    from_location character varying(255),
    idempotency_key character varying(255) NOT NULL,
    movement_type character varying(255) NOT NULL,
    performed_by character varying(255) NOT NULL,
    reference_number character varying(255),
    status character varying(255) NOT NULL,
    tenant_id character varying(255) NOT NULL,
    to_location character varying(255),
    CONSTRAINT stock_movements_movement_type_check CHECK (((movement_type)::text = ANY ((ARRAY['IN'::character varying, 'OUT'::character varying, 'TRANSFER'::character varying, 'ADJUSTMENT'::character varying, 'DAMAGED'::character varying, 'RETURNED'::character varying, 'RESERVED'::character varying])::text[]))),
    CONSTRAINT stock_movements_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'COMPLETED'::character varying, 'FAILED'::character varying, 'CANCELLED'::character varying])::text[])))
);

CREATE SEQUENCE stock_movements_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE stock_movements_id_seq OWNED BY stock_movements.id;

ALTER TABLE ONLY movement_tracking ALTER COLUMN id SET DEFAULT nextval('movement_tracking_id_seq'::regclass);

ALTER TABLE ONLY stock_movements ALTER COLUMN id SET DEFAULT nextval('stock_movements_id_seq'::regclass);

ALTER TABLE ONLY movement_tracking
    ADD CONSTRAINT movement_tracking_pkey PRIMARY KEY (id);

ALTER TABLE ONLY stock_movements
    ADD CONSTRAINT stock_movements_idempotency_key_key UNIQUE (idempotency_key);

ALTER TABLE ONLY stock_movements
    ADD CONSTRAINT stock_movements_pkey PRIMARY KEY (id);

CREATE INDEX idx_movement_timestamp ON movement_tracking USING btree (movement_id, "timestamp");

CREATE INDEX idx_tenant_created ON stock_movements USING btree (tenant_id, created_at);

CREATE INDEX idx_tenant_product ON stock_movements USING btree (tenant_id, product_id);

