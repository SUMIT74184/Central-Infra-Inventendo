package com.app.apigateways.filter;

import com.app.apigateways.security.AccessPolicy;
import com.app.apigateways.security.Caller;
import com.app.apigateways.security.Edition;
import com.app.apigateways.security.TenantDirectory;
import com.app.apigateways.security.TokenVerifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * The only way into the platform. For every request it:
 * <ol>
 *   <li>drops identity headers the client tried to set (X-User-*, X-Org-Id);</li>
 *   <li>blocks endpoints that are internal, or that this edition does not include;</li>
 *   <li>verifies the access token's signature and expiry, and that it was not signed out;</li>
 *   <li>applies role rules (super-admin / org-admin endpoints);</li>
 *   <li>checks every tenant the request names (X-Tenant-Id, X-Tenant-Code, URL path) is one the
 *       caller may use: their own, or for an org admin, one whose organisation is theirs;</li>
 *   <li>forwards the verified identity in X-User-Id, X-User-Email, X-User-Roles, X-Org-Id, and
 *       X-Tenant-Id (taken from the token when the client did not choose a tenant).</li>
 * </ol>
 */
@Component
public class JwtFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(JwtFilter.class);

    public static final String ATTR_TENANT_ID = "auth.tenantId";
    public static final String ATTR_ROLES = "auth.roles";
    static final String BLACKLIST_PREFIX = "blacklisted_token:";
    /** Set by the auth service after a password reset or when an account is disabled/deleted. */
    static final String REVOKED_PREFIX = "user_revoked_before:";

    private final TokenVerifier verifier;
    private final TenantDirectory tenants;
    private final ReactiveStringRedisTemplate redis;
    private final Edition edition;

    public JwtFilter(TokenVerifier verifier, TenantDirectory tenants, ReactiveStringRedisTemplate redis,
                     @Value("${INVENTORYOS_EDITION:self-hosted}") String edition) {
        this.verifier = verifier;
        this.tenants = tenants;
        this.redis = redis;
        this.edition = Edition.parse(edition);
        log.info("InventoryOS edition: {}", this.edition);
    }

    @Override
    public int getOrder() {
        return -1; // before MaintenanceFilter and PlanQuotaFilter
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getURI().getPath();
        String method = request.getMethod().name();

        if (AccessPolicy.isInternalOnly(path)) {
            return reject(exchange, HttpStatus.NOT_FOUND, "not_found", "Not found");
        }
        if (edition == Edition.SELF_HOSTED && AccessPolicy.isCloudOnly(path)) {
            return reject(exchange, HttpStatus.NOT_FOUND, "not_available",
                    "This feature is part of InventoryOS Cloud and is not available on self-hosted installations.");
        }

        ServerHttpRequest.Builder forwarded = request.mutate()
                .headers(h -> AccessPolicy.IDENTITY_HEADERS.forEach(h::remove));

        if (AccessPolicy.isPublic(path, edition) || "OPTIONS".equals(method)) {
            return chain.filter(exchange.mutate().request(forwarded.build()).build());
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return reject(exchange, HttpStatus.UNAUTHORIZED, "unauthorized", "Sign in to continue.");
        }
        String token = authHeader.substring(7).trim();
        Optional<Caller> verified = verifier.verify(token);
        if (verified.isEmpty()) {
            return reject(exchange, HttpStatus.UNAUTHORIZED, "invalid_token", "Your session is invalid or has expired. Sign in again.");
        }
        Caller caller = verified.get();

        return isSignedOut(token, caller).flatMap(signedOut -> {
            if (signedOut) {
                return reject(exchange, HttpStatus.UNAUTHORIZED, "invalid_token", "You have signed out. Sign in again.");
            }
            if (caller.isSuperAdmin() && edition == Edition.SELF_HOSTED) {
                return reject(exchange, HttpStatus.FORBIDDEN, "forbidden",
                        "Super-admin accounts are only used by InventoryOS Cloud.");
            }
            if (AccessPolicy.requiresSuperAdmin(method, path) && !caller.isSuperAdmin()) {
                return reject(exchange, HttpStatus.FORBIDDEN, "forbidden", "Only platform administrators can do this.");
            }
            if (AccessPolicy.requiresOrgAdmin(method, path) && !caller.isOrgAdmin() && !caller.isSuperAdmin()) {
                return reject(exchange, HttpStatus.FORBIDDEN, "forbidden", "Only organization admins can do this.");
            }
            String orgInPath = AccessPolicy.orgInPath(path);
            if (orgInPath != null && !caller.isSuperAdmin() && !orgInPath.equals(caller.orgId())) {
                log.warn("Blocked {} ({}) from organization {}", caller.email(), caller.orgId(), orgInPath);
                return reject(exchange, HttpStatus.FORBIDDEN, "forbidden", "You do not have access to this organization.");
            }

            String headerTenant = firstNonBlank(request.getHeaders().getFirst("X-Tenant-Id"),
                    request.getHeaders().getFirst("X-Tenant-Code"));
            Set<String> named = new LinkedHashSet<>();
            addIfPresent(named, request.getHeaders().getFirst("X-Tenant-Id"));
            addIfPresent(named, request.getHeaders().getFirst("X-Tenant-Code"));
            named.addAll(AccessPolicy.tenantsInPath(path));

            return allReachable(caller, named).flatMap(ok -> {
                if (!ok) {
                    log.warn("Blocked {} ({} / {}) from tenant(s) {} on {}", caller.email(), caller.orgId(), caller.tenantId(), named, path);
                    return reject(exchange, HttpStatus.FORBIDDEN, "forbidden", "You do not have access to this tenant.");
                }
                String tenantId = headerTenant;
                if (tenantId == null && !caller.isSuperAdmin() && !isBlank(caller.tenantId())) {
                    tenantId = caller.tenantId();
                    forwarded.header("X-Tenant-Id", tenantId);
                }
                if (tenantId != null) {
                    exchange.getAttributes().put(ATTR_TENANT_ID, tenantId);
                }
                exchange.getAttributes().put(ATTR_ROLES, caller.roles());

                forwarded.header("X-User-Id", nullToEmpty(caller.userId()))
                        .header("X-User-Email", nullToEmpty(caller.email()))
                        .header("X-User-Roles", String.join(",", caller.roles()))
                        .header("X-Org-Id", nullToEmpty(caller.orgId()));
                return chain.filter(exchange.mutate().request(forwarded.build()).build());
            });
        });
    }

    /**
     * Signed out: this token was logged out (kept in Redis until it expires), or all of the user's
     * sessions were ended after it was issued (password reset, account disabled or deleted).
     */
    private Mono<Boolean> isSignedOut(String token, Caller caller) {
        Mono<Boolean> loggedOut = redis.hasKey(BLACKLIST_PREFIX + token).defaultIfEmpty(false);
        Mono<Boolean> revoked = caller.userId() == null ? Mono.just(false)
                : redis.opsForValue().get(REVOKED_PREFIX + caller.userId())
                        .map(before -> caller.issuedAt() <= Long.parseLong(before)) // same second counts as revoked
                        .defaultIfEmpty(false);
        return loggedOut.flatMap(out -> out ? Mono.just(true) : revoked)
                .onErrorResume(e -> {
                    // Sign-in itself needs Redis, so an outage is visible elsewhere; don't lock everyone out.
                    log.warn("Could not check signed-out tokens: {}", e.getMessage());
                    return Mono.just(false);
                });
    }

    private Mono<Boolean> allReachable(Caller caller, Set<String> tenantCodes) {
        if (tenantCodes.isEmpty() || caller.isSuperAdmin()) {
            return Mono.just(true);
        }
        List<Mono<Boolean>> checks = new ArrayList<>();
        for (String code : tenantCodes) {
            checks.add(reachable(caller, code));
        }
        return Flux.concat(checks).all(Boolean::booleanValue);
    }

    /** A user's own tenant, or (for an org admin) any tenant that really belongs to their organisation. */
    private Mono<Boolean> reachable(Caller caller, String tenantCode) {
        if (tenantCode.equals(caller.tenantId())) {
            return Mono.just(true);
        }
        if (!caller.isOrgAdmin() || !caller.hasOrg()) {
            return Mono.just(false);
        }
        return tenants.lookup(tenantCode)
                .map(info -> info.exists() && caller.orgId().equals(info.orgCode()))
                .onErrorResume(e -> Mono.just(false)); // fail closed: can't confirm ownership
    }

    private static Mono<Void> reject(ServerWebExchange exchange, HttpStatus status, String error, String message) {
        var response = exchange.getResponse();
        response.setStatusCode(status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = String.format("{\"status\":%d,\"error\":\"%s\",\"message\":\"%s\"}",
                status.value(), error, message.replace("\"", "'"));
        return response.writeWith(Mono.just(response.bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8))));
    }

    private static void addIfPresent(Set<String> set, String value) {
        if (!isBlank(value)) set.add(value.trim());
    }

    private static String firstNonBlank(String a, String b) {
        if (!isBlank(a)) return a.trim();
        if (!isBlank(b)) return b.trim();
        return null;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static String nullToEmpty(String s) {
        return s == null ? "" : s;
    }
}
