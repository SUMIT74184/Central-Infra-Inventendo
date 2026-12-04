#!/usr/bin/env bash
# Creates a demo business with warehouses, products, a supplier, purchase orders and orders,
# using only the public API. Each run creates a new demo business, so on a self-hosted install
# either run it before anyone signs up or set ALLOW_SIGNUPS=true in .env.
#
#   ./scripts/seed-demo.sh                 # against http://localhost:3000
#   API_URL=https://my.host ./scripts/seed-demo.sh
source "$(dirname "$0")/lib.sh"

wait_for_api

SUFFIX=$(date +%s)
EMAIL="${DEMO_EMAIL:-demo+$SUFFIX@example.com}"
PASSWORD="${DEMO_PASSWORD:-Demo@12345}"

echo "Creating demo business 'Bhiwandi Distributors' ..."
create_business "Bhiwandi Distributors $SUFFIX" "$EMAIL" "$PASSWORD"

# New organizations start on the Free plan (1 warehouse, 100 SKUs); the demo stays within it.
echo "Warehouse ..."
WH1=$(create_warehouse "BHW-01" "Bhiwandi Main" "Bhiwandi")
WH2="$WH1"

echo "Products ..."
create_item RICE-BAS-25 "Basmati Rice 25kg"      120 30 400 1850.00 "$WH1" "Bhiwandi Main" Grocery  >/dev/null
create_item ATTA-10     "Whole Wheat Atta 10kg"   80 25 300  420.00 "$WH1" "Bhiwandi Main" Grocery  >/dev/null
OIL=$(create_item OIL-SUN-1L "Sunflower Oil 1L"   40 50 500  165.00 "$WH1" "Bhiwandi Main" Grocery)
create_item SUGAR-5     "Sugar 5kg"                60 20 250  230.00 "$WH1" "Bhiwandi Main" Grocery  >/dev/null
DAL=$(create_item DAL-TUR-1 "Toor Dal 1kg"        150 40 600  160.00 "$WH1" "Bhiwandi Main" Pulses)
create_item SOAP-100    "Bath Soap 100g (pack 4)" 200 50 800  140.00 "$WH1" "Bhiwandi Main" Personal >/dev/null

echo "Supplier and purchase orders ..."
SUP=$(api_ok POST /api/v1/suppliers '{"code":"SUP-KONKAN","name":"Konkan Agro Traders","contactName":"Prakash Patil","email":"orders@konkan-agro.example","phone":"+91-90000-00000","address":"APMC Market, Vashi, Navi Mumbai","paymentTermsDays":30,"leadTimeDays":5}')
SUP_ID=$(json_get "$SUP" id)

PO=$(api_ok POST /api/v1/purchase-orders "{\"supplierId\":$SUP_ID,\"warehouseId\":\"$WH1\",\"notes\":\"Monthly restock\",\"lines\":[{\"sku\":\"OIL-SUN-1L\",\"quantity\":200,\"unitCost\":150.00},{\"sku\":\"RICE-BAS-25\",\"quantity\":50,\"unitCost\":1700.00}]}")
PO_ID=$(json_get "$PO" id)
api_ok POST "/api/v1/purchase-orders/$PO_ID/submit" >/dev/null
OIL_LINE=$(json_get "$PO" lines.0.id)
EXPIRY=$(python3 -c 'import datetime; print((datetime.date.today()+datetime.timedelta(days=180)).isoformat())')
api_ok POST "/api/v1/purchase-orders/$PO_ID/receive" "{\"receiptKey\":\"seed-$SUFFIX\",\"lines\":[{\"lineId\":$OIL_LINE,\"quantity\":120,\"batchNumber\":\"SUN-$SUFFIX\",\"expiryDate\":\"$EXPIRY\"}]}" >/dev/null

api_ok POST /api/v1/purchase-orders "{\"supplierId\":$SUP_ID,\"warehouseId\":\"$WH2\",\"notes\":\"Draft for next week\",\"lines\":[{\"sku\":\"DAL-TUR-1\",\"quantity\":300}]}" >/dev/null

echo "Customer orders ..."
api_ok POST /api/orders "{\"customerId\":101,\"customerName\":\"Shree Kirana Stores\",\"customerEmail\":\"shree@example.com\",\"shippingAddress\":\"Kalyan West\",\"items\":[{\"productId\":$OIL,\"quantity\":24},{\"productId\":$DAL,\"quantity\":30}]}" >/dev/null
api_ok POST /api/orders "{\"customerId\":102,\"customerName\":\"Mumbai Mart\",\"shippingAddress\":\"Dadar East\",\"items\":[{\"productId\":$DAL,\"quantity\":12}]}" >/dev/null

cat <<MSG

Demo data ready.
  Web UI:   ${PUBLIC_URL:-http://localhost:3000}
  Email:    $EMAIL
  Password: $PASSWORD
MSG
