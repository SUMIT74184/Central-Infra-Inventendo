package com.app.apigateways.filter;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.app.apigateways.security.TenantDirectory;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Enforces each tenant's daily API call quota (the plan's apiRateLimit; -1 = unlimited).
 * Runs after JwtFilter, which resolves the tenant. Super admins and unauthenticated
 * public routes are not metered. Counters live in memory and reset at UTC midnight.
 * Every metered response carries X-RateLimit-Limit / X-RateLimit-Used headers.
 */
@Component
public class PlanQuotaFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(PlanQuotaFilter.class);
    private static final long UNLIMITED = -1;

    private final TenantDirectory tenants;
    private final Map<String, AtomicLong> counters = new ConcurrentHashMap<>();
    private volatile LocalDate counterDay = LocalDate.now(ZoneOffset.UTC);

    public PlanQuotaFilter(TenantDirectory tenants) {
        this.tenants = tenants;
    }

    @Override
    public int getOrder() {
        return 1; // after JwtFilter (-1) and MaintenanceFilter (0)
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String tenantId = exchange.getAttribute(JwtFilter.ATTR_TENANT_ID);
        List<String> roles = exchange.getAttribute(JwtFilter.ATTR_ROLES);
        if (tenantId == null || tenantId.isBlank() || (roles != null && roles.contains("SUPER_ADMIN"))) {
            return chain.filter(exchange);
        }

        return limitFor(tenantId).flatMap(limit -> {
            long used = counterFor(tenantId).incrementAndGet();
            var headers = exchange.getResponse().getHeaders();
            headers.set("X-RateLimit-Limit", String.valueOf(limit));
            headers.set("X-RateLimit-Used", String.valueOf(used));

            if (limit != UNLIMITED && used > limit) {
                log.warn("Tenant {} exceeded its daily API quota ({}/{})", tenantId, used, limit);
                exchange.getResponse().setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
                headers.setContentType(MediaType.APPLICATION_JSON);
                String body = String.format(
                        "{\"status\":429,\"error\":\"plan_quota_exceeded\",\"message\":\"Daily API quota of %d calls reached for your plan. Upgrade your plan or try again after midnight UTC.\"}",
                        limit);
                return exchange.getResponse().writeWith(Mono.just(
                        exchange.getResponse().bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8))));
            }
            return chain.filter(exchange);
        });
    }

    private AtomicLong counterFor(String tenantId) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        if (!today.equals(counterDay)) {
            synchronized (this) {
                if (!today.equals(counterDay)) {
                    counters.clear();
                    counterDay = today;
                }
            }
        }
        return counters.computeIfAbsent(tenantId, k -> new AtomicLong());
    }

    private Mono<Long> limitFor(String tenantId) {
        return tenants.lookup(tenantId)
                .map(TenantDirectory.TenantInfo::apiRateLimit)
                .onErrorResume(e -> {
                    // Fail open: never block traffic because the tenant service is unavailable
                    TenantDirectory.TenantInfo last = tenants.lastKnown(tenantId);
                    return Mono.just(last != null ? last.apiRateLimit() : UNLIMITED);
                });
    }
}
