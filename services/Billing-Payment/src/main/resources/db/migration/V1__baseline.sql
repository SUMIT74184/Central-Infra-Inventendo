-- Baseline schema (V1): generated from the JPA entities as of commit 7696128.
-- Existing databases created by Hibernate's ddl-auto=update are baselined at V1
-- (spring.flyway.baseline-on-migrate=true) and skip this script.
-- Every schema change from now on goes in a new V<n>__<description>.sql file.

CREATE TABLE invoice_items (
    quantity integer,
    total_price numeric(10,2),
    unit_price numeric(10,2),
    invoice_id character varying(255) NOT NULL,
    product_id character varying(255),
    product_name character varying(255)
);

CREATE TABLE invoices (
    currency character varying(3) NOT NULL,
    discount_amount numeric(10,2),
    subtotal numeric(10,2),
    tax_amount numeric(10,2),
    tax_rate numeric(5,2),
    total_amount numeric(10,2) NOT NULL,
    created_at timestamp(6) without time zone,
    due_date timestamp(6) without time zone,
    updated_at timestamp(6) without time zone,
    company_address character varying(255),
    company_name character varying(255),
    customer_id character varying(255) NOT NULL,
    id character varying(255) NOT NULL,
    invoice_number character varying(255) NOT NULL,
    logo_url character varying(255),
    order_id character varying(255) NOT NULL,
    payment_id character varying(255),
    status character varying(255) NOT NULL,
    tax_name character varying(255),
    tenant_id character varying(255) NOT NULL,
    CONSTRAINT invoices_status_check CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'SENT'::character varying, 'PAID'::character varying, 'OVERDUE'::character varying, 'CANCELLED'::character varying])::text[])))
);

CREATE TABLE payments (
    amount numeric(10,2) NOT NULL,
    currency character varying(3) NOT NULL,
    completed_at timestamp(6) without time zone,
    created_at timestamp(6) without time zone,
    updated_at timestamp(6) without time zone,
    failure_reason character varying(255),
    gateway character varying(255) NOT NULL,
    gateway_order_id character varying(255),
    gateway_payment_id character varying(255),
    gateway_signature character varying(255),
    id character varying(255) NOT NULL,
    order_id character varying(255) NOT NULL,
    payment_method character varying(255),
    status character varying(255) NOT NULL,
    tenant_id character varying(255) NOT NULL,
    user_id character varying(255) NOT NULL,
    CONSTRAINT payments_gateway_check CHECK (((gateway)::text = ANY ((ARRAY['STRIPE'::character varying, 'RAZORPAY'::character varying, 'PAYPAL'::character varying])::text[]))),
    CONSTRAINT payments_status_check CHECK (((status)::text = ANY ((ARRAY['INITIATED'::character varying, 'PENDING'::character varying, 'SUCCESS'::character varying, 'FAILED'::character varying, 'REFUNDED'::character varying, 'CANCELLED'::character varying])::text[])))
);

ALTER TABLE ONLY invoices
    ADD CONSTRAINT invoices_invoice_number_key UNIQUE (invoice_number);

ALTER TABLE ONLY invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);

ALTER TABLE ONLY payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY invoice_items
    ADD CONSTRAINT fk46ae0lhu1oqs7cv91fn6y9n7w FOREIGN KEY (invoice_id) REFERENCES invoices(id);

