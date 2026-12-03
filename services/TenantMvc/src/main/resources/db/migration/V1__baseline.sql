-- Baseline schema (V1): generated from the JPA entities as of commit 7696128.
-- Existing databases created by Hibernate's ddl-auto=update are baselined at V1
-- (spring.flyway.baseline-on-migrate=true) and skip this script.
-- Every schema change from now on goes in a new V<n>__<description>.sql file.

CREATE TABLE audit_events (
    created_at timestamp(6) without time zone,
    id bigint NOT NULL,
    details character varying(2000),
    action character varying(255),
    actor character varying(255),
    target character varying(255)
);

CREATE SEQUENCE audit_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE audit_events_id_seq OWNED BY audit_events.id;

CREATE TABLE organizations (
    active boolean NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    id bigint NOT NULL,
    updated_at timestamp(6) without time zone,
    org_code character varying(100) NOT NULL,
    contact_email character varying(255) NOT NULL,
    name character varying(255) NOT NULL
);

CREATE SEQUENCE organizations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE organizations_id_seq OWNED BY organizations.id;

CREATE TABLE platform_settings (
    ai_assistant_enabled boolean NOT NULL,
    allow_signups boolean NOT NULL,
    announcement_enabled boolean NOT NULL,
    maintenance_mode boolean NOT NULL,
    password_min_length integer NOT NULL,
    password_require_complexity boolean NOT NULL,
    trial_days integer NOT NULL,
    id bigint NOT NULL,
    updated_at timestamp(6) without time zone,
    announcement_message character varying(500),
    maintenance_message character varying(500),
    announcement_level character varying(255),
    default_tier character varying(255),
    platform_name character varying(255),
    support_email character varying(255),
    updated_by character varying(255),
    CONSTRAINT platform_settings_default_tier_check CHECK (((default_tier)::text = ANY ((ARRAY['BASIC'::character varying, 'STANDARD'::character varying, 'PREMIUM'::character varying, 'ENTERPRISE'::character varying])::text[])))
);

CREATE TABLE subscription_plans (
    advanced_analytics boolean NOT NULL,
    api_access boolean NOT NULL,
    api_calls_per_day integer NOT NULL,
    custom_integrations boolean NOT NULL,
    max_skus integer NOT NULL,
    max_storage_gb integer NOT NULL,
    max_tenants integer NOT NULL,
    max_users integer NOT NULL,
    max_warehouses integer NOT NULL,
    monthly_price integer NOT NULL,
    priority_support boolean NOT NULL,
    tier character varying(20) NOT NULL,
    features text,
    name character varying(255),
    CONSTRAINT subscription_plans_tier_check CHECK (((tier)::text = ANY ((ARRAY['BASIC'::character varying, 'STANDARD'::character varying, 'PREMIUM'::character varying, 'ENTERPRISE'::character varying])::text[])))
);

CREATE TABLE tenant (
    api_rate_limit integer,
    is_trial boolean,
    max_skus integer,
    max_storage_gb integer,
    max_users integer,
    max_warehouses integer,
    created_at timestamp(6) without time zone NOT NULL,
    id bigint NOT NULL,
    subscription_end_date timestamp(6) without time zone,
    subscription_start_date timestamp(6) without time zone,
    updated_at timestamp(6) without time zone,
    contact_phone character varying(20),
    status character varying(20) NOT NULL,
    subscription_tier character varying(20) NOT NULL,
    org_code character varying(50) NOT NULL,
    tenant_code character varying(50) NOT NULL,
    contact_email character varying(100) NOT NULL,
    database_schema character varying(100),
    address character varying(500),
    description character varying(500),
    metadata text,
    tenant_name character varying(255) NOT NULL,
    CONSTRAINT tenant_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'SUSPENDED'::character varying, 'PENDING_ACTIVATION'::character varying])::text[]))),
    CONSTRAINT tenant_subscription_tier_check CHECK (((subscription_tier)::text = ANY ((ARRAY['BASIC'::character varying, 'STANDARD'::character varying, 'PREMIUM'::character varying, 'ENTERPRISE'::character varying])::text[])))
);

CREATE SEQUENCE tenant_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE tenant_id_seq OWNED BY tenant.id;

ALTER TABLE ONLY audit_events ALTER COLUMN id SET DEFAULT nextval('audit_events_id_seq'::regclass);

ALTER TABLE ONLY organizations ALTER COLUMN id SET DEFAULT nextval('organizations_id_seq'::regclass);

ALTER TABLE ONLY tenant ALTER COLUMN id SET DEFAULT nextval('tenant_id_seq'::regclass);

ALTER TABLE ONLY audit_events
    ADD CONSTRAINT audit_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY organizations
    ADD CONSTRAINT organizations_org_code_key UNIQUE (org_code);

ALTER TABLE ONLY organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY platform_settings
    ADD CONSTRAINT platform_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY subscription_plans
    ADD CONSTRAINT subscription_plans_pkey PRIMARY KEY (tier);

ALTER TABLE ONLY tenant
    ADD CONSTRAINT tenant_pkey PRIMARY KEY (id);

ALTER TABLE ONLY tenant
    ADD CONSTRAINT tenant_tenant_code_key UNIQUE (tenant_code);

CREATE INDEX idx2kkq3ra1imsg4dgil0fq6j5pe ON audit_events USING btree (created_at);

