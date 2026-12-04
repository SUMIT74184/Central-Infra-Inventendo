# InventoryOS

> **Open-source, AI-assisted supply chain platform for small and medium businesses.**
> Inventory, warehouses, purchasing, orders and stock movements in one self-hostable system, with an intelligence layer on top.

**Status:** pre-release (no `v0.1.0` yet). Core inventory and purchasing workflows work and are covered by tests, and the pre-release security hardening is done. Still open before going public: licence, community files and docs. See [Progress](#progress-against-the-plan).

---

## Contents

- [Vision](#vision)
- [Quick start](#quick-start)
- [Progress against the plan](#progress-against-the-plan)
- [Architecture](#architecture)
- [Multi-tenancy model](#multi-tenancy-model)
- [Authentication and roles](#authentication-and-roles)
- [Events](#events)
- [AI agents](#ai-agents)
- [Frontend](#frontend)
- [Testing and CI](#testing-and-ci)
- [Security model](#security-model)
- [Roadmap](#roadmap)
- [Editions](#editions)
- [Pricing (proposed)](#pricing-proposed)
- [Decisions pending](#decisions-pending)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Further documentation](#further-documentation)

---

## Vision

InventoryOS aims to be a **modular supply chain operating platform** that a business can run on its own servers and keep full ownership of its data. It is meant to complement an existing ERP (Tally, Zoho, ERPNext…), not replace it.

**Who it is for first:** distributors, wholesalers, e-commerce sellers and small manufacturers with 10–100 employees and one or more warehouses who still run inventory on spreadsheets. The first market is the Mumbai region (Bhiwandi, Thane, Navi Mumbai, Vasai, Taloja).

**Principles:** open source · self-hosted · data sovereignty · modular · enterprise-grade security · affordable · AI that *recommends* and lets humans approve.

**Order of priorities** (from the master plan):

> Reliable core operations → Self-hosted deployment → Mobile warehouse operations → Paying customers → Managed cloud → AI intelligence → Enterprise ecosystem

The full strategy lives in [`plan.txt`](plan.txt).

---

## Quick start

Only Docker is needed. All images are built from source.

```bash
./scripts/init-env.sh           # writes .env with random database/Redis passwords and token signing key
docker compose up -d --build    # first build takes several minutes; `docker compose ps` shows (healthy) when ready
# open http://localhost:3000 and sign up: the first sign-up creates your organization and makes you its admin
```

- Only the web UI (port 3000) is published. The API is served from the same address under `/api`.
- On a self-hosted install, sign-up closes after the first organization. Admins add their colleagues from **Users**. Set `ALLOW_SIGNUPS=true` in `.env` to let anyone create their own organization.
- `./scripts/seed-demo.sh` creates a demo business. Run it on a fresh install, or with `ALLOW_SIGNUPS=true`.
- Database schemas are created and migrated by **Flyway** on startup (`services/*/src/main/resources/db/migration`).
- `./scripts/smoke-test.sh` runs an end-to-end check, including access-control checks.
- `./dev.sh rebuild <service>` rebuilds one service image.

**Development (hot reload, debuggers, DB tools)**

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build   # also publishes the gateway, services and DBs on 127.0.0.1
cd cloudspan-inventory && npm install && npm run dev
# open http://localhost:5173 (talks to the gateway on 127.0.0.1:8000)
```

**Existing dev database:** the first start on an old database baselines it at Flyway V1 and applies newer migrations. Back it up first:
`docker compose exec postgres pg_dumpall -U postgres > backup.sql`. `POSTGRES_PASSWORD` in `.env` must match the password the volume was created with. Orders now live in PostgreSQL (`order_db`); data in the old MySQL container is not migrated automatically.

---

## Progress against the plan

Status labels follow the plan's classification. **Verified** means an automated test covers the behaviour. **Unverified** means the code exists but no test covers it yet.

### Delivery phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Repository audit + founder decisions | **Done**: name InventoryOS, self-hosted vs cloud editions, orders on PostgreSQL, self-hosted plan. **Licence still open** |
| 1 | Core stabilization: correctness, Kafka reliability, migrations, tests | **Done** (16 correctness bugs fixed, see [`DEVELOPMENT_STATUS.md`](docs/development/DEVELOPMENT_STATUS.md)) |
| 1b | Security hardening before going public | **Done**, see [Security model](#security-model) |
| 2 | Open-source packaging: one-command install, sample data, CI, release images | Mostly done · licence, community files and docs still open |
| — | Distributor features: suppliers, POs, goods receiving, batches/expiry, CSV | **Done** |
| 3 | Mobile warehouse app (React Native) | Not started |
| 4 | Commercial pilot | Not started |
| 5 | Managed cloud (tenant provisioning, subscription billing) | Partially built ahead of schedule (plans, quotas, billing service) |
| 6 | AI intelligence | Rule-based agents built; no ML or LLM yet |
| 7–8 | Logistics, integrations, enterprise ecosystem | Not started |

### Feature status by module

**InventoryOS Core**

| Feature | Status | Evidence |
|---|---|---|
| Product / SKU management | Implemented, verified | `services/Microservice1` · SKU unique per tenant (V2 migration) |
| Stock levels, reservations, no overselling | Implemented, verified | 50 concurrent reservations on 20 units → exactly 20 succeed |
| Stock movement ledger (in/out/transfer) | Implemented, verified | `services/MovementMcs` · idempotent `stock-moved` consumer |
| Sales orders (lifecycle, cancel, compensation) | Implemented, verified | `services/OrderSvc` · explicit status transitions |
| Suppliers | Implemented, verified | `/api/v1/suppliers` |
| Purchase orders + goods receiving | Implemented, verified | partial receipts, no over-receipt, idempotent `receiptKey` |
| Batch / lot + expiry tracking | Implemented, verified | `/api/v1/inventory/{sku}/batches`, `/expiring?days=30` |
| Reorder levels + low-stock alerts | Implemented, verified | one alert per crossing of the reorder level |
| CSV import / export | Implemented, verified | formula-injection guard, dry-run mode |
| Excel / PDF / JSON export (UI) | Implemented, unverified | `cloudspan-inventory/src/utils/exportUtils.ts` |
| Invoices (PDF) | Implemented, unverified | `services/Billing-Payment` · `InvoicePdfGenerator` |
| Multi-location stock (per warehouse) | **Partial** | one stock row per SKU per tenant; the warehouse is only recorded on receipts |
| Stock adjustments that change stock from the Movements page | **Partial** | manual movements are recorded but don't change stock |
| Customer management, inventory valuation, general audit log | Missing | — |

**InventoryOS WMS**

| Feature | Status |
|---|---|
| Multiple warehouses, zones | Implemented, unverified (`services/WareHousemcs`) |
| Warehouse KPIs / analytics dashboards | Implemented, unverified (admin and super-admin analytics pages) |
| Rack/bin, putaway, picking & packing, dispatch, cycle counts | Missing |
| Barcode / QR scanning | Missing (planned with the mobile app) |
| FIFO / FEFO picking | Missing (batches are recorded, but picking doesn't consume specific batches) |

**InventoryOS Logistics:** movement tracking with a live map in the UI (`TrackingMap.tsx`) is partially built. Shipments, fleet, drivers, route optimisation and proof of delivery are **missing**.

**InventoryOS Intelligence:** six rule-based agents exist (see [AI agents](#ai-agents)), plus rule-based anomaly alerts. Demand forecasting, ML models and a natural-language assistant are **missing**. The chat widget on the website gives scripted answers only.

**InventoryOS Mobile:** **not started**. The REST API behind the gateway is intended to serve the mobile apps too, without duplicate backend logic.

**InventoryOS Connect:**

- Card payments through Stripe and Razorpay are implemented in the billing service.
- ERP, e-commerce and courier integrations, outbound webhooks, API keys and an SDK are **missing**.

**Platform / SaaS:**

- Built: organizations and tenants, a plan catalogue (Free / Starter / Business / Enterprise) enforced at the gateway (`PlanQuotaFilter`), and a super-admin control plane (platform analytics, revenue, settings).
- Unverified: none of these have automated tests yet.

---

## Architecture

The deployed topology comes from [`docker-compose.yml`](docker-compose.yml).

```mermaid
graph TD
    User[Browser] --> Web[Web UI · nginx :3000]
    Web -- "/api, /oauth2" --> GW[API Gateway<br/>verifies JWT, tenant access, plan quotas]

    GW --> Auth[Auth :8081]
    GW --> Inv[Inventory :8080<br/>+ suppliers, POs, receiving]
    GW --> Mov[Movement :8082]
    GW --> Ord[Order :8083]
    GW --> Ten[Tenant :8084]
    GW --> Wh[Warehouse :8085]
    GW --> Bill[Billing :8086<br/>cloud edition only]
    GW --> Alert[Alert + Agents :8087]

    Ord -- "Feign: reserve / cancel" --> Inv
    Ord -- "Feign: validate" --> Ten

    subgraph Events [Redpanda · Kafka API]
      K[(topics + .DLT)]
    end
    Inv & Ord & Mov & Wh & Bill <--> K
    K --> Alert

    Auth & Inv & Mov & Ord & Ten & Wh & Bill & Alert --- PG[(PostgreSQL)]
    Auth & Inv & Alert --- R[(Redis)]
```

### Services and ports

Only the **web UI (3000)** is published. The other ports are published on `127.0.0.1` only when you add `docker-compose.dev.yml`; the container port is in brackets.

| Service | Folder | Dev port | Responsibility |
|---|---|---|---|
| Web UI (nginx) | `cloudspan-inventory/` | 3000 [80] | React app; proxies `/api` to the gateway |
| API Gateway | `api-gateway/` | 8000 [8080] | Routing, JWT verification, tenant and role checks, sign-in rate limit, per-plan API quotas |
| Auth | `services/Auth` | 8081 [8081] | Register/login/logout, OAuth2 login, Redis token blacklist |
| Inventory | `services/Microservice1` | 8080 [8081] | SKUs, stock, reservations, suppliers, purchase orders, receiving, batches, CSV |
| Movement | `services/MovementMcs` | 8082 [8082] | Stock in/out/transfer ledger, tracking |
| Order | `services/OrderSvc` | 8083 [8082] | Order lifecycle, reservations, warehouse routing |
| Tenant | `services/TenantMvc` | 8084 [8084] | Organizations, tenants, plan catalogue |
| Warehouse | `services/WareHousemcs` | 8085 [8080] | Warehouses, zones, capacity |
| Billing | `services/Billing-Payment` | 8086 [8086] | Payments (Stripe/Razorpay), invoices. Cloud edition only (`COMPOSE_PROFILES=cloud`) |
| Alert | `services/AlertSvc` | 8087 [8087] | Alerts, alert rules, agent control plane |

Infrastructure (dev ports): PostgreSQL 5433 (one database per service), Redis 6379 (password protected), Redpanda 9092.

> The plan calls for avoiding unnecessary microservices. New domains (procurement, suppliers) were added **inside the inventory service** rather than as new services.

---

## Multi-tenancy model

The model is a three-level hierarchy, so data never leaks across companies:

```
Organization (company)              org_id
   ├── Tenant A  (warehouse / branch / storefront)    tenant_id → org_id
   └── Tenant B
Users                               user_id → org_id, role
```

- **Org admins** (`TENANT_ADMIN`) are tied to an `org_id`, not a single tenant. They can view and switch between all tenants of their organization in the admin panel.
- **Tenant users** see only their own `tenant_id`.
- **Subscription plans are per organization.** Plan limits (warehouses, SKUs, users, API calls per day) come from the tenant service's `PlanCatalog` and are enforced by the gateway.
- **Tenant context:** services scope every query by tenant. By-id lookups are checked against the tenant and return 404 otherwise; this is covered by tests in the inventory service.
- **Enforced at the gateway:** identity (`X-User-*`, `X-Org-Id`) comes only from the *verified* JWT. Every tenant a request names (in `X-Tenant-Id`, in `X-Tenant-Code` or in the URL) must be the user's own tenant, or, for an org admin, a tenant that the tenant service confirms belongs to their organization. When no tenant is sent, the token's tenant is used.

---

## Authentication and roles

| Flow | Page | API |
|---|---|---|
| Sign up (creates a new organization; you become its admin) | `/signup`: first name, last name (optional), work email, company, password | `POST /api/auth/register` |
| Sign in | `/login`: email, password, "Forgot password?", configured social providers | `POST /api/auth/login` |
| Invite a colleague | Admin → Users → **Invite user**: email, role, branch | `POST /api/auth/invitations` |
| Accept an invitation | `/invite#token=…`: first name, last name (optional), password | `POST /api/auth/invitations/accept` |
| Forgot / reset password (1-hour, single-use link; signs out every device) | `/forgot-password`, `/reset-password#token=…` | `POST /api/auth/password/forgot`, `/password/reset` |
| Confirm email (48-hour link; banner until confirmed) | `/verify-email#token=…` | `POST /api/auth/email/verify`, `/email/resend` |
| Sign out | menu | `POST /api/auth/logout` (token blacklisted in Redis) |

- **Email:** set `SMTP_*` in `.env`. Without it, nothing is sent: links are written to `docker compose logs auth-service`, and the invite dialog shows a link to copy.
- **Email confirmation:** `EMAIL_VERIFICATION=off|optional|required` (default `optional`). `required` makes sign-in wait for confirmation and needs SMTP.
- **Social sign-in:** only the providers configured in `.env` are shown.
- **Ending sessions:** a password reset, or an admin disabling or deleting a user, ends every session at once (`user_revoked_before:<id>` in Redis, checked by the gateway).
- **Links:** tokens in links travel in the URL fragment, and only their SHA-256 hash is stored.

The frontend guards each panel with [`ProtectedRoute.tsx`](cloudspan-inventory/src/components/ProtectedRoute.tsx): a user who isn't logged in goes to `/login`, and a user on the wrong panel goes to their own.

| Backend role | Frontend role | Panel |
|---|---|---|
| `SUPER_ADMIN` / `ROLE_SUPER_ADMIN` | `super_admin` | `/super-admin`: platform analytics, revenue, settings, all orgs. **Cloud edition only** |
| `TENANT_ADMIN` / `ROLE_ADMIN` | `admin` | `/admin`: org tenants, users, agents, analytics |
| anything else | `tenant` | `/dashboard`: inventory, orders, POs, suppliers, warehouses, movements, alerts, billing |

---

## Events

Events run on Redpanda (Kafka-compatible).

- Failed messages are retried 3 times and then sent to `<topic>.DLT`. This covers the inventory, order, movement, warehouse and alert services.
- Consumers convert payloads to their own types and don't trust the producer's type header.
- Events are published **after commit**. A transactional outbox is the next step.

| Topic | Producer | Consumers / purpose |
|---|---|---|
| `order-created` (with items) | Order | Inventory reserve, warehouse routing, order-router agent |
| `order-status-changed`, `order-cancelled` | Order | Billing, warehouse, inventory |
| `inventory-reserved` / `-released` / `-cancelled` / `-updated` | Inventory | Order, warehouse, alert (anomaly detection) |
| `stock-received` | Inventory (goods receiving) | Movement (recorded as IN) |
| `stock-moved` | Movement | Inventory (idempotent via `processed_events`), warehouse |
| `low-stock-alert` | Inventory | Alert |
| `warehouse-assigned`, `order-routing-failed` | Order router | Order, alert |
| `payment-completed`, `payment-failed` | Billing | Order |
| `tenant.created` | Tenant | provisioning |
| `*-agent-commands` | Alert (agent control plane) | Agents in each service |

The plan's target event catalogue (`PRODUCT_CREATED`, `SHIPMENT_*`, `REORDER_RECOMMENDED` …) is still to be documented and aligned.

---

## AI agents

The agents are rule-based (no LLM and no API key). Each one runs inside the service whose data it uses. Org admins can view, run and pause them in **Admin → Agents**, and every run is recorded.

| Agent | Lives in | Trigger | What it does |
|---|---|---|---|
| Reorder | Inventory | every 15 min + on demand | Finds low-stock SKUs and **suggests** reorder quantities |
| Order Router | Order | `order-created` | Picks a warehouse for new orders |
| Warehouse Optimizer | Warehouse | schedule + on demand | Capacity/utilisation analysis |
| Stock Transfer | Movement | schedule + on demand | Proposes inter-warehouse transfers |
| Anomaly Detector | Alert | `inventory-updated` | Flags unusual stock changes |
| Workflow | Alert | events | Runs user-defined alert workflows |

Design notes are in [`agent.md`](agent.md). Per the plan, agents **recommend** and humans approve. Agents mustn't change inventory or approve money on their own, and they must respect tenant isolation and permissions. ML forecasting (Python/FastAPI) and an LLM assistant come only after the transactional data is reliable.

---

## Frontend

`cloudspan-inventory/` is a Vite + React 18 + TypeScript app with TanStack Query, Zustand and shadcn/ui on Tailwind.

- **Data:** React Query hooks in `src/hooks/` call the gateway through `src/api/client.ts`. `VITE_API_BASE_URL` sets the API URL: it is left empty in Docker (same origin) and points at `:8000` under `npm run dev`.
- **Exports:** CSV, Excel, PDF and JSON exports run entirely in the browser (`xlsx`, `jspdf`).
- **Landing page:** `src/pages/LandingPage.tsx` uses scroll and reveal animations (`motion`). The hero is a **3D digital twin** built with three.js / `@react-three/fiber`:
  - Ships unload at a port, and trucks load and unload at warehouses and customers.
  - A security shield and scan gates show the security story.
  - It's lazy-loaded, pauses when off-screen, respects reduced-motion settings, and falls back to 2D without WebGL.
  - Code is in `src/components/landing/`.
- **Theme:** light/dark via `next-themes`. In dark mode the landing page uses its own charcoal + orange palette; the dashboards keep the app theme.

> The plan mentions Next.js for the admin dashboard. The actual frontend is a Vite SPA. Migrating isn't planned unless SEO or SSR becomes a requirement.

---

## Testing and CI

```bash
cd services/<service> && mvn verify     # needs Docker (Testcontainers: Postgres, Redis, Redpanda)
cd cloudspan-inventory && npm test
./scripts/smoke-test.sh                 # against a running stack
```

| Area | Coverage |
|---|---|
| Inventory | 21 integration tests: concurrency, reservations, cancel ≠ deduct, idempotency, foreign/poison Kafka messages, tenant isolation, PO → receiving → batches, CSV |
| Order | 12 unit + 1 PostgreSQL boot: compensation, fail-closed fallback, cancellation rules, transitions |
| Gateway | 26: forged/unsigned/expired/refresh/signed-out tokens, spoofed headers, tenant and org boundaries, roles, editions, signing-key checks |
| Auth | 7 unit + 1 boot: sign-up can't choose roles or tenants, no SUPER_ADMIN grants by org admins, tenant ownership checks, super-admin blocked on self-hosted |
| Tenant | 5 unit + 1 boot: edition rules, self-hosted plan, closed sign-ups, scoped tenant lists |
| Other services | Boot tests (Flyway migrations + Hibernate `validate`) |
| End-to-end | `smoke-test.sh` (including access-control checks) + `seed-demo.sh` through the public URL |

- **CI** (`.github/workflows/ci.yml`): all service builds and tests run in parallel, then the frontend type-check, tests and build, then a full `docker compose` end-to-end job. Frontend lint runs but doesn't fail the build yet (existing errors to fix).
- **Releases** (`.github/workflows/release.yml`): pushing a `v*` tag publishes all images to GHCR.

---

## Security model

What protects a deployment (details in [`docs/development/DEVELOPMENT_STATUS.md`](docs/development/DEVELOPMENT_STATUS.md)):

- **One entry point.** Compose publishes only the web UI. The gateway, services, PostgreSQL, Redis and Kafka are reachable only inside the Docker network. Endpoints under `/internal/**` (service-to-service) have no route through the gateway.
- **Verified sign-ins.** The gateway checks every token's signature (HMAC, shared `JWT_SECRET`), expiry and type. Refresh tokens can't call the API, and signed-out tokens are rejected (Redis blacklist). Sign-in, sign-up and refresh are rate-limited per IP.
- **No spoofed identity.** Client-sent `X-User-Id`, `X-User-Email`, `X-User-Roles` and `X-Org-Id` are dropped and replaced with values from the token. Tenant IDs in headers and URLs are checked as described in [Multi-tenancy](#multi-tenancy-model).
- **Roles.** Platform endpoints (`/platform/**`, `*/admin/stats`, tenant status) need `SUPER_ADMIN`, and tenant changes need an org admin. Only a super admin can grant `SUPER_ADMIN`. Public sign-up always creates a new organization, and social sign-in never joins an existing organization by email unless the provider has verified the address.
- **Secrets.** Compose has no default passwords or keys (`./scripts/init-env.sh` generates them). The gateway and auth service refuse to start with an empty, short or publicly known signing key, including every key that was ever committed to this repository. Redis requires a password.
- **Browser.** After social sign-in, tokens come back in the URL fragment (never sent to servers) and are removed from the address bar. nginx sends `nosniff`, `DENY` framing and a strict referrer policy.
- **Failed events** in every service, billing included, are retried and then parked in `<topic>.DLT`.

**Still open:** services trust the gateway's headers (network isolation is the control; mTLS or signed internal headers would be the next step). Access tokens live for 24 hours in `localStorage`. On InventoryOS Cloud, plan upgrades are applied by the browser after payment rather than by a verified payment webhook.

---

## Roadmap

**Next up (P0)**

- [x] Founder decisions: name, editions, MySQL → Postgres, self-hosted plan
- [ ] Licence
- [x] Security hardening (see [Security model](#security-model))
- [ ] Repository clean-up: remove `graphify-out/`, `*.md.resolved` and stray images; rename `Microservice1` → `inventory-service`
- [ ] LICENSE, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, CHANGELOG; OpenAPI docs; backup/restore guide
- [ ] Fix frontend lint errors and make lint fail the build
- [ ] Scan git history for secrets → tag `v0.1.0` → public repository

**Then (P1)**

- [ ] Transactional outbox; reservation saga over Kafka instead of synchronous Feign
- [ ] Per-warehouse stock rows + FEFO picking (needed for pharma/food)
- [ ] Mobile warehouse app (React Native + Expo): scanning, receiving, counting, picking, transfers, offline sync
- [ ] Pilot deployments with 2–3 distributors; validate pricing

**Later (P2–P3)**

- [ ] Shipments, fleet and driver app; route optimisation
- [ ] Demand forecasting, stockout prediction, explainable recommendations, natural-language assistant
- [ ] Tally / Zoho / ERPNext / Shopify / courier integrations, webhooks, API keys, SDK
- [ ] Enterprise SSO (SAML/OIDC), advanced audit, partner ecosystem

| Year | Goal (aspirational) |
|---|---|
| 1 | Open-source core, mobile WMS, first paying customers |
| 2 | Managed cloud, procurement, business integrations |
| 3 | AI intelligence, logistics, enterprise expansion |
| 4 | Partner ecosystem, plugin SDK, marketplace |
| 5 | International enterprise supply chain platform |

---

## Editions

One codebase, two editions, selected with `INVENTORYOS_EDITION` in `.env`:

| | Self-hosted (default) | InventoryOS Cloud |
|---|---|---|
| Billing service, payments, plan upgrades | Not started (`/api/billing/**` returns 404) | Yes (`COMPOSE_PROFILES=cloud`) |
| Super-admin console | No; super-admin accounts can't sign in | Yes |
| Plan limits | Every organization is on `SELF_HOSTED_PLAN` (default `ENTERPRISE`, meaning no limits). Set `BASIC`, `STANDARD` or `PREMIUM` to apply that plan's limits | Plan catalogue edited by the super admin |
| Sign-up | First organization only, unless `ALLOW_SIGNUPS=true` | Super-admin setting |
| Landing / pricing pages | Opens on sign-in | Marketing site |

`./scripts/init-env.sh --cloud` writes a cloud `.env`.

## Pricing (proposed)

| Edition | What it is | Proposed price |
|---|---|---|
| Community | Free, open source, self-hosted: inventory, WMS, basic procurement, orders, REST API | Free |
| Cloud Starter / Business | Managed SaaS: backups, updates, monitoring, support | ₹1,999 / ₹4,999 per month |
| Enterprise | Advanced AI, SSO, custom integrations, SLA, private cloud | from ₹60,000 per year |

These are hypotheses to validate with customer interviews and infrastructure costs. Additional revenue would come from implementation, data migration, custom integrations, support contracts and training.

> **To reconcile:** the code's `PlanCatalog` (Free / Starter 99 / Business 299 / Enterprise 999) and the landing page pricing ($49 / $299 / custom) don't match these numbers yet.

---

## Decisions pending

| Decision | Status |
|---|---|
| Licence | **Open**: AGPL-3.0 (candidate for Community) · Apache-2.0 · MIT. Not to be chosen without founder approval |
| Product name | Decided: **InventoryOS** (the `cloudspan-inventory/` folder is renamed in Phase 5) |
| Billing / super-admin | Decided: cloud edition only (see [Editions](#editions)) |
| Order database | Decided: PostgreSQL (done) |
| Plan limits for self-hosters | Decided: `SELF_HOSTED_PLAN`, default Enterprise (no limits) |

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, TanStack Query, Zustand, shadcn/ui, Tailwind, React Router 6, Axios, motion, three.js / react-three-fiber, MapLibre |
| Backend | Spring Boot 3, Spring Cloud Gateway, Spring Security + JWT, OAuth2 login, Spring Data JPA, OpenFeign + Resilience4j |
| Messaging | Redpanda (Kafka API) |
| Storage | PostgreSQL (one database per service), Redis (token blacklist, rate limits, cache) |
| Migrations | Flyway (`ddl-auto: validate`) |
| Infra | Docker Compose (multi-stage builds, non-root, health checks), GitHub Actions, GHCR |

Kubernetes is a supported *target*, not a requirement. Small deployments run on Docker Compose alone.

---

## Repository layout

```
Project-root/
├── api-gateway/              # Spring Cloud Gateway
├── services/
│   ├── Auth/                 # auth, OAuth2, token blacklist
│   ├── Microservice1/        # inventory, suppliers, purchase orders (to be renamed)
│   ├── OrderSvc/             # orders, warehouse routing
│   ├── WareHousemcs/         # warehouses, zones
│   ├── MovementMcs/          # stock movement ledger
│   ├── TenantMvc/            # organizations, tenants, plans
│   ├── AlertSvc/             # alerts, rules, agent control plane
│   └── Billing-Payment/      # payments, invoices
├── cloudspan-inventory/      # React frontend (+ nginx Dockerfile)
├── scripts/                  # seed-demo.sh, smoke-test.sh
├── docs/development/         # DEVELOPMENT_STATUS.md
├── infra/postgres/           # database init
├── .github/workflows/        # ci.yml, release.yml
├── docker-compose.yml
├── .env.example
└── plan.txt                  # master product strategy and roadmap
```

---

## Further documentation

- [`plan.txt`](plan.txt): master product strategy, business model and roadmap
- [`docs/development/DEVELOPMENT_STATUS.md`](docs/development/DEVELOPMENT_STATUS.md): detailed phase log, bug fixes and test evidence
- [`agent.md`](agent.md): agent designs
- [`invoice_generation_plan.md`](invoice_generation_plan.md): invoicing design
- Planned (see plan §15): `docs/strategy`, `docs/architecture`, `docs/audits`, `docs/deployment` (self-hosting, Docker, backup/restore)
