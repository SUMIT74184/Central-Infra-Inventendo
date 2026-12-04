<div align="center">

<img src="cloudspan-inventory/public/favicon.svg" width="72" height="72" alt="InventoryOS logo" />

# InventoryOS

**Open-source supply chain platform for small and medium businesses.**

Inventory, warehouses, purchasing, orders and stock movements in one system you can host yourself, with rule-based agents that suggest what to do next.

[Quick start](#quick-start) · [Features](#features) · [Architecture](#architecture) · [Configuration](#configuration) · [Project status](#project-status) · [Roadmap](#roadmap)

</div>

---

> **Status: pre-release.** The core inventory and purchasing workflows work and are covered by automated tests, and the security hardening planned before release is complete. Before the first public release (`v0.1.0`), the licence, community files and deployment documentation still need to be finished. See [Project status](#project-status).

## Table of contents

1. [Overview](#overview)
2. [Features](#features)
3. [Quick start](#quick-start)
4. [Configuration](#configuration)
5. [Editions](#editions)
6. [Architecture](#architecture)
7. [Multi-tenancy](#multi-tenancy)
8. [Authentication and roles](#authentication-and-roles)
9. [Events](#events)
10. [Agents](#agents)
11. [Frontend](#frontend)
12. [Security](#security)
13. [Testing and CI](#testing-and-ci)
14. [Project status](#project-status)
15. [Roadmap](#roadmap)
16. [Tech stack](#tech-stack)
17. [Repository layout](#repository-layout)
18. [Contributing](#contributing)
19. [Licence](#licence)

---

## Overview

InventoryOS is a **modular supply chain platform** that businesses can run on their own servers, so they keep full ownership of their data. It works alongside an existing ERP (Tally, Zoho, ERPNext and others) rather than replacing it.

**Who it is for.** Distributors, wholesalers, e-commerce sellers and small manufacturers with 10–100 employees and one or more warehouses, who are moving off spreadsheets. The first target market is the Mumbai region (Bhiwandi, Thane, Navi Mumbai, Vasai, Taloja).

**Principles.** Open source, self-hostable, data sovereignty, modular design, security by default, affordable, and AI that *recommends* actions for people to approve.

**Priorities**, as set in the master plan ([`plan.txt`](plan.txt)):

> Reliable core operations → Self-hosted deployment → Mobile warehouse operations → Paying customers → Managed cloud → AI intelligence → Enterprise ecosystem

---

## Features

| Area | What you get today |
|---|---|
| **Inventory** | Products and SKUs, real-time stock levels, reservations that prevent overselling, reorder levels and low-stock alerts, batch/lot and expiry tracking |
| **Purchasing** | Suppliers, purchase orders, goods receiving (partial receipts, no over-receipt, idempotent) |
| **Orders** | Sales order lifecycle with enforced status transitions, cancellation and stock compensation, automatic warehouse routing |
| **Warehouses** | Multiple warehouses and zones, capacity and utilisation analytics |
| **Movements** | Ledger of stock in, out and transfers, with a live tracking map in the UI |
| **Data** | CSV import (with dry run and formula-injection protection) and export; Excel, PDF and JSON exports in the browser; PDF invoices |
| **Agents** | Six rule-based agents (reorder, order routing, warehouse optimisation, stock transfer, anomaly detection, workflows) that admins can run, pause and audit |
| **Platform** | Organisations with multiple branches, role-based panels, invitations, email confirmation, password reset, Google/Facebook sign-in, per-plan quotas |
| **Operations** | One-command Docker install, Flyway migrations, demo data, end-to-end smoke test, CI, and images published to GHCR |

---

## Quick start

**Requirements:** Docker with the Compose plugin. All images are built from source.

```bash
./scripts/init-env.sh           # writes .env with random database/Redis passwords and a signing key
docker compose up -d --build    # first build takes several minutes; `docker compose ps` shows (healthy) when ready
```

Open **http://localhost:3000** and sign up. The first sign-up creates your organisation and makes you its admin.

| Task | Command |
|---|---|
| Load a demo business (fresh install, or with `ALLOW_SIGNUPS=true`) | `./scripts/seed-demo.sh` |
| Run the end-to-end check, including access control | `./scripts/smoke-test.sh` |
| Rebuild one service | `./dev.sh rebuild <service>` |
| Set up InventoryOS Cloud instead of self-hosted | `./scripts/init-env.sh --cloud` |

Only the web UI (port 3000) is published. The API is served from the same address under `/api`. Database schemas are created and migrated by Flyway on startup.

### Local development

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build   # also publishes the gateway, services and databases on 127.0.0.1
cd cloudspan-inventory && npm install && npm run dev                           # http://localhost:5173, using the gateway on 127.0.0.1:8000
```

The marketing landing page at `/` works without the backend. Sign-in and the dashboards need the stack running.

**Upgrading an existing development database.** On first start, Flyway baselines an existing database at V1 and applies the newer migrations. Back it up first with `docker compose exec postgres pg_dumpall -U postgres > backup.sql`. `POSTGRES_PASSWORD` must match the password the volume was created with. Orders now live in PostgreSQL (`order_db`), and data from the old MySQL container is **not** migrated automatically.

---

## Configuration

All configuration lives in `.env`, which is generated by `./scripts/init-env.sh` and never committed; [`.env.example`](.env.example) documents every key.

| Key | Required | Purpose |
|---|---|---|
| `INVENTORYOS_EDITION` | yes | `self-hosted` (default) or `cloud`. See [Editions](#editions) |
| `COMPOSE_PROFILES` | cloud only | Set to `cloud` to start the billing service |
| `PUBLIC_URL` | yes | The URL users open, e.g. `https://inventory.example.com`. Used for sign-in redirects and allowed browser origins |
| `FRONTEND_PORT` | no | Port the web UI is published on (default `3000`) |
| `POSTGRES_PASSWORD`, `REDIS_PASSWORD` | yes | Generated by `init-env.sh` |
| `JWT_SECRET` | yes | Token signing key (base64, at least 32 bytes). Generated by `init-env.sh`. Changing it signs everyone out |
| `SELF_HOSTED_PLAN` | no | Self-hosted plan limits: `ENTERPRISE` (default, unlimited), `PREMIUM`, `STANDARD` or `BASIC` |
| `ALLOW_SIGNUPS` | no | Self-hosted: `false` (default) closes sign-up after the first organisation |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_STARTTLS`, `MAIL_FROM` | no | Outgoing email. Without SMTP, emails and their links are written to `docker compose logs auth-service` |
| `EMAIL_VERIFICATION` | no | `off`, `optional` (default) or `required` (needs SMTP) |
| `GOOGLE_CLIENT_ID` / `_SECRET`, `FACEBOOK_CLIENT_ID` / `_SECRET` | no | Social sign-in. Register `<PUBLIC_URL>/login/oauth2/code/google` (or `/facebook`) as the redirect URI. A provider's button appears only once configured |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | cloud only | Payments. Use test keys until you go live |

The frontend needs no secrets. Its only build setting, `VITE_API_BASE_URL`, is empty in Docker (same-origin, proxied by nginx) and defaults to `http://localhost:8000` under `npm run dev`. Never put a secret in a `VITE_*` variable, because those values are visible in the browser.

**Checklist before exposing an installation to the internet**

- [ ] `.env` generated by `init-env.sh`, with no placeholder secrets left
- [ ] `PUBLIC_URL` set to the real HTTPS address, behind a TLS-terminating reverse proxy
- [ ] SMTP configured, so invitations and password resets are delivered
- [ ] OAuth redirect URIs registered with each enabled provider
- [ ] Regular database backups scheduled (`pg_dumpall`)

---

## Editions

One codebase ships as two editions, selected with `INVENTORYOS_EDITION`:

| | Self-hosted (default) | InventoryOS Cloud |
|---|---|---|
| Billing, payments, plan upgrades | Disabled; the billing service isn't started and `/api/billing/**` returns 404 | Enabled (`COMPOSE_PROFILES=cloud`) |
| Super-admin console | Disabled; super-admin accounts can't sign in | Enabled |
| Plan limits | Every organisation is on `SELF_HOSTED_PLAN` (default `ENTERPRISE`, no limits) | Plan catalogue managed by the super admin |
| Sign-up | First organisation only, unless `ALLOW_SIGNUPS=true` | Controlled by a super-admin setting |
| Landing page at `/` | Shown to signed-out visitors | Shown to signed-out visitors |

The code's plan tiers map as follows: `BASIC` = Free, `STANDARD` = Starter, `PREMIUM` = Business, `ENTERPRISE` = Enterprise.

---

## Architecture

The deployed topology is defined in [`docker-compose.yml`](docker-compose.yml).

```mermaid
graph TD
    User[Browser] --> Web[Web UI · nginx :3000]
    Web -- "/api, /oauth2" --> GW[API Gateway<br/>verifies JWT, tenant access, plan quotas]

    GW --> Auth[Auth]
    GW --> Inv[Inventory<br/>+ suppliers, POs, receiving]
    GW --> Mov[Movement]
    GW --> Ord[Order]
    GW --> Ten[Tenant]
    GW --> Wh[Warehouse]
    GW --> Bill[Billing<br/>cloud edition only]
    GW --> Alert[Alert + Agents]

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

### Services

Only the web UI is published. The other ports below are published on `127.0.0.1` when `docker-compose.dev.yml` is added; the container port is shown in brackets.

| Service | Folder | Dev port | Responsibility |
|---|---|---|---|
| Web UI (nginx) | `cloudspan-inventory/` | 3000 [80] | React app; proxies `/api` to the gateway |
| API Gateway | `api-gateway/` | 8000 [8080] | Routing, JWT verification, tenant and role checks, sign-in rate limiting, per-plan API quotas |
| Auth | `services/Auth` | 8081 [8081] | Registration, sign-in and sign-out, OAuth2, invitations, password reset, token blacklist |
| Inventory | `services/Microservice1` | 8080 [8081] | SKUs, stock, reservations, suppliers, purchase orders, receiving, batches, CSV |
| Movement | `services/MovementMcs` | 8082 [8082] | Stock in/out/transfer ledger, tracking |
| Order | `services/OrderSvc` | 8083 [8082] | Order lifecycle, reservations, warehouse routing |
| Tenant | `services/TenantMvc` | 8084 [8084] | Organisations, tenants, plan catalogue, editions |
| Warehouse | `services/WareHousemcs` | 8085 [8080] | Warehouses, zones, capacity |
| Billing | `services/Billing-Payment` | 8086 [8086] | Stripe and Razorpay payments, invoices (cloud edition only) |
| Alert | `services/AlertSvc` | 8087 [8087] | Alerts, alert rules, agent control plane |

**Infrastructure** (dev ports): PostgreSQL 5433 (one database per service), Redis 6379 (password protected), Redpanda 9092.

Following the plan's guidance against unnecessary microservices, new domains such as procurement and suppliers were added **inside the inventory service**, not as new services.

---

## Multi-tenancy

```
Organisation (company)                              org_id
   ├── Tenant A  (warehouse / branch / storefront)  tenant_id → org_id
   └── Tenant B
Users                                               user_id → org_id, role
```

- **Org admins** (`TENANT_ADMIN`) belong to an organisation, not a single tenant, and can switch between all of its tenants in the admin panel.
- **Tenant users** see only their own tenant's data.
- **Plans apply per organisation.** Limits (warehouses, SKUs, users, API calls per day) come from the tenant service's `PlanCatalog` and are enforced by the gateway.
- **Isolation is enforced twice.** Every service query is scoped by tenant, and a lookup by ID for another tenant's record returns 404. At the gateway, identity comes only from the verified token. Any tenant named in a header or URL must be the user's own, or, for an org admin, one the tenant service confirms belongs to their organisation.

---

## Authentication and roles

| Flow | Page | API |
|---|---|---|
| Sign up (creates a new organisation; you become its admin) | `/signup` | `POST /api/auth/register` |
| Sign in | `/login` | `POST /api/auth/login` |
| Invite a colleague | Admin → Users → **Invite user** | `POST /api/auth/invitations` |
| Accept an invitation | `/invite#token=…` | `POST /api/auth/invitations/accept` |
| Forgot / reset password (1-hour, single-use link; signs out every device) | `/forgot-password`, `/reset-password#token=…` | `POST /api/auth/password/forgot`, `/password/reset` |
| Confirm email (48-hour link) | `/verify-email#token=…` | `POST /api/auth/email/verify`, `/email/resend` |
| Sign out | user menu | `POST /api/auth/logout` |

Tokens in emailed links travel in the URL fragment, and only their SHA-256 hash is stored. A password reset, or an admin disabling or deleting a user, ends all of that user's sessions immediately.

| Backend role | Panel | Access |
|---|---|---|
| `SUPER_ADMIN` | `/super-admin` | Platform analytics, revenue, settings, all organisations (**cloud edition only**) |
| `TENANT_ADMIN` | `/admin` | The organisation's tenants, users, agents and analytics |
| any other role | `/dashboard` | Inventory, orders, purchase orders, suppliers, warehouses, movements, alerts, billing |

[`ProtectedRoute.tsx`](cloudspan-inventory/src/components/ProtectedRoute.tsx) sends signed-out users to `/login` and users on the wrong panel to their own.

---

## Events

Events run on Redpanda, which is Kafka-compatible. Events are published after the database transaction commits. A failed message is retried three times and then moved to `<topic>.DLT`. Consumers map payloads to their own types and ignore the producer's type header.

| Topic | Producer | Consumers / purpose |
|---|---|---|
| `order-created` | Order | Inventory reservation, warehouse routing, order-router agent |
| `order-status-changed`, `order-cancelled` | Order | Billing, warehouse, inventory |
| `inventory-reserved` / `-released` / `-cancelled` / `-updated` | Inventory | Order, warehouse, alert (anomaly detection) |
| `stock-received` | Inventory (goods receiving) | Movement (recorded as IN) |
| `stock-moved` | Movement | Inventory (idempotent via `processed_events`), warehouse |
| `low-stock-alert` | Inventory | Alert |
| `warehouse-assigned`, `order-routing-failed` | Order router | Order, alert |
| `payment-completed`, `payment-failed` | Billing | Order |
| `tenant.created` | Tenant | Provisioning |
| `*-agent-commands` | Alert (agent control plane) | Agents in each service |

---

## Agents

The agents are **rule-based**: they need no LLM and no API key. Each one runs inside the service that owns its data. Org admins can view, run and pause them under **Admin → Agents**, and every run is recorded.

| Agent | Service | Trigger | What it does |
|---|---|---|---|
| Reorder | Inventory | Every 15 min and on demand | Finds low-stock SKUs and **suggests** reorder quantities |
| Order Router | Order | `order-created` | Chooses a warehouse for each new order |
| Warehouse Optimizer | Warehouse | Scheduled and on demand | Analyses capacity and utilisation |
| Stock Transfer | Movement | Scheduled and on demand | Proposes transfers between warehouses |
| Anomaly Detector | Alert | `inventory-updated` | Flags unusual stock changes |
| Workflow | Alert | Events | Runs user-defined alert workflows |

Agents recommend and people approve: an agent never changes stock or approves spending on its own, and it always works within tenant isolation and permissions. ML forecasting and a natural-language assistant are planned once the transactional data is reliable. Design notes are in [`agent.md`](agent.md).

---

## Frontend

`cloudspan-inventory/` is a single-page app built with **Vite, React 18 and TypeScript**, using TanStack Query, Zustand and shadcn/ui on Tailwind CSS.

- **Data access.** React Query hooks in `src/hooks/` call the gateway through `src/api/client.ts`.
- **Exports.** CSV, Excel, PDF and JSON are generated entirely in the browser (`xlsx`, `jspdf`).
- **Landing page.** `/` shows the landing page to signed-out visitors in both editions and doesn't depend on the backend. It's built with `motion` animations: scroll reveals, a word-by-word headline, counters, and spotlight cards. The hero is an interactive **3D digital twin** built with three.js and `@react-three/fiber`:
  - Ships unload at a port, and a fleet of trucks loads at the distribution centres and delivers to customers.
  - A security shield, gate scanners, cameras and a patrol drone show the security features.
  - Visitors can switch between Overview, Port, Warehouse, Last mile and Security views; the camera tours them automatically until someone picks one.
  - The scene loads lazily as its own bundle and pauses while off-screen. It respects reduced-motion settings and falls back to an animated 2D network diagram when WebGL is unavailable.
  - Source: `src/pages/LandingPage.tsx` and `src/components/landing/`.
- **Brand and theme.** The palette is orange, red and blue. Light and dark modes use `next-themes`; in dark mode the landing page uses a charcoal-and-orange palette while the dashboards keep the app theme. The favicon and Apple touch icon are in `public/`.
- **Notifications.** Buttons are plain by default. Toasts appear only where a page reports a real outcome, such as a failed sign-in or a saved record. There is no generic "Action submitted" message.

The master plan mentions Next.js for the admin dashboard, but the frontend is a Vite SPA. A migration is not planned unless server-side rendering or SEO becomes a requirement.

---

## Security

- **Single entry point.** Only the web UI is published. The gateway, services, PostgreSQL, Redis and Redpanda are reachable only inside the Docker network, and service-to-service `/internal/**` endpoints have no route through the gateway.
- **Verified tokens.** The gateway checks every token's HMAC signature, expiry and type. Refresh tokens can't call the API, and tokens from signed-out sessions are rejected. Sign-in, sign-up and token refresh are rate-limited per IP.
- **No spoofed identity.** The gateway drops client-sent `X-User-*` and `X-Org-Id` headers and replaces them with values from the token, and it checks tenant IDs as described in [Multi-tenancy](#multi-tenancy).
- **Least privilege.** Platform endpoints require `SUPER_ADMIN`, and tenant changes require an org admin. Only a super admin can grant `SUPER_ADMIN`. Public sign-up always creates a new organisation, and social sign-in never joins an existing organisation by email unless the provider has verified the address.
- **Secrets.** Compose ships no default passwords or keys. The gateway and auth service refuse to start with a missing, short or publicly known signing key, including every key ever committed to this repository. Redis requires a password.
- **Browser hardening.** Social sign-in tokens arrive in the URL fragment and are removed from the address bar. nginx sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and a strict referrer policy.

**Known limitations**

- Services trust the identity headers set by the gateway and rely on network isolation for that. Mutual TLS or signed internal headers would remove that reliance.
- Access tokens last 24 hours and are stored in `localStorage`.
- On InventoryOS Cloud, the browser applies a plan upgrade after payment. A verified payment webhook is not yet used.

To report a vulnerability, please contact the maintainers privately rather than opening a public issue. A `SECURITY.md` with a formal process is planned.

---

## Testing and CI

```bash
cd services/<service> && mvn verify     # integration tests use Testcontainers (Postgres, Redis, Redpanda); needs Docker
cd cloudspan-inventory && npm test
./scripts/smoke-test.sh                 # end-to-end, against a running stack
```

| Area | Coverage |
|---|---|
| Inventory | 21 integration tests: concurrency (50 concurrent reservations on 20 units → exactly 20 succeed), reservations, idempotency, malformed Kafka messages, tenant isolation, PO → receiving → batches, CSV |
| Order | 12 unit tests and 1 PostgreSQL boot test: compensation, fail-closed fallback, cancellation rules, status transitions |
| Gateway | 26 tests: forged, unsigned, expired, refresh and signed-out tokens; spoofed headers; tenant and organisation boundaries; roles; editions; signing-key checks |
| Auth | 7 unit tests and 1 boot test: sign-up can't choose roles or tenants, privilege-escalation guards, super admin blocked on self-hosted |
| Tenant | 5 unit tests and 1 boot test: edition rules, self-hosted plan, closed sign-up, scoped tenant lists |
| Other services | Boot tests (Flyway migrations with Hibernate `validate`) |
| End-to-end | `smoke-test.sh` (including access-control checks) and `seed-demo.sh`, run through the public URL |

**CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) builds and tests every service in parallel, then type-checks, tests and builds the frontend, and finally runs a full `docker compose` end-to-end job. Frontend lint runs but doesn't fail the build yet.
**Releases** ([`.github/workflows/release.yml`](.github/workflows/release.yml)): pushing a `v*` tag publishes every image to GHCR.

---

## Project status

**Verified** means an automated test covers the behaviour. **Unverified** means the code exists but no test covers it yet.

### Delivery phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Repository audit and founder decisions | ✅ Done: name, editions, PostgreSQL for orders, self-hosted plan. Licence still open |
| 1 | Core stabilisation: correctness, Kafka reliability, migrations, tests | ✅ Done (16 correctness bugs fixed) |
| 1b | Security hardening before public release | ✅ Done |
| 2 | Open-source packaging: one-command install, demo data, CI, release images | 🟡 Mostly done; licence, community files and docs still open |
| — | Distributor features: suppliers, POs, receiving, batches/expiry, CSV | ✅ Done |
| — | Marketing site: animated landing page with a 3D digital twin, brand icon | ✅ Done |
| 3 | Mobile warehouse app (React Native) | ⬜ Not started |
| 4 | Commercial pilot | ⬜ Not started |
| 5 | Managed cloud: provisioning, subscription billing | 🟡 Partly built ahead of schedule (plans, quotas, billing service, super-admin) |
| 6 | AI intelligence | 🟡 Rule-based agents only; no ML or LLM yet |
| 7–8 | Logistics, integrations, enterprise ecosystem | ⬜ Not started |

The full log, with bug fixes and test evidence, is in [`docs/development/DEVELOPMENT_STATUS.md`](docs/development/DEVELOPMENT_STATUS.md).

### Module status

| Module | Implemented and verified | Implemented, unverified | Partial | Missing |
|---|---|---|---|---|
| **Core** | SKUs (unique per tenant), stock and reservations, movement ledger, sales orders, suppliers, POs and receiving, batches/expiry, reorder alerts, CSV import/export | Excel/PDF/JSON export, PDF invoices | Stock per warehouse (one stock row per SKU per tenant); manual adjustments are recorded but don't change stock | Customers, inventory valuation, general audit log |
| **WMS** | — | Warehouses and zones, warehouse KPIs | — | Rack/bin, putaway, picking and packing, dispatch, cycle counts, barcode/QR, FIFO/FEFO picking |
| **Logistics** | — | — | Movement tracking with a live map | Shipments, fleet, drivers, route optimisation, proof of delivery |
| **Intelligence** | — | Six rule-based agents, anomaly alerts | — | Demand forecasting, ML models, natural-language assistant (the website chat widget gives scripted answers) |
| **Mobile** | — | — | — | Not started; it will use the existing REST API |
| **Connect** | — | Stripe and Razorpay payments | — | ERP, e-commerce and courier integrations; webhooks; API keys; SDK |
| **Platform** | Edition rules, tenant scoping, access control | Plan catalogue and quotas, super-admin console | — | — |

---

## Roadmap

**Before the first public release (P0)**

- [x] Founder decisions: name, editions, PostgreSQL for orders, self-hosted plan
- [x] Security hardening
- [x] Landing page and brand assets
- [ ] Choose a licence
- [ ] Add `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md` and `CHANGELOG.md`; OpenAPI docs; a backup and restore guide
- [ ] Clean up the repository: remove `graphify-out/`, `*.md.resolved` and stray images; rename `Microservice1` → `inventory-service` and `cloudspan-inventory` → `web`
- [ ] Fix the existing frontend lint errors, then make lint fail the build
- [ ] Reconcile pricing between the plan, `PlanCatalog` and the landing page
- [ ] Scan git history for secrets → tag `v0.1.0` → make the repository public

**Next (P1)**

- [ ] Transactional outbox; reservation saga over Kafka instead of synchronous Feign
- [ ] Stock rows per warehouse and FEFO picking (needed for pharma and food)
- [ ] Mobile warehouse app (React Native + Expo): scanning, receiving, counting, picking, transfers, offline sync
- [ ] Pilot deployments with two or three distributors to validate pricing

**Later (P2–P3)**

- [ ] Shipments, fleet and driver app; route optimisation
- [ ] Demand forecasting, stock-out prediction, explainable recommendations, natural-language assistant
- [ ] Tally, Zoho, ERPNext, Shopify and courier integrations; webhooks; API keys; SDK
- [ ] Enterprise SSO (SAML/OIDC), advanced audit, partner ecosystem

### Pricing (proposed)

| Edition | Scope | Proposed price |
|---|---|---|
| Community | Free and open source, self-hosted: inventory, WMS, basic procurement, orders, REST API | Free |
| Cloud Starter / Business | Managed hosting with backups, updates, monitoring and support | ₹1,999 / ₹4,999 per month |
| Enterprise | Advanced AI, SSO, custom integrations, SLA, private cloud | From ₹60,000 per year |

These prices are hypotheses to be validated with customers. The current code doesn't match them yet: `PlanCatalog` uses Free / Starter 99 / Business 299 / Enterprise 999, and the landing page shows $49 / $299 / custom. The landing page also shows its pricing section in both editions.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, TanStack Query, Zustand, shadcn/ui, Tailwind CSS, React Router 6, Axios, motion, three.js / react-three-fiber, MapLibre |
| Backend | Java, Spring Boot 3, Spring Cloud Gateway, Spring Security with JWT, OAuth2 login, Spring Data JPA, OpenFeign with Resilience4j |
| Messaging | Redpanda (Kafka API) |
| Storage | PostgreSQL (one database per service), Redis (token blacklist, rate limits, cache) |
| Migrations | Flyway (`ddl-auto: validate`) |
| Infrastructure | Docker Compose (multi-stage, non-root images with health checks), GitHub Actions, GHCR |

Kubernetes is a supported target but not required; small deployments run on Docker Compose alone.

---

## Repository layout

```
.
├── api-gateway/              # Spring Cloud Gateway
├── services/
│   ├── Auth/                 # authentication, OAuth2, invitations, token blacklist
│   ├── Microservice1/        # inventory, suppliers, purchase orders (to be renamed)
│   ├── OrderSvc/             # orders, warehouse routing
│   ├── WareHousemcs/         # warehouses, zones
│   ├── MovementMcs/          # stock movement ledger
│   ├── TenantMvc/            # organisations, tenants, plans, editions
│   ├── AlertSvc/             # alerts, rules, agent control plane
│   └── Billing-Payment/      # payments, invoices (cloud edition)
├── cloudspan-inventory/      # React frontend and nginx Dockerfile
│   └── src/components/landing/   # landing page motion kit and 3D scene
├── scripts/                  # init-env.sh, seed-demo.sh, smoke-test.sh
├── docs/development/         # DEVELOPMENT_STATUS.md
├── infra/postgres/           # database initialisation
├── .github/workflows/        # ci.yml, release.yml
├── docker-compose.yml        # production topology
├── docker-compose.dev.yml    # development overrides (local ports)
├── .env.example              # documented configuration
└── plan.txt                  # product strategy and roadmap
```

### Further reading

- [`plan.txt`](plan.txt): product strategy, business model and roadmap
- [`docs/development/DEVELOPMENT_STATUS.md`](docs/development/DEVELOPMENT_STATUS.md): phase log, bug fixes and test evidence
- [`agent.md`](agent.md): agent designs
- [`invoice_generation_plan.md`](invoice_generation_plan.md): invoicing design

---

## Contributing

The project is preparing for its first public release, and contribution guidelines (`CONTRIBUTING.md`) are on the way. Until then:

1. Open an issue describing the bug or proposal before starting larger work.
2. Keep changes focused, and add or update tests for behaviour you change.
3. Run `mvn verify` for each service you touch, and `npm test` and `npm run build` in `cloudspan-inventory/`, before opening a pull request.
4. Never commit `.env` or any credentials.

## Licence

The licence has **not been chosen yet**; AGPL-3.0, Apache-2.0 and MIT are under consideration. Until a `LICENSE` file is added, all rights are reserved by the authors.
