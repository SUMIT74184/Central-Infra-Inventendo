# Development status — Phases 2, 3 and 4

_Last updated: 2026-12-03. Covers the work on the open-source MVP roadmap from `plan.txt`._

| Phase | Scope | Status |
|---|---|---|
| 0 | Decisions (licence, name, billing in Community, MySQL → Postgres, plan limits for self-hosters) | **Open: owner** |
| 1 | Security (gateway JWT verification, header spoofing, published ports, secrets) | **Open: owner** |
| 2 | One-command install | Done (MySQL consolidation waits on Phase 0) |
| 3 | Correctness, Kafka reliability, tests, CI | Done |
| 4 | Suppliers, purchase orders, goods receiving, CSV, low-stock alerts, batches/expiry | Done |
| 5 | Repo clean-up and docs | **Open: owner** |
| 6 | v0.1.0 public release | **Open: owner** |

**Verified on 2026-12-03:** fresh `docker compose up --build --wait` with `.env.example` → all 14 containers healthy;
`scripts/smoke-test.sh` 26/26 checks passed; `scripts/seed-demo.sh` succeeded; every dead-letter topic empty;
41 backend tests + frontend tests/type-check/build pass. Not yet done: a click-through of the new pages in a browser.

Found by the end-to-end run and fixed (in addition to the table below): Kafka topic start-up race (consumers
auto-created 1-partition topics; shared topics are now declared by every service at 3 partitions, consumers start
at `earliest`); movement service recorded only the first reservation per product (`RES-null-…` key) and failed on
every `inventory-released` event (now informational; the OUT movement is already recorded).

---

## Phase 2: one-command install

```bash
cp .env.example .env
docker compose up -d --build     # images compile from source; only Docker is needed
./scripts/seed-demo.sh           # optional demo business; prints a login
open http://localhost:3000
```

| Item | What changed | Where |
|---|---|---|
| Build from source | Every Dockerfile is multi-stage (Maven → JRE, non-root user). No local `mvn package` step. | `services/*/Dockerfile`, `api-gateway/Dockerfile` |
| Web UI container | nginx serves the React build and proxies `/api`, `/oauth2`, `/login/oauth2` to the gateway (same origin, no CORS). | `cloudspan-inventory/Dockerfile`, `nginx.conf` |
| Configurable API URL | `VITE_API_BASE_URL` (empty in Docker = same origin; `npm run dev` still uses `:8000`). | `src/api/client.ts`, Login/Signup pages |
| `.env.example` | Every variable compose reads, with instructions. The JWT example is valid but decodes to `INSECURE-DEMO-KEY…`. | `.env.example` |
| Database migrations | Flyway in all 8 services. `V1__baseline.sql` = schema generated from the entities at commit `7696128`. Existing databases are **baselined** (V1 skipped), new ones are created by V1. Hibernate now runs with `ddl-auto: validate`. | `services/*/src/main/resources/db/migration/` |
| Health checks | Actuator health on every service + gateway; compose health checks; the gateway waits for all services to be healthy, the UI waits for the gateway. MySQL health check no longer hard-codes the password. | `docker-compose.yml` |
| Sample data | `seed-demo.sh` creates an organization, warehouse, products, a supplier, a partly received PO, a draft PO and orders, all through the public API. | `scripts/seed-demo.sh` |
| Dev loop | `dev.sh rebuild <svc>` just rebuilds the image; compose `watch` now watches `src/`. | `dev.sh`, `docker-compose.yml` |

**Verified:** both Flyway paths were run against real databases for all 8 services: fresh (V1 applied → Hibernate validate OK) and existing Hibernate-created schema (baselined → validate OK).

**Your existing dev database** (`project-root_postgres_data`) was not touched. The first time you start the new stack on it, Flyway baselines it at V1 and applies the inventory service's V2 (new tables + per-tenant SKU constraint). Back it up first if the data matters: `docker compose exec postgres pg_dumpall -U postgres > backup.sql`.

**Deferred (needs a Phase 0 decision):** moving the order service from MySQL to PostgreSQL.

---

## Phase 3: correctness, reliability, tests, CI

### Bugs found and fixed

| # | Bug (before) | Impact | Fix |
|---|---|---|---|
| 1 | Order service's Feign **fallback returned a fake product (100 in stock) and reported every reservation as successful**. The circuit breaker also routes 4xx to the fallback, so even "insufficient stock" (409) became success. | Overselling whenever inventory was slow, down, or out of stock. | `InventoryClientFallbackFactory`: 409 → insufficient stock, 404 → unknown product, anything else → 503. 4xx no longer opens the circuit. |
| 2 | **Cancelling an order called "release", which deducted the units from on-hand stock**. Cancelling twice deducted twice. | Every cancellation destroyed stock. | New `cancel-reservation` path (reserved −q only). Only PENDING/CONFIRMED orders can be cancelled, once. Failed partial cancels re-reserve what was returned. |
| 3 | A failed reservation on line 2 left line 1 reserved (exception escaped the rollback logic). | Stock locked by failed orders. | All-or-nothing reservation with compensation; order marked FAILED. |
| 4 | Order service reserved products **by id without the tenant**; inventory resolved the tenant from the product. | One tenant could read and reserve another tenant's products. | Tenant header required on every by-id endpoint; ids are looked up within the tenant (404 otherwise). |
| 5 | `inventory.sku` had a **global UNIQUE constraint**. | Two businesses could not use the same SKU. | V2 migration: `UNIQUE (tenant_id, sku)`. |
| 6 | Inventory, order and warehouse consumers trusted the producer's `__TypeId__` header (class names from other services) or had no type at all. | **Cross-service events could not be deserialized**: e.g. shipped orders never deducted stock (`stock-moved`). | String deserializer + `StringJsonMessageConverter`: payload is converted to the listener's parameter type. Covered by `KafkaConsumerTest`. |
| 7 | Order status changes were published to **`order-created`**. | Billing, warehouse routing, the order-router agent and workflows treated each status change as a new order. | New topic `order-status-changed`; `order-created` now carries items so routing works on real new orders. |
| 8 | `inventory-released` handler called `updateOrderStatus(null, "RELEASED")`. | Failed on every event. | Informational log only. |
| 9 | Kafka failures were logged and dropped, or retried forever. | Silent data loss / blocked partitions. | `DefaultErrorHandler`: 3 retries, then `<topic>.DLT` (inventory, order, movement, warehouse, alert). Poison messages no longer block a partition. |
| 10 | `stock-moved` consumer was not idempotent. | Redelivery double-deducted stock. | `processed_events` table, written in the same transaction. |
| 11 | Events were sent inside the DB transaction. | Other services acted on changes that were rolled back. | `EventPublisher` sends after commit. (Transactional outbox is the next step.) |
| 12 | Cached `InventoryResponse` could not be read back from Redis. | `GET /api/v1/inventory/{sku}` returned 500 on every cache hit. | `@JsonIgnoreProperties(ignoreUnknown = true)`. |
| 13 | Low-stock alert sent on every reservation with the reserved quantity as "remaining"; never on manual changes. | Alert spam with wrong numbers; missed alerts. | One alert per crossing of the reorder level (re-arms above it), from every stock change, with available quantity. |
| 14 | Quantity could be set below what is reserved; items with reservations could be deleted. | Unfulfillable orders. | Rejected with 409. |
| 15 | Order status could move anywhere (e.g. SHIPPED → PENDING); "CANCELLED" via status endpoint skipped returning stock. | Inconsistent stock. | Explicit transition table; CANCELLED routes through cancellation. |
| 16 | Inventory's `GlobalExceptionHandler` was an empty class. | Business errors surfaced as 500. | JSON errors with proper status codes (400/404/409). Same for the order service. |

### Tests

| Service | Tests | What they prove |
|---|---|---|
| inventory | 21 (Testcontainers: Postgres, Redis, Redpanda) | 50 concurrent reservations on 20 units → exactly 20 succeed; concurrent receipts add up exactly; cancel ≠ deduct; idempotent `stock-moved`; Kafka events from other services (no/foreign type headers, poison message) are applied; tenant isolation; low-stock once per crossing; full PO → receiving → batches flow; CSV import/export incl. formula-injection guard; HTTP error codes |
| order | 12 unit + 1 MySQL boot | reservation compensation, fail-closed fallback, cancel once / not after shipping, partial-cancel compensation, status transitions and topics |
| auth, tenant, warehouse, movement, billing, alert | 1 each (Postgres boot) | Flyway migrations + Hibernate validation on an empty database |
| api-gateway | 1 | context loads |
| frontend | 2 (existing) | |
| end-to-end | `scripts/smoke-test.sh` | Through the gateway on the full stack (see top) |

Run: `cd services/<svc> && mvn verify` (Docker required) · `cd cloudspan-inventory && npm test` · `./scripts/smoke-test.sh`.

### CI / releases

- `.github/workflows/ci.yml`: 9 service builds+tests in parallel, frontend type-check/tests/build, then an end-to-end job that runs `docker compose up --wait`, the smoke test and the seed script. Frontend lint runs but is **non-blocking** (54 existing errors).
- `.github/workflows/release.yml`: on tag `v*`, builds and pushes all 10 images to `ghcr.io/<owner>/<repo>/<service>:<version>` and `:latest`.

---

## Phase 4: features for a small distributor

All in the existing inventory service (no new microservice); routed by the gateway.

| Feature | API | UI |
|---|---|---|
| Suppliers | `GET/POST/PUT/DELETE /api/v1/suppliers` (delete = deactivate; code unique per tenant) | Sidebar → Suppliers |
| Purchase orders | `GET/POST/PUT/DELETE /api/v1/purchase-orders`, `POST /{id}/submit`, `POST /{id}/cancel` | Sidebar → Purchase Orders |
| Goods receiving | `POST /api/v1/purchase-orders/{id}/receive` — partial receipts, no over-receipt, idempotent via `receiptKey`, adds stock in the same transaction, emits `stock-received` → recorded as an IN movement | "Receive" on an ordered PO |
| Batch / lot + expiry | Captured per receipt line. `GET /api/v1/inventory/{sku}/batches`, `GET /api/v1/inventory/expiring?days=30` | Receive dialog; item view shows batches (expired in red) |
| CSV import/export | `GET /api/v1/inventory/export`, `POST /api/v1/inventory/import?dryRun=` — upsert by SKU, per-row errors, 5,000 rows / 5 MB, Excel BOM handled | Inventory → "Import / Export CSV" (check first, then import) |
| Reorder levels / low-stock alerts | Alerts fire reliably (see bug 13) and show in Alerts | existing Alerts page |

**Known limits (by design for the MVP):** stock is still one row per SKU per tenant (the PO's warehouse is recorded on the receipt, not as separate stock); batch quantities are what was received, picking does not consume specific batches (no FIFO/FEFO yet); manual movements created on the Movements page are recorded but do not change stock (as before).

---

## What is left for you

### Phase 0: decisions
1. Licence (AGPL-3.0 vs Apache-2.0).
2. Name (Inventendo vs CloudSpan).
3. Billing/super-admin in Community: on, off, or optional.
4. Move orders from MySQL to PostgreSQL (one database to run and back up).
5. **New:** plan limits apply to self-hosters too: a new organization gets the Free plan (1 warehouse, 100 SKUs, 1 user, 2,000 API calls/day). Decide whether the Community edition should default to unlimited.

### Phase 1: security (must be done before the repo is public)
- Gateway `JwtFilter` decodes the token **without verifying signature or expiry** (`api-gateway/.../JwtFilter.java`). Verify with the shared secret.
- Strip client-supplied `X-Org-Id`, `X-User-Roles`, `X-User-Email` at the gateway; services trust them.
- `X-Tenant-Id` is client-supplied; the gateway should derive it from the verified token (or check it belongs to the token's org).
- Publish only `frontend` (and optionally the gateway) in `docker-compose.yml`; services, Postgres, MySQL, Redis and Kafka are reachable from the host today.
- Remove hard-coded defaults for DB passwords and the JWT secret in `application*.yml` and compose; refuse to start with the example JWT secret. Rotate the JWT secret (it is in git history).
- Billing and Auth Kafka listeners swallow exceptions (manual ack); the new dead-letter handling does not cover them yet.

### Phase 5: clean-up and docs
- Remove `graphify-out/` (437 files), `image-1.png`, `*.md.resolved`, `agent.md`; merge `Readme.md` into `README.md`.
- Rename `Microservice1` → `inventory-service` (package names too).
- LICENSE, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, CHANGELOG; OpenAPI docs; backup/restore guide.
- Fix the 54 frontend lint errors, then make lint blocking in CI.

### Phase 6: release
- Re-scan git history for secrets, tag `v0.1.0` (the release workflow publishes images), make the repo public.

### Technical follow-ups noticed along the way
- Transactional outbox for inventory/order events (after-commit publishing can still lose an event if the process dies at that moment).
- Order → inventory calls are synchronous; a reservation saga over Kafka would remove the coupling.
- Multi-location stock (per-warehouse rows) and FEFO picking are needed before pharma/food customers.
