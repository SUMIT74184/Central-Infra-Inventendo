#!/usr/bin/env bash

set -euo pipefail

# Print usage
usage() {
    echo "Usage: $0 [command] [args]"
    echo ""
    echo "Commands:"
    echo "  watch             Start docker compose in watch mode with automatic image pruning"
    echo "  rebuild <svc>     Compile a service with Maven, rebuild its container, and prune old images"
    echo "  rebuild-all       Compile all services with Maven, rebuild their containers, and prune old images"
    echo "  prune             Remove all dangling Docker images to free up space"
    echo "  help              Show this help message"
    echo ""
    echo "Available services:"
    echo "  auth-service, inventory-service, movement-service, order-service,"
    echo "  tenant-service, warehouse-service, billing-service, alert-service, api-gateway"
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
    
    echo "=== Building JAR for $svc in $dir ==="
    if [ -f "$dir/mvnw" ]; then
        (cd "$dir" && chmod +x mvnw && ./mvnw clean package -DskipTests)
    else
        (cd "$dir" && mvn clean package -DskipTests)
    fi
    
    echo "=== Rebuilding Docker Container for $svc ==="
    docker compose up -d --build "$svc"
    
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
        docker compose up --watch --prune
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
        services=("auth-service" "inventory-service" "movement-service" "order-service" "tenant-service" "warehouse-service" "billing-service" "alert-service" "api-gateway")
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
