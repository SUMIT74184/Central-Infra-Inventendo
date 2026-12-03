-- Baseline schema (V1): generated from the JPA entities as of commit 7696128.
-- Existing databases created by Hibernate's ddl-auto=update are baselined at V1
-- (spring.flyway.baseline-on-migrate=true) and skip this script.
-- Every schema change from now on goes in a new V<n>__<description>.sql file.

CREATE TABLE user_roles (
    role character varying(255),
    user_id character varying(255) NOT NULL,
    CONSTRAINT user_roles_role_check CHECK (((role)::text = ANY ((ARRAY['SUPER_ADMIN'::character varying, 'TENANT_ADMIN'::character varying, 'MANAGER'::character varying, 'STAFF'::character varying, 'VIEWER'::character varying])::text[])))
);

CREATE TABLE users (
    account_non_locked boolean NOT NULL,
    enabled boolean NOT NULL,
    created_at timestamp(6) without time zone,
    updated_at timestamp(6) without time zone,
    email character varying(255) NOT NULL,
    first_name character varying(255) NOT NULL,
    id character varying(255) NOT NULL,
    last_name character varying(255) NOT NULL,
    oauth2id character varying(255),
    org_id character varying(255),
    password character varying(255) NOT NULL,
    profile_picture_url character varying(255),
    provider character varying(255) NOT NULL,
    tenant_id character varying(255),
    CONSTRAINT users_provider_check CHECK (((provider)::text = ANY ((ARRAY['LOCAL'::character varying, 'GOOGLE'::character varying, 'FACEBOOK'::character varying, 'APPLE'::character varying])::text[])))
);

ALTER TABLE ONLY users
    ADD CONSTRAINT users_email_key UNIQUE (email);

ALTER TABLE ONLY users
    ADD CONSTRAINT users_oauth2id_key UNIQUE (oauth2id);

ALTER TABLE ONLY users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY user_roles
    ADD CONSTRAINT fkhfh9dx7w3ubf1co1vdev94g3f FOREIGN KEY (user_id) REFERENCES users(id);

