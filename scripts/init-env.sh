#!/usr/bin/env bash
# Creates .env from .env.example with random secrets (database and Redis passwords, token signing key).
#
#   ./scripts/init-env.sh                 # self-hosted edition
#   ./scripts/init-env.sh --cloud         # InventoryOS Cloud (billing + super-admin)
#   ./scripts/init-env.sh --force         # overwrite an existing .env (signs everyone out!)
set -euo pipefail
cd "$(dirname "$0")/.."

FORCE=0; EDITION=self-hosted
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    --cloud) EDITION=cloud ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

if [[ -f .env && $FORCE -eq 0 ]]; then
  echo ".env already exists; leaving it alone. Use --force to regenerate it (this changes passwords and signs everyone out)."
  exit 0
fi
command -v openssl >/dev/null || { echo "openssl is required" >&2; exit 1; }

# Letters and digits only, so the values are safe in URLs and shell commands.
password() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 32; }

POSTGRES_PASSWORD=$(password)
REDIS_PASSWORD=$(password)
JWT_SECRET=$(openssl rand -base64 64 | tr -d '\n')
PROFILES=""; [[ $EDITION == cloud ]] && PROFILES=cloud

umask 077
sed -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$POSTGRES_PASSWORD|" \
    -e "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$REDIS_PASSWORD|" \
    -e "s|^JWT_SECRET=.*|JWT_SECRET=$JWT_SECRET|" \
    -e "s|^INVENTORYOS_EDITION=.*|INVENTORYOS_EDITION=$EDITION|" \
    -e "s|^COMPOSE_PROFILES=.*|COMPOSE_PROFILES=$PROFILES|" \
    .env.example > .env

echo "Wrote .env ($EDITION edition) with new random secrets. Keep it private and back it up."
echo "Note: POSTGRES_PASSWORD only takes effect when the database volume is first created."
