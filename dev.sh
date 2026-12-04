#!/usr/bin/env bash

set -euo pipefail

# Development: also publish the gateway, services and databases on 127.0.0.1 (docker-compose.dev.yml).
COMPOSE=(docker compose -f docker-compose.yml -f docker-compose.dev.yml)

# Print usage
usage() {
    echo "Usage: $0 [command] [args]"
    echo ""
    echo "Commands:"
    echo "  watch             Start docker compose in watch mode with automatic image pruning"
    echo "  rebuild <svc>     Rebuild a service image from source, restart it, and prune old images"
    echo "  rebuild-all       Rebuild every image from source, restart, and prune old images"
    echo "  prune             Remove all dangling Docker images to free up space"
    echo "  help              Show this help message"
    echo ""
    echo "Available services:"
    echo "  auth-service, inventory-service, movement-service, order-service,"
    echo "  tenant-service, warehouse-service, billing-service, alert-service, api-gateway, frontend"
}

# Resolve directory mapping from service name to maven folder
get_service_dir() {
    case "$1" in
        auth-service) echo "services/Auth" ;;
        inventory-service) echo "services/Microservice1" ;;
        movement-service) echo "services/MovementMcs" ;;
        order-service) echo "services/OrderSvc" ;;
        tenant-service) echo "services/TenantMvc" ;;
        warehouse-service) echo "services/WareHousemcs" ;;
        billing-service) echo "services/Billing-Payment" ;;
        alert-service) echo "services/AlertSvc" ;;
        api-gateway) echo "api-gateway" ;;
        frontend) echo "cloudspan-inventory" ;;
        *) echo "" ;;
    esac
}

prune_dangling() {
    echo "=== Cleaning up dangling/old images ==="
    docker image prune -f
}

rebuild_service() {
    local svc="$1"
    local dir
    dir=$(get_service_dir "$svc")
    
    if [ -z "$dir" ]; then
        echo "Error: Unknown service '$svc'"
        usage
        exit 1
    fi
    
    # Images compile from source (multi-stage Dockerfile), so no local Maven build is needed.
    echo "=== Rebuilding Docker Container for $svc ==="
    "${COMPOSE[@]}" up -d --build "$svc"
    
    prune_dangling
}

# Main command dispatcher
if [ $# -lt 1 ]; then
    usage
    exit 1
fi

CMD="$1"
shift

case "$CMD" in
    watch)
        echo "=== Launching Docker Compose Watch with Auto-Pruning ==="
        echo "Docker Compose will automatically rebuild containers when build artifacts are updated."
        "${COMPOSE[@]}" up --watch --prune
        ;;
    rebuild)
        if [ $# -lt 1 ]; then
            echo "Error: Rebuild command requires a service name."
            usage
            exit 1
        fi
        rebuild_service "$1"
        ;;
    rebuild-all)
        echo "=== Compiling and Rebuilding ALL Services ==="
        services=("auth-service" "inventory-service" "movement-service" "order-service" "tenant-service" "warehouse-service" "billing-service" "alert-service" "api-gateway" "frontend")
        for svc in "${services[@]}"; do
            rebuild_service "$svc"
        done
        ;;
    prune)
        prune_dangling
        ;;
    help|--help|-h)
        usage
        ;;
    *)
        echo "Error: Unknown command '$CMD'"
        usage
        exit 1
        ;;
esac
