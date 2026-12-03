-- Baseline schema (V1): generated from the JPA entities as of commit 7696128.
-- Existing databases created by Hibernate's ddl-auto=update are baselined at V1
-- (spring.flyway.baseline-on-migrate=true) and skip this script.
-- Every schema change from now on goes in a new V<n>__<description>.sql file.

CREATE TABLE agent_runs (
    actions_taken integer,
    items_processed integer,
    duration_ms bigint,
    id bigint NOT NULL,
    started_at timestamp(6) without time zone NOT NULL,
    status character varying(20) NOT NULL,
    trigger_type character varying(20) NOT NULL,
    agent_key character varying(50) NOT NULL,
    org_id character varying(100),
    tenant_id character varying(100),
    message character varying(1000)
);

CREATE SEQUENCE agent_runs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE agent_runs_id_seq OWNED BY agent_runs.id;

CREATE TABLE alert_rules (
    enabled boolean NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    id bigint NOT NULL,
    updated_at timestamp(6) without time zone,
    severity character varying(20) NOT NULL,
    name character varying(200) NOT NULL,
    targets character varying(200),
    action character varying(300),
    condition text NOT NULL,
    tenant_id character varying(255) NOT NULL
);

CREATE SEQUENCE alert_rules_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE alert_rules_id_seq OWNED BY alert_rules.id;

CREATE TABLE alerts (
    notification_sent boolean NOT NULL,
    acknowledged_at timestamp(6) without time zone,
    created_at timestamp(6) without time zone NOT NULL,
    id bigint NOT NULL,
    resolved_at timestamp(6) without time zone,
    updated_at timestamp(6) without time zone,
    title character varying(500) NOT NULL,
    acknowledged_by character varying(255),
    alert_type character varying(255) NOT NULL,
    message text,
    metadata text,
    resolved_by character varying(255),
    severity character varying(255) NOT NULL,
    source_id character varying(255),
    source_service character varying(255) NOT NULL,
    status character varying(255) NOT NULL,
    tenant_id character varying(255) NOT NULL,
    CONSTRAINT alerts_alert_type_check CHECK (((alert_type)::text = ANY ((ARRAY['LOW_STOCK'::character varying, 'OUT_OF_STOCK'::character varying, 'ORDER_FAILED'::character varying, 'PAYMENT_FAILED'::character varying, 'WAREHOUSE_ISSUE'::character varying, 'BILLING_OVERDUE'::character varying, 'MOVEMENT_ANOMALY'::character varying, 'SYSTEM_ERROR'::character varying, 'THRESHOLD_BREACH'::character varying, 'INVOICE_GENERATED'::character varying])::text[]))),
    CONSTRAINT alerts_severity_check CHECK (((severity)::text = ANY ((ARRAY['LOW'::character varying, 'MEDIUM'::character varying, 'HIGH'::character varying, 'CRITICAL'::character varying])::text[]))),
    CONSTRAINT alerts_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'ACKNOWLEDGED'::character varying, 'RESOLVED'::character varying, 'IGNORED'::character varying])::text[])))
);

CREATE SEQUENCE alerts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE alerts_id_seq OWNED BY alerts.id;

CREATE TABLE smart_agent_settings (
    enabled boolean NOT NULL,
    id bigint NOT NULL,
    updated_at timestamp(6) without time zone,
    agent_key character varying(50) NOT NULL,
    org_id character varying(100) NOT NULL
);

CREATE SEQUENCE smart_agent_settings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE smart_agent_settings_id_seq OWNED BY smart_agent_settings.id;

CREATE TABLE workflow_actions (
    id bigint NOT NULL,
    workflow_id bigint NOT NULL,
    action_type character varying(50) NOT NULL,
    parameters_json text NOT NULL
);

CREATE SEQUENCE workflow_actions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE workflow_actions_id_seq OWNED BY workflow_actions.id;

CREATE TABLE workflow_agents (
    enabled boolean NOT NULL,
    priority integer,
    created_at timestamp(6) without time zone,
    id bigint NOT NULL,
    updated_at timestamp(6) without time zone,
    trigger_type character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    org_id character varying(100) NOT NULL,
    tenant_id character varying(100),
    description character varying(255),
    scope_json text
);

CREATE SEQUENCE workflow_agents_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE workflow_agents_id_seq OWNED BY workflow_agents.id;

CREATE TABLE workflow_conditions (
    id bigint NOT NULL,
    workflow_id bigint NOT NULL,
    operator character varying(20) NOT NULL,
    field_name character varying(100) NOT NULL,
    expected_value character varying(255) NOT NULL
);

CREATE SEQUENCE workflow_conditions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE workflow_conditions_id_seq OWNED BY workflow_conditions.id;

CREATE TABLE workflow_runs (
    actions_executed integer,
    execution_duration_ms integer,
    matched boolean NOT NULL,
    executed_at timestamp(6) without time zone NOT NULL,
    id bigint NOT NULL,
    workflow_id bigint NOT NULL,
    status character varying(20) NOT NULL,
    event_id character varying(100),
    org_id character varying(100) NOT NULL,
    tenant_id character varying(100),
    error_message text
);

CREATE SEQUENCE workflow_runs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE workflow_runs_id_seq OWNED BY workflow_runs.id;

ALTER TABLE ONLY agent_runs ALTER COLUMN id SET DEFAULT nextval('agent_runs_id_seq'::regclass);

ALTER TABLE ONLY alert_rules ALTER COLUMN id SET DEFAULT nextval('alert_rules_id_seq'::regclass);

ALTER TABLE ONLY alerts ALTER COLUMN id SET DEFAULT nextval('alerts_id_seq'::regclass);

ALTER TABLE ONLY smart_agent_settings ALTER COLUMN id SET DEFAULT nextval('smart_agent_settings_id_seq'::regclass);

ALTER TABLE ONLY workflow_actions ALTER COLUMN id SET DEFAULT nextval('workflow_actions_id_seq'::regclass);

ALTER TABLE ONLY workflow_agents ALTER COLUMN id SET DEFAULT nextval('workflow_agents_id_seq'::regclass);

ALTER TABLE ONLY workflow_conditions ALTER COLUMN id SET DEFAULT nextval('workflow_conditions_id_seq'::regclass);

ALTER TABLE ONLY workflow_runs ALTER COLUMN id SET DEFAULT nextval('workflow_runs_id_seq'::regclass);

ALTER TABLE ONLY agent_runs
    ADD CONSTRAINT agent_runs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY alert_rules
    ADD CONSTRAINT alert_rules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY alerts
    ADD CONSTRAINT alerts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY smart_agent_settings
    ADD CONSTRAINT smart_agent_settings_org_id_agent_key_key UNIQUE (org_id, agent_key);

ALTER TABLE ONLY smart_agent_settings
    ADD CONSTRAINT smart_agent_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY workflow_actions
    ADD CONSTRAINT workflow_actions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY workflow_agents
    ADD CONSTRAINT workflow_agents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY workflow_conditions
    ADD CONSTRAINT workflow_conditions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY workflow_runs
    ADD CONSTRAINT workflow_runs_pkey PRIMARY KEY (id);

CREATE INDEX idx_agent_runs_key_time ON agent_runs USING btree (agent_key, started_at);

CREATE INDEX idx_agent_runs_tenant ON agent_runs USING btree (tenant_id);

CREATE INDEX idx_created_at ON alerts USING btree (created_at);

CREATE INDEX idx_status ON alerts USING btree (status);

CREATE INDEX idx_tenant_id ON alerts USING btree (tenant_id);

CREATE INDEX idx_workflow_org ON workflow_agents USING btree (org_id);

CREATE INDEX idx_workflow_runs_history ON workflow_runs USING btree (workflow_id, executed_at);

CREATE INDEX idx_workflow_trigger ON workflow_agents USING btree (trigger_type, enabled);

ALTER TABLE ONLY workflow_actions
    ADD CONSTRAINT fkdls3v21pexd4ej5qm2aqw6cqi FOREIGN KEY (workflow_id) REFERENCES workflow_agents(id);

ALTER TABLE ONLY workflow_conditions
    ADD CONSTRAINT fkm21ltnre1sn6f5urlrwoebdgm FOREIGN KEY (workflow_id) REFERENCES workflow_agents(id);

