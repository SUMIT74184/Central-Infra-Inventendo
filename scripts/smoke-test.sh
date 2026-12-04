#!/usr/bin/env bash
# End-to-end check of the running stack through its public URL: access control, stock reservations,
# cancellation, shipping via Kafka (order → movement → inventory), purchase-order receiving, CSV export.
# Exits non-zero if any check fails. Used by CI after `docker compose up`.
#
#   ./scripts/smoke-test.sh
source "$(dirname "$0")/lib.sh"

FAILED=0
pass() { echo "  PASS  $1"; }
fail() { echo "  FAIL  $1"; FAILED=1; }
check() { # check "description" actual expected
  if [[ "$2" == "$3" ]]; then pass "$1"; else fail "$1 (expected $3, got $2)"; fi
}
# eventually "description" expected command...  (retries for up to 60 s; for Kafka-driven effects)
eventually() {
  local desc="$1" expected="$2"; shift 2
  local actual=""
  for _ in $(seq 1 30); do
    actual=$("$@" 2>/dev/null || true)
    [[ "$actual" == "$expected" ]] && { pass "$desc"; return 0; }
    sleep 2
  done
  fail "$desc (expected $expected, got $actual)"
}

wait_for_api
RUN=$(date +%s)$((RANDOM % 1000))
echo "Setting up a throwaway business ..."
create_business "Smoke Test $RUN" "smoke+$RUN@example.com" "Smoke@12345"
WH=$(create_warehouse "SMK-$RUN" "Smoke Warehouse" "Thane")
SKU="SMK-$RUN"
PID=$(create_item "$SKU" "Smoke item" 10 2 100 50.00 "$WH" "Smoke Warehouse" Test)

echo "Access control"
http_code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
EDITION=$(json_get "$(curl -fsS "$API/api/v1/tenants/platform/public-settings")" edition)
b64url() { printf '%s' "$1" | base64 | tr -d '=\n' | tr '/+' '_-'; }
FORGED="$(b64url '{"alg":"HS256","typ":"JWT"}').$(b64url '{"sub":"x@example.com","tokenType":"ACCESS","roles":["SUPER_ADMIN"],"exp":9999999999}').c2lnbmF0dXJl"
check "API needs a sign-in (401)" "$(http_code "$API/api/v1/inventory")" "401"
check "forged token rejected (401)" "$(http_code -H "Authorization: Bearer $FORGED" "$API/api/v1/inventory")" "401"
check "organization registration not reachable from outside (404)" \
  "$(http_code -X POST -H 'Content-Type: application/json' -d '{}' "$API/api/v1/tenants/organization/register")" "404"
check "spoofed X-User-Roles grants nothing (403)" \
  "$(http_code -H "Authorization: Bearer $TOKEN" -H "X-User-Roles: SUPER_ADMIN" "$API/api/orders/admin/stats")" "403"
check "another tenant's data is refused (403)" \
  "$(http_code -H "Authorization: Bearer $TOKEN" -H "X-Tenant-Id: someone-else-default" "$API/api/v1/inventory")" "403"
check "tenant comes from the token when none is sent" \
  "$(http_code -H "Authorization: Bearer $TOKEN" "$API/api/v1/inventory")" "200"
if [[ "$EDITION" == "self-hosted" ]]; then
  check "billing is not part of self-hosted (404)" "$(http_code -H "Authorization: Bearer $TOKEN" "$API/api/billing/invoices")" "404"
fi
MAIN_TOKEN="$TOKEN"
login "smoke+$RUN@example.com" "Smoke@12345"
curl -s -o /dev/null -X POST "$API/api/auth/logout" -H "Authorization: Bearer $TOKEN"
check "signed-out token rejected (401)" "$(http_code -H "Authorization: Bearer $TOKEN" "$API/api/v1/inventory")" "401"
TOKEN="$MAIN_TOKEN"

echo "Invitations and account recovery"
check "forgot-password doesn't reveal accounts (202)" \
  "$(http_code -X POST -H 'Content-Type: application/json' -d '{"email":"nobody-'$RUN'@example.com"}' "$API/api/auth/password/forgot")" "202"
INV=$(api_ok POST /api/auth/invitations "{\"email\":\"staff+$RUN@example.com\",\"role\":\"STAFF\"}")
INV_TOKEN=$(json_get "$INV" inviteUrl | sed 's/.*#token=//')
check "invitation is pending" "$(json_get "$(api_ok GET /api/auth/invitations)" 0.email)" "staff+$RUN@example.com"
check "invitation preview shows the email" "$(json_get "$(api_ok GET "/api/auth/invitations/preview?token=$INV_TOKEN")" email)" "staff+$RUN@example.com"
MAIN_TOKEN="$TOKEN"; MAIN_TENANT="$TENANT"; TOKEN=""
ACC=$(api_ok POST /api/auth/invitations/accept "{\"token\":\"$INV_TOKEN\",\"firstName\":\"Ravi\",\"password\":\"Staff@12345\"}")
check "invited person joins the inviter's tenant" "$(json_get "$ACC" tenantId)" "$MAIN_TENANT"
check "invited person gets the invited role" "$(json_get "$ACC" roles.0)" "STAFF"
STAFF_TOKEN=$(json_get "$ACC" accessToken); STAFF_ID=$(json_get "$ACC" userId)
api POST /api/auth/invitations/accept "{\"token\":\"$INV_TOKEN\",\"firstName\":\"X\",\"password\":\"Staff@12345\"}" >/dev/null; status
check "an invitation works only once (400)" "$HTTP_STATUS" "400"
check "staff can't invite (403)" "$(http_code -X POST -H "Authorization: Bearer $STAFF_TOKEN" -H 'Content-Type: application/json' -d '{"email":"x@example.com"}' "$API/api/auth/invitations")" "403"
check "staff token works" "$(http_code -H "Authorization: Bearer $STAFF_TOKEN" "$API/api/v1/inventory")" "200"
TOKEN="$MAIN_TOKEN"; TENANT="$MAIN_TENANT"
api_ok PUT "/api/auth/users/$STAFF_ID" '{"enabled":false}' >/dev/null
check "disabling a user signs them out everywhere (401)" "$(http_code -H "Authorization: Bearer $STAFF_TOKEN" "$API/api/v1/inventory")" "401"
api POST /api/auth/login '{"email":"staff+'$RUN'@example.com","password":"Staff@12345"}' >/dev/null; status
check "disabled user can't sign in" "$HTTP_STATUS" "400"

order() { # order QTY → prints order JSON (and sets HTTP_STATUS)
  api POST /api/orders "{\"customerId\":1,\"customerName\":\"Smoke\",\"shippingAddress\":\"Thane\",\"items\":[{\"productId\":$PID,\"quantity\":$1}]}"
}

echo "Reservations"
O1=$(order 3); status; check "order is created" "$HTTP_STATUS" "201"
O1_ID=$(json_get "$O1" id)
check "order is confirmed" "$(json_get "$O1" status)" "CONFIRMED"
check "3 units reserved" "$(item_field "$SKU" reservedQuantity)" "3"
check "7 units available" "$(item_field "$SKU" availableQuantity)" "7"

order 50 >/dev/null; status; check "ordering more than available is rejected (409)" "$HTTP_STATUS" "409"
check "rejected order reserves nothing" "$(item_field "$SKU" reservedQuantity)" "3"

echo "Cancellation returns stock without deducting it"
api_ok DELETE "/api/orders/$O1_ID" >/dev/null
check "reservation released" "$(item_field "$SKU" reservedQuantity)" "0"
check "on-hand unchanged after cancel" "$(item_field "$SKU" quantity)" "10"
api DELETE "/api/orders/$O1_ID" >/dev/null; status
check "cancelling twice is rejected (409)" "$HTTP_STATUS" "409"
check "second cancel changes nothing" "$(item_field "$SKU" quantity)" "10"

echo "Shipping (order → movement → inventory over Kafka)"
O2=$(order 4); O2_ID=$(json_get "$O2" id)
api_ok PUT "/api/orders/$O2_ID/status?status=PROCESSING" >/dev/null
eventually "shipped units leave on-hand stock" "6" item_field "$SKU" quantity
eventually "reservation consumed" "0" item_field "$SKU" reservedQuantity
api PUT "/api/orders/$O2_ID/status?status=SHIPPED" >/dev/null; status
check "PROCESSING → SHIPPED allowed" "$HTTP_STATUS" "200"
sleep 5
check "no double deduction after SHIPPED" "$(item_field "$SKU" quantity)" "6"
api DELETE "/api/orders/$O2_ID" >/dev/null; status
check "shipped order cannot be cancelled (409)" "$HTTP_STATUS" "409"

echo "Purchase order and goods receiving"
SUP=$(api_ok POST /api/v1/suppliers "{\"code\":\"SUP-$RUN\",\"name\":\"Smoke Supplier\"}")
PO=$(api_ok POST /api/v1/purchase-orders "{\"supplierId\":$(json_get "$SUP" id),\"warehouseId\":\"$WH\",\"lines\":[{\"sku\":\"$SKU\",\"quantity\":20,\"unitCost\":40}]}")
PO_ID=$(json_get "$PO" id); LINE=$(json_get "$PO" lines.0.id); PO_NO=$(json_get "$PO" poNumber)
check "purchase order starts as draft" "$(json_get "$PO" status)" "DRAFT"
api POST "/api/v1/purchase-orders/$PO_ID/receive" "{\"lines\":[{\"lineId\":$LINE,\"quantity\":1}]}" >/dev/null; status
check "cannot receive against a draft (409)" "$HTTP_STATUS" "409"
api_ok POST "/api/v1/purchase-orders/$PO_ID/submit" >/dev/null
RECEIPT="{\"receiptKey\":\"smoke-$RUN\",\"lines\":[{\"lineId\":$LINE,\"quantity\":15,\"batchNumber\":\"B-$RUN\",\"expiryDate\":\"2030-01-31\"}]}"
R=$(api_ok POST "/api/v1/purchase-orders/$PO_ID/receive" "$RECEIPT")
check "partial receipt" "$(json_get "$R" status)" "PARTIALLY_RECEIVED"
check "received units added to stock" "$(item_field "$SKU" quantity)" "21"
api_ok POST "/api/v1/purchase-orders/$PO_ID/receive" "$RECEIPT" >/dev/null
check "same receipt twice adds stock once" "$(item_field "$SKU" quantity)" "21"
api POST "/api/v1/purchase-orders/$PO_ID/receive" "{\"lines\":[{\"lineId\":$LINE,\"quantity\":6}]}" >/dev/null; status
check "over-receipt rejected (409)" "$HTTP_STATUS" "409"
check "batch recorded" "$(json_get "$(api_ok GET "/api/v1/inventory/$SKU/batches")" 0.batchNumber)" "B-$RUN"
movement_for_po() { api_ok GET /api/v1/movements | python3 -c "import json,sys; print(sum(1 for m in json.load(sys.stdin) if m.get('referenceNumber')=='$PO_NO' and m.get('movementType')=='IN'))"; }
eventually "goods receipt recorded as IN movement" "1" movement_for_po

echo "CSV export"
CSV=$(curl -sS "$API/api/v1/inventory/export" -H "Authorization: Bearer $TOKEN" -H "X-Tenant-Id: $TENANT")
if grep -q "^$SKU,Smoke item" <<<"$CSV"; then pass "export contains the product"; else fail "export contains the product"; fi

echo
if [[ $FAILED -eq 0 ]]; then echo "All smoke checks passed."; else echo "Some smoke checks FAILED."; exit 1; fi
