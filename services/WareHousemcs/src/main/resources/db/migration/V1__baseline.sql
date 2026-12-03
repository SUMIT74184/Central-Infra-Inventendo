-- Baseline schema (V1): generated from the JPA entities as of commit 7696128.
-- Existing databases created by Hibernate's ddl-auto=update are baselined at V1
-- (spring.flyway.baseline-on-migrate=true) and skip this script.
-- Every schema change from now on goes in a new V<n>__<description>.sql file.

CREATE TABLE warehouse (
    active boolean NOT NULL,
    capacity double precision NOT NULL,
    current_utilization double precision NOT NULL,
    staff_count integer,
    zones_count integer,
    created_at timestamp(6) without time zone,
    id bigint NOT NULL,
    updated_at timestamp(6) without time zone,
    type character varying(50),
    address character varying(255),
    city character varying(255),
    contact_number character varying(255),
    country character varying(255),
    email character varying(255),
    location character varying(255) NOT NULL,
    manager_name character varying(255) NOT NULL,
    name character varying(255) NOT NULL,
    state character varying(255),
    status character varying(255) NOT NULL,
    tenant_id character varying(255) NOT NULL,
    warehouse_code character varying(255) NOT NULL,
    zip_code character varying(255)
);

CREATE SEQUENCE warehouse_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE warehouse_id_seq OWNED BY warehouse.id;

CREATE TABLE warehouse_zones (
    active boolean,
    capacity double precision NOT NULL,
    id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    description character varying(255),
    name character varying(255) NOT NULL,
    tenant_id character varying(255) NOT NULL,
    type character varying(255) NOT NULL,
    zone_code character varying(255) NOT NULL
);

CREATE SEQUENCE warehouse_zones_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE warehouse_zones_id_seq OWNED BY warehouse_zones.id;

ALTER TABLE ONLY warehouse ALTER COLUMN id SET DEFAULT nextval('warehouse_id_seq'::regclass);

ALTER TABLE ONLY warehouse_zones ALTER COLUMN id SET DEFAULT nextval('warehouse_zones_id_seq'::regclass);

ALTER TABLE ONLY warehouse
    ADD CONSTRAINT warehouse_pkey PRIMARY KEY (id);

ALTER TABLE ONLY warehouse
    ADD CONSTRAINT warehouse_warehouse_code_key UNIQUE (warehouse_code);

ALTER TABLE ONLY warehouse_zones
    ADD CONSTRAINT warehouse_zones_pkey PRIMARY KEY (id);

ALTER TABLE ONLY warehouse_zones
    ADD CONSTRAINT fkjnyde922stw5ksw8ncugcvhnq FOREIGN KEY (warehouse_id) REFERENCES warehouse(id);

