package com.app.apigateways.filter;

import com.app.apigateways.security.TenantDirectory;
import com.app.apigateways.security.TokenVerifier;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class JwtFilterTest {

    private final byte[] keyBytes = randomKey();
    private final String secret = Base64.getEncoder().encodeToString(keyBytes);
    private final TenantDirectory tenants = mock(TenantDirectory.class);
    private final ReactiveStringRedisTemplate redis = mock(ReactiveStringRedisTemplate.class);
    @SuppressWarnings("unchecked")
    private final org.springframework.data.redis.core.ReactiveValueOperations<String, String> values =
            mock(org.springframework.data.redis.core.ReactiveValueOperations.class);
    private final AtomicReference<ServerHttpRequest> forwarded = new AtomicReference<>();
    private final GatewayFilterChain chain = exchange -> {
        forwarded.set(exchange.getRequest());
        return Mono.empty();
    };

    private JwtFilter selfHosted;
    private JwtFilter cloud;

    @BeforeEach
    void setUp() {
        when(redis.hasKey(anyString())).thenReturn(Mono.just(false));
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenReturn(Mono.empty());
        when(tenants.lookup("acme-default")).thenReturn(Mono.just(new TenantDirectory.TenantInfo(true, "acme", -1)));
        when(tenants.lookup("acme-north")).thenReturn(Mono.just(new TenantDirectory.TenantInfo(true, "acme", -1)));
        when(tenants.lookup("acme-101-default")).thenReturn(Mono.just(new TenantDirectory.TenantInfo(true, "acme-101", -1)));
        when(tenants.lookup("ghost")).thenReturn(Mono.just(new TenantDirectory.TenantInfo(false, null, -1)));
        TokenVerifier verifier = new TokenVerifier(secret);
        selfHosted = new JwtFilter(verifier, tenants, redis, "self-hosted");
        cloud = new JwtFilter(verifier, tenants, redis, "cloud");
    }

    // ------------------------------------------------------------------ tokens

    @Test
    void rejectsRequestsWithoutAToken() {
        assertThat(run(selfHosted, get("/api/v1/inventory"))).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void rejectsATokenSignedWithAnotherKey() {
        String forged = Jwts.builder().subject("evil@example.com")
                .claims(Map.of("tokenType", "ACCESS", "roles", List.of("SUPER_ADMIN"), "tenantId", "acme-default"))
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(randomKey())).compact();
        assertThat(run(cloud, get("/api/v1/inventory").header("Authorization", "Bearer " + forged)))
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void rejectsAnUnsignedToken() {
        String header = Base64.getUrlEncoder().withoutPadding().encodeToString("{\"alg\":\"none\"}".getBytes());
        String body = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "{\"sub\":\"x\",\"tokenType\":\"ACCESS\",\"roles\":[\"SUPER_ADMIN\"]}".getBytes());
        assertThat(run(cloud, get("/api/v1/inventory").header("Authorization", "Bearer " + header + "." + body + ".")))
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void rejectsExpiredAndRefreshTokens() {
        String expired = token("STAFF", "acme-default", "acme", "ACCESS", -120_000);
        String refresh = token("STAFF", "acme-default", "acme", "REFRESH", 60_000);
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), expired))).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), refresh))).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void rejectsSignedOutTokens() {
        String t = staff();
        when(redis.hasKey(JwtFilter.BLACKLIST_PREFIX + t)).thenReturn(Mono.just(true));
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), t))).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void rejectsTokensIssuedBeforeTheUsersSessionsWereEnded() {
        String t = staff(); // issued now
        long sameSecond = System.currentTimeMillis() / 1000;
        when(values.get(JwtFilter.REVOKED_PREFIX + "u1")).thenReturn(Mono.just(String.valueOf(sameSecond)));
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), t))).isEqualTo(HttpStatus.UNAUTHORIZED);
        long later = sameSecond + 5;
        when(values.get(JwtFilter.REVOKED_PREFIX + "u1")).thenReturn(Mono.just(String.valueOf(later)));
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), t))).isEqualTo(HttpStatus.UNAUTHORIZED);
        when(values.get(JwtFilter.REVOKED_PREFIX + "u1")).thenReturn(Mono.just(String.valueOf(later - 3600)));
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), t))).isNull();
    }

    // ------------------------------------------------------------------ identity headers

    @Test
    void replacesSpoofedIdentityHeadersAndFillsInTheTenant() {
        var req = authed(get("/api/v1/inventory"), staff())
                .header("X-User-Roles", "SUPER_ADMIN")
                .header("X-Org-Id", "other-org")
                .header("X-User-Email", "boss@example.com");
        assertThat(run(selfHosted, req)).isNull();
        var h = forwarded.get().getHeaders();
        assertThat(h.get("X-User-Roles")).containsExactly("STAFF");
        assertThat(h.get("X-Org-Id")).containsExactly("acme");
        assertThat(h.get("X-User-Email")).containsExactly("user@example.com");
        assertThat(h.getFirst("X-Tenant-Id")).isEqualTo("acme-default");
    }

    @Test
    void stripsIdentityHeadersOnPublicRoutesToo() {
        assertThat(run(selfHosted, post("/api/auth/login").header("X-User-Roles", "SUPER_ADMIN"))).isNull();
        assertThat(forwarded.get().getHeaders().containsKey("X-User-Roles")).isFalse();
    }

    // ------------------------------------------------------------------ tenant boundaries

    @Test
    void staffCanOnlyUseTheirOwnTenant() {
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), staff()).header("X-Tenant-Id", "acme-default"))).isNull();
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), staff()).header("X-Tenant-Id", "acme-north")))
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void bothTenantHeadersAreChecked() {
        var req = authed(get("/api/v1/tenants/plans"), staff())
                .header("X-Tenant-Id", "acme-default").header("X-Tenant-Code", "acme-north");
        assertThat(run(selfHosted, req)).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void orgAdminCanUseTenantsOfTheirOwnOrganisationOnly() {
        String admin = token("TENANT_ADMIN", "acme-default", "acme", "ACCESS", 60_000);
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), admin).header("X-Tenant-Id", "acme-north"))).isNull();
        // Same name prefix, different organisation: the old prefix check let this through.
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), admin).header("X-Tenant-Id", "acme-101-default")))
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), admin).header("X-Tenant-Id", "ghost")))
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void tenantsNamedInThePathAreChecked() {
        String admin = token("TENANT_ADMIN", "acme-default", "acme", "ACCESS", 60_000);
        assertThat(run(selfHosted, authed(get("/api/v1/tenants/acme-101-default"), admin))).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(run(selfHosted, authed(get("/api/v1/alerts/tenant/acme-101-default"), admin))).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(run(selfHosted, authed(get("/api/v1/tenants/org/acme-101"), admin))).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(run(selfHosted, authed(get("/api/v1/tenants/org/acme"), admin))).isNull();
        assertThat(run(selfHosted, authed(get("/api/v1/tenants/acme-north"), admin))).isNull();
    }

    @Test
    void tenantServiceOutageFailsClosedForCrossTenantAccess() {
        when(tenants.lookup("acme-south")).thenReturn(Mono.error(new RuntimeException("down")));
        String admin = token("TENANT_ADMIN", "acme-default", "acme", "ACCESS", 60_000);
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), admin).header("X-Tenant-Id", "acme-south")))
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    // ------------------------------------------------------------------ roles and editions

    @Test
    void staffCannotChangeTenantsOrReachPlatformEndpoints() {
        assertThat(run(cloud, authed(post("/api/v1/tenants"), staff()))).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(run(cloud, authed(get("/api/v1/tenants/platform/audit"), staff()))).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(run(cloud, authed(get("/api/orders/admin/stats"), staff()))).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void superAdminWorksInCloudButNotSelfHosted() {
        String sa = token("SUPER_ADMIN", "system", null, "ACCESS", 60_000);
        assertThat(run(cloud, authed(get("/api/v1/tenants/platform/audit"), sa))).isNull();
        assertThat(run(cloud, authed(get("/api/v1/inventory"), sa).header("X-Tenant-Id", "acme-101-default"))).isNull();
        assertThat(run(selfHosted, authed(get("/api/v1/inventory"), sa))).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void billingDoesNotExistOnSelfHosted() {
        String admin = token("TENANT_ADMIN", "acme-default", "acme", "ACCESS", 60_000);
        assertThat(run(selfHosted, authed(get("/api/billing/invoices"), admin))).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(run(selfHosted, authed(patch("/api/v1/tenants/acme-default/subscription"), admin))).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(run(cloud, authed(get("/api/billing/invoices"), admin))).isNull();
    }

    @Test
    void organisationRegistrationIsNeverRoutedFromOutside() {
        assertThat(run(cloud, post("/api/v1/tenants/organization/register"))).isEqualTo(HttpStatus.NOT_FOUND);
    }

    // ------------------------------------------------------------------ helpers

    private HttpStatus run(JwtFilter filter, MockServerHttpRequest.BaseBuilder<?> request) {
        forwarded.set(null);
        MockServerWebExchange exchange = MockServerWebExchange.from(request.build());
        filter.filter(exchange, chain).block();
        if (forwarded.get() != null) return null; // passed through
        return HttpStatus.valueOf(exchange.getResponse().getStatusCode().value());
    }

    private static MockServerHttpRequest.BaseBuilder<?> get(String path) { return MockServerHttpRequest.get(path); }
    private static MockServerHttpRequest.BaseBuilder<?> post(String path) { return MockServerHttpRequest.post(path); }
    private static MockServerHttpRequest.BaseBuilder<?> patch(String path) { return MockServerHttpRequest.patch(path); }

    private static MockServerHttpRequest.BaseBuilder<?> authed(MockServerHttpRequest.BaseBuilder<?> b, String token) {
        return b.header("Authorization", "Bearer " + token);
    }

    private String staff() {
        return token("STAFF", "acme-default", "acme", "ACCESS", 60_000);
    }

    private String token(String role, String tenantId, String orgId, String type, long ttlMillis) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("userId", "u1");
        claims.put("tenantId", tenantId);
        claims.put("orgId", orgId);
        claims.put("roles", List.of(role));
        claims.put("tokenType", type);
        return Jwts.builder().claims(claims).subject("user@example.com")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + ttlMillis))
                .signWith(Keys.hmacShaKeyFor(keyBytes)).compact();
    }

    private static byte[] randomKey() {
        byte[] k = new byte[64];
        new SecureRandom().nextBytes(k);
        return k;
    }
}
