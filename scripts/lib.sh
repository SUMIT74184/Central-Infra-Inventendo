#!/usr/bin/env bash
# Shared helpers for seed-demo.sh and smoke-test.sh. Talks to the public URL only (the web UI's
# nginx forwards /api to the gateway), exactly like a browser.
set -euo pipefail

API="${API_URL:-http://localhost:${FRONTEND_PORT:-3000}}"
TOKEN=""
TENANT=""

need() { command -v "$1" >/dev/null 2>&1 || { echo "This script needs '$1'." >&2; exit 1; }; }
need curl
need python3

# json_get '<json>' 'path.to.field'   (supports list indexes: items.0.id)
json_get() {
  python3 -c '
import json, sys
data = json.loads(sys.argv[1])
for part in sys.argv[2].split("."):
    data = data[int(part)] if isinstance(data, list) else data.get(part)
    if data is None: break
print("" if data is None else (json.dumps(data) if isinstance(data, (dict, list)) else data))
' "$1" "$2"
}

# api METHOD PATH [JSON_BODY]  → prints body. Never exits on HTTP errors.
# The status code is written to a file because api usually runs in a $(...) subshell;
# read it with the HTTP_STATUS variable refreshed by `status`.
STATUS_FILE=$(mktemp)
trap 'rm -f "$STATUS_FILE"' EXIT
HTTP_STATUS=0
status() { HTTP_STATUS=$(cat "$STATUS_FILE"); }
api() {
  local method="$1" path="$2" body="${3:-}" out
  local args=(-sS -X "$method" "$API$path" -H "Content-Type: application/json" -w $'\n%{http_code}')
  [[ -n "$TOKEN" ]] && args+=(-H "Authorization: Bearer $TOKEN")
  [[ -n "$TENANT" ]] && args+=(-H "X-Tenant-Id: $TENANT")
  [[ -n "$body" ]] && args+=(--data "$body")
  # Sign-in endpoints are rate limited per IP (10, then 1/s): wait and retry instead of failing.
  for attempt in 1 2 3 4 5 6; do
    out=$(curl "${args[@]}") || { echo 000 > "$STATUS_FILE"; echo ""; return 0; }
    [[ "${out##*$'\n'}" == 429 ]] || break
    sleep $((attempt * 2))
  done
  echo "${out##*$'\n'}" > "$STATUS_FILE"
  printf '%s' "${out%$'\n'*}"
}

# api_ok METHOD PATH [BODY] → like api, but fails loudly on non-2xx.
api_ok() {
  local res
  res=$(api "$@"); status
  if [[ "$HTTP_STATUS" != 2* ]]; then
    echo "ERROR: $1 $2 → HTTP $HTTP_STATUS: $res" >&2
    exit 1
  fi
  printf '%s' "$res"
}

wait_for_api() {
  echo -n "Waiting for the API at $API "
  for _ in $(seq 1 90); do
    if curl -fsS "$API/api/v1/tenants/platform/public-settings" 2>/dev/null | grep -q '"edition"'; then echo " ready"; return 0; fi
    echo -n "."; sleep 2
  done
  echo; echo "The API did not become healthy. Check: docker compose ps" >&2; exit 1
}

# create_business NAME EMAIL PASSWORD → signs up a new organization and its admin, logs in,
# sets TOKEN and TENANT. On a self-hosted install only the first sign-up is allowed unless
# ALLOW_SIGNUPS=true is set in .env.
create_business() {
  local name="$1" email="$2" password="$3"
  api_ok POST /api/auth/register "{\"firstName\":\"Demo\",\"email\":\"$email\",\"password\":\"$password\",\"organizationName\":\"$name\"}" >/dev/null
  login "$email" "$password"
}

login() {
  local res
  res=$(api_ok POST /api/auth/login "{\"email\":\"$1\",\"password\":\"$2\"}")
  TOKEN=$(json_get "$res" accessToken)
  TENANT=$(json_get "$res" tenantId)
}

# create_warehouse CODE NAME CITY → prints id
create_warehouse() {
  local res
  res=$(api_ok POST /api/v1/warehouses "{\"warehouseCode\":\"$1\",\"name\":\"$2\",\"location\":\"$3\",\"city\":\"$3\",\"country\":\"India\",\"managerName\":\"Demo Manager\",\"capacity\":10000,\"currentUtilization\":0,\"status\":\"ACTIVE\",\"type\":\"distribution\"}")
  json_get "$res" id
}

# create_item SKU NAME QTY REORDER MAX PRICE WAREHOUSE_ID WAREHOUSE_NAME CATEGORY → prints id
create_item() {
  local res
  res=$(api_ok POST /api/v1/inventory "{\"sku\":\"$1\",\"productName\":\"$2\",\"description\":\"$2\",\"quantity\":$3,\"reorderLevel\":$4,\"maxStockLevel\":$5,\"unitPrice\":$6,\"warehouseId\":\"$7\",\"warehouseName\":\"$8\",\"category\":\"$9\"}")
  json_get "$res" id
}

item_field() { json_get "$(api_ok GET "/api/v1/inventory/$1")" "$2"; }
