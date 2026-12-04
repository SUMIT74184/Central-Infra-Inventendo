# Development status: Phases 0 to 4

_Last updated: 2026-12-03. Covers the work on the open-source MVP roadmap from `plan.txt`._

| Phase | Scope | Status |
|---|---|---|
| 0 | Decisions | Done (name, editions, PostgreSQL, self-hosted plan). **Licence still open: owner** |
| 1 | Security | Done (see "Phases 0 and 1" below) |
| 2 | One-command install | Done (orders moved to PostgreSQL in Phase 0) |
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

## Phases 0 and 1: decisions and security

### Decisions taken (2026-12-03)

| Decision | Outcome | Where |
|---|---|---|
| Name | **InventoryOS** | README, compose, UI (already used the name) |
| Editions | `INVENTORYOS_EDITION=self-hosted` (default) or `cloud` | gateway, auth, tenant service, UI |
| Billing | Cloud only: `billing-service` runs under the compose profile `cloud`. On self-hosted the gateway answers `/api/billing/**` and plan changes with 404, and the UI hides Billing, Pricing and plan buttons | `docker-compose.yml`, `AccessPolicy`, `CloudOnly.tsx` |
| Super-admin | Cloud only: super-admin accounts can't sign in on self-hosted, the gateway rejects their tokens, and the `/super-admin` pages redirect | `AuthService.login`, `JwtFilter` |
| Self-hosted limits | Every organization is on `SELF_HOSTED_PLAN` (default `ENTERPRISE` = no limits; `BASIC`/`STANDARD`/`PREMIUM` apply those limits). Applied on start-up to existing tenants too | `EditionSettings`, `TenantService.reconcilePlanLimits` |
| Self-hosted sign-up | The first sign-up creates the owner's organization; after that sign-up is closed unless `ALLOW_SIGNUPS=true` | `PlatformService.signupsOpen` |
| Cloud limits | Unchanged (plan catalogue, super-admin settings) | |
| Order database | MySQL → **PostgreSQL** (`order_db` in the shared instance); MySQL container removed | `services/OrderSvc` (V1 rewritten for PostgreSQL) |

### Security fixes

| # | Problem found | Risk | Fix |
|---|---|---|---|
| S1 | Gateway decoded the JWT **without checking signature or expiry** | Anyone could forge a token for any user, including super admin | `TokenVerifier`: HMAC signature, expiry, `tokenType=ACCESS`; signed-out tokens rejected via the Redis blacklist |
| S2 | **Public `POST /api/auth/register` accepted `roles`, `tenantId`, `orgId`** | Anyone could sign up as `SUPER_ADMIN` or as admin/staff of any business | Sign-up always creates a new organization (internal call to the tenant service) with the person as its admin; request roles and tenant are ignored |
| S3 | Org admins could grant `SUPER_ADMIN` (create user / edit user / edit themselves) | Privilege escalation | Only a super admin can grant it |
| S4 | Org boundary was a **name-prefix check** (`tenant.startsWith(orgId + "-")`) | Admin of org `acme` could use tenants of `acme-101`, `acme-102`… (generated codes share the prefix) | Gateway and auth look up the tenant's real organization (cached 60 s; fail closed) |
| S5 | Client-sent `X-User-Roles`, `X-Org-Id`, `X-User-Email` reached services; only one of `X-Tenant-Id` / `X-Tenant-Code` was checked; tenant codes in URL paths weren't checked | Header spoofing → super-admin endpoints; cross-tenant reads/writes | Gateway strips identity headers and sets them from the token; checks both tenant headers and tenants/orgs named in the path; uses the token's tenant when none is sent |
| S6 | Tenant endpoints open to any signed-in user: list **all** tenants, platform dashboard (all orgs' MRR), change any tenant's status | Cross-organization data exposure | Tenant list and dashboard scoped to the caller's org; status/analytics/platform endpoints super-admin only; tenant changes org-admin only |
| S7 | First-time Google/Facebook sign-ins all became users of a shared tenant `"default"` (as `TENANT_ADMIN` if a cookie said so); accounts were linked by email without checking the provider verified it | Users of different companies sharing data; account takeover via unverified email | Social sign-up creates the person's own organization; linking needs a verified email |
| S8 | Auth's `tenant.created` listener created `admin@tenant-<id>.local` with password **`ChangeMe@123`** | Known default credentials (dormant: nothing published the event) | Listener removed |
| S9 | Every service, PostgreSQL, MySQL, Redis (no password) and Kafka were published on all host interfaces | Bypass the gateway entirely | Only the web UI is published; `docker-compose.dev.yml` publishes the rest on 127.0.0.1 for development; Redis requires a password |
| S10 | Default DB password and JWT secret in compose/config; the old secret is in git history | Forged tokens on any default install | No defaults (compose stops with a message); `scripts/init-env.sh` generates secrets; gateway and auth refuse empty, short, placeholder or **any previously committed** key |
| S11 | Auth service accepted refresh tokens as access tokens | Long-lived (7-day) token usable as a session | Only `ACCESS` tokens authenticate |
| S12 | OAuth callback put tokens in the URL query | Tokens in proxy/server logs and history | URL fragment, cleared from the address bar after reading |
| S13 | Billing Kafka listeners swallowed exceptions | Lost payment/cancellation events | Rethrow → 3 retries → `<topic>.DLT` (now in every consuming service) |
| S14 | No limit on sign-in attempts | Password guessing | 10 attempts then 1/s per client IP on login, register, refresh (Redis rate limiter) |
| — | nginx | | `nosniff`, `X-Frame-Options: DENY`, strict referrer policy, no version banner |

**Not changed (follow-ups):**
- Services still trust the gateway's headers; network isolation is the control. A shared internal token or mTLS is the next step.
- Access tokens last 24 h and live in `localStorage`.
- **Cloud only:** the browser applies plan upgrades after payment (`PATCH /tenants/{code}/subscription`), so an org admin can call it directly without paying. The fix is to apply the tier from the verified Stripe/Razorpay webhook in the billing service. In the UI, only super admins see the tier menu on the Tenants page.
- Customer invoices for orders live in the billing service, so they are not part of the self-hosted edition. If self-hosters need sales invoices, split them from subscription billing.

### Verified on 2026-12-03 (self-hosted edition, fresh stack)
- 12 containers healthy (no MySQL, no billing). Only the web UI is published; every other port is internal.
- `smoke-test.sh`: **32/32** (8 access-control checks plus the 24 existing ones). `seed-demo.sh` succeeded. All dead-letter topics empty.
- Sign-up sending `roles: [SUPER_ADMIN]`, `tenantId` and `orgId` → user created as `TENANT_ADMIN` of a new organization.
- 15 quick failed logins → the 11th onwards get 429.
- With `ALLOW_SIGNUPS=false` and an existing organization → sign-up 403 with an explanation; public settings report `allowSignups: false`.
- The gateway image started with the old committed key exits: "JWT_SECRET is a publicly known example key".
- nginx sends the security headers.
- **Not run end to end:** the cloud edition (`--cloud`, billing profile); its pieces are covered by unit tests. No browser click-through yet.

### Tests added
Gateway 26 (`JwtFilterTest`, `AccessPolicyTest`, `JwtSecretValidatorTest`), auth 7 (`AuthServiceSecurityTest`), tenant 5 (`EditionRulesTest`), order boot test now on PostgreSQL. `smoke-test.sh` gained access-control checks (no token, forged token, internal endpoint, spoofed role header, other tenant, token tenant fallback, billing 404 on self-hosted, signed-out token). CI also fails if anything but the web UI is published.

### Upgrading an existing installation
1. Back up: `docker compose exec postgres pg_dumpall -U postgres > backup.sql`.
2. Add the new variables to `.env` (`REDIS_PASSWORD`, a new `JWT_SECRET`, `INVENTORYOS_EDITION`, …). Compare with `.env.example`, or move the old file aside and run `./scripts/init-env.sh`. Keep `POSTGRES_PASSWORD` equal to the password the volume was created with.
3. Orders start empty in PostgreSQL. The old MySQL volume is no longer used.
4. Everyone signs in again (new signing key).

---

## Sign-in, sign-up and account recovery (2026-12-04)

| Before | Now |
|---|---|
| Two-step login (email, then password); every failure said "Invalid credentials" (even rate limits, maintenance, server down); password had a 4-char client check | One screen: email, password with show/hide, "Forgot password?". Specific messages for wrong password, too many attempts, unconfirmed email (with "send a new link"), maintenance, server unreachable. Returns to the page you were on |
| Sign-up: last name required, confirm-password field, password rules not shown; after sign-up you were sent to the login page | Last name optional; show/hide instead of confirm; the installation's password rules shown and ticked off as you type; terms checkbox on Cloud; signed in straight away (or "check your inbox" when `EMAIL_VERIFICATION=required`) |
| No password recovery | `/forgot-password` → email with a 1-hour single-use link → `/reset-password`. Doesn't reveal whether an account exists. Resetting signs out every device |
| Admins created users and had to share a password | **Invitations**: admin enters email + role (+ branch); the person sets their own name and password; 7-day single-use link; pending list with cancel. Works without email (copy the link). "Add with password" kept for people without email |
| No email verification | Confirmation link on sign-up, banner until confirmed, `EMAIL_VERIFICATION=off/optional/required`. Invited, reset and social sign-in accounts count as confirmed. Existing accounts were marked confirmed by the migration |
| Disabling or deleting a user left their sessions working for up to 24 h | Ends every session at once (gateway and auth check `user_revoked_before`) |
| Google and Facebook buttons always shown | Only configured providers are shown (`GET /api/auth/options`) |

Backend: `AccountController`, `AccountService`, `InvitationService`, `AccountEmails`, `MailService` (SMTP or log), `SessionRevocation`, migration `V2__email_verification_and_invitations.sql`, one JSON error format (`AuthExceptionHandler`). Account-recovery endpoints share the sign-in rate limit.
Tests: auth 19 (11 new in `AccountFlowsTest`), gateway 27 (session revocation). The smoke test also covers the invitation flow, single use, staff can't invite, and disabled users signed out.

**Bugs found while testing these flows (fixed):**
- **Auth never enforced `@PreAuthorize`**: `@EnableMethodSecurity` was missing, so any signed-in staff member could create users (including admins) and read the platform `/admin/stats`. Enabled; a boot test now fails if it is ever switched off. Billing had the same gap: it now reads the gateway-verified identity (`GatewayIdentityFilter`) and enforces its rules.
- **Identical tokens:** two sign-ins by the same user in the same second produced the same token, so signing out on one device signed out the other. Every token now has a unique `jti`.
- **Last name:** sign-up rejected a missing last name even though it is optional.
- **Warehouse codes were unique across the whole platform:** a second business couldn't use "WH-01", and the clash returned a 500. Migration V2 makes them unique per tenant; duplicates within a tenant return 409.
- **Same-second session revocation:** a token from the same second as a disable or reset still worked. Now treated as revoked.

Verified 2026-12-04 on a fresh self-hosted stack: smoke test **42/42** on three runs in a row, seed twice in a row, a full password reset through the log link (old session 401, old password refused, link single-use), all dead-letter topics empty.

**Not done:** two-factor authentication; a "change password" form on the Settings page; branded HTML emails (plain text for now).

---

## What is left for you

### Phase 0: one decision left
1. Licence (AGPL-3.0 vs Apache-2.0). Add `LICENSE` in Phase 5.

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
