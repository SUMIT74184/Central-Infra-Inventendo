package com.app.apigateways.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Looks up which organisation a tenant belongs to and its daily API quota, from the tenant
 * service. Answers are cached for a minute. Used to decide whether an org admin may act on a
 * tenant (by its real organisation, not by its name) and by the plan quota filter.
 */
@Component
public class TenantDirectory {

    private static final Logger log = LoggerFactory.getLogger(TenantDirectory.class);
    private static final Duration TTL = Duration.ofSeconds(60);
    public static final long UNLIMITED = -1;

    /** exists=false means the tenant service says there is no such tenant. */
    public record TenantInfo(boolean exists, String orgCode, long apiRateLimit) {
        static final TenantInfo MISSING = new TenantInfo(false, null, UNLIMITED);
    }

    private record Cached(TenantInfo info, Instant fetchedAt) {}

    private final WebClient client;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public TenantDirectory(WebClient.Builder builder,
                           @Value("${TENANT_SERVICE_URL:http://tenant-service:8084}") String tenantServiceUrl) {
        this.client = builder.baseUrl(tenantServiceUrl).build();
    }

    /** Errors (tenant service down) propagate; callers decide whether to fail open or closed. */
    public Mono<TenantInfo> lookup(String tenantCode) {
        Cached cached = cache.get(tenantCode);
        if (cached != null && cached.fetchedAt().plus(TTL).isAfter(Instant.now())) {
            return Mono.just(cached.info());
        }
        return client.get()
                .uri("/api/v1/tenants/{code}", tenantCode)
                .retrieve()
                .bodyToMono(Map.class)
                .map(t -> new TenantInfo(true,
                        t.get("orgCode") != null ? t.get("orgCode").toString() : null,
                        t.get("apiRateLimit") instanceof Number n ? n.longValue() : UNLIMITED))
                .onErrorResume(WebClientResponseException.class, e ->
                        e.getStatusCode() == HttpStatus.NOT_FOUND ? Mono.just(TenantInfo.MISSING) : Mono.error(e))
                .timeout(Duration.ofSeconds(3))
                .doOnNext(info -> cache.put(tenantCode, new Cached(info, Instant.now())))
                .doOnError(e -> log.warn("Tenant lookup for {} failed: {}", tenantCode, e.getMessage()));
    }

    /** Last known answer even if stale, for fail-open uses such as quotas. */
    public TenantInfo lastKnown(String tenantCode) {
        Cached cached = cache.get(tenantCode);
        return cached != null ? cached.info() : null;
    }
}
