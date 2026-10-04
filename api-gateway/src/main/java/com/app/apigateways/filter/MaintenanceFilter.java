package com.app.apigateways.filter;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * While the platform is in maintenance mode (System Settings), every request except
 * sign-in and super-admin traffic is answered with 503 and the maintenance message.
 */
@Component
public class MaintenanceFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(MaintenanceFilter.class);
    private static final Duration CACHE_TTL = Duration.ofSeconds(15);
    private static final List<String> ALWAYS_OPEN = List.of(
            "/api/auth/", "/oauth2/", "/login/oauth2/", "/actuator/", "/api/v1/tenants/platform/public-settings");

    private record State(boolean on, String message, Instant fetchedAt) {}

    private final WebClient tenantClient;
    private volatile State state = new State(false, "", Instant.EPOCH);

    public MaintenanceFilter(WebClient.Builder builder,
                             @Value("${TENANT_SERVICE_URL:http://tenant-service:8084}") String tenantServiceUrl) {
        this.tenantClient = builder.baseUrl(tenantServiceUrl).build();
    }

    @Override
    public int getOrder() {
        return 0; // after JwtFilter (-1), which resolves the caller's roles
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String path = exchange.getRequest().getURI().getPath();
        if (ALWAYS_OPEN.stream().anyMatch(path::startsWith)) {
            return chain.filter(exchange);
        }
        List<String> roles = exchange.getAttribute(JwtFilter.ATTR_ROLES);
        if (roles != null && roles.contains("SUPER_ADMIN")) {
            return chain.filter(exchange);
        }

        return currentState().flatMap(s -> {
            if (!s.on()) return chain.filter(exchange);
            exchange.getResponse().setStatusCode(HttpStatus.SERVICE_UNAVAILABLE);
            exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
            String body = "{\"status\":503,\"error\":\"maintenance\",\"message\":\"" + escape(s.message()) + "\"}";
            return exchange.getResponse().writeWith(Mono.just(
                    exchange.getResponse().bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8))));
        });
    }

    private Mono<State> currentState() {
        State cached = state;
        if (cached.fetchedAt().plus(CACHE_TTL).isAfter(Instant.now())) {
            return Mono.just(cached);
        }
        return tenantClient.get()
                .uri("/api/v1/tenants/platform/public-settings")
                .retrieve()
                .bodyToMono(Map.class)
                .map(m -> new State(Boolean.TRUE.equals(m.get("maintenanceMode")),
                        m.get("maintenanceMessage") != null ? m.get("maintenanceMessage").toString() : "", Instant.now()))
                .timeout(Duration.ofSeconds(3))
                .onErrorResume(e -> {
                    // Fail open: keep the last known state if settings can't be read
                    log.warn("Could not load maintenance state: {}", e.getMessage());
                    return Mono.just(new State(cached.on(), cached.message(), Instant.now()));
                })
                .doOnNext(s -> state = s);
    }

    private static String escape(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ");
    }
}
