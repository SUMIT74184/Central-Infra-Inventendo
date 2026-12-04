package com.app.apigateways.security;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Route-level access rules enforced by the gateway, kept free of Spring so they can be unit tested.
 * Services behind the gateway trust the X-User-* / X-Org-Id / X-Tenant-Id headers it sets, so every
 * rule about who may reach what lives here or in the service itself, never in the browser.
 */
public final class AccessPolicy {

    public static final String PUBLIC_SETTINGS = "/api/v1/tenants/platform/public-settings";

    /** First path segment after /api/v1/tenants/ that is a fixed endpoint, not a tenant code. */
    private static final Set<String> TENANT_ROUTE_WORDS = Set.of(
            "platform", "plans", "dashboard", "analytics", "org", "id", "status", "organization");

    private static final Pattern TENANT_PATH = Pattern.compile("^/api/v1/tenants/([^/]+)(/.*)?$");
    private static final Pattern ORG_PATH = Pattern.compile("^/api/v1/tenants/org/([^/]+)/?$");
    private static final Pattern ALERT_TENANT_PATH = Pattern.compile("^/api/v1/alerts/tenant/([^/]+)(/.*)?$");
    private static final Pattern SUBSCRIPTION_PATH = Pattern.compile("^/api/v1/tenants/[^/]+/subscription/?$");
    private static final Pattern TENANT_STATUS_PATH = Pattern.compile("^/api/v1/tenants/[^/]+/status/?$");
    private static final Pattern SERVICE_ADMIN_PATH = Pattern.compile("^/api/(v1/inventory|v1/warehouses|orders|billing)/admin(/.*)?$");

    /** Header names that only the gateway may set; anything a client sends under these is dropped. */
    public static final List<String> IDENTITY_HEADERS = List.of("X-Org-Id", "X-User-Roles", "X-User-Email", "X-User-Id");

    private AccessPolicy() {}

    /** Reachable without signing in. */
    public static boolean isPublic(String path, Edition edition) {
        if (path.startsWith("/api/auth/") || path.startsWith("/oauth2/") || path.startsWith("/login/oauth2/")
                || path.startsWith("/actuator/") || path.equals(PUBLIC_SETTINGS)) {
            return true;
        }
        // Stripe calls this itself; the service checks the Stripe-Signature header.
        return edition == Edition.CLOUD && path.equals("/api/billing/webhooks/stripe");
    }

    /** Not part of the self-hosted edition: subscription billing and the platform console. */
    public static boolean isCloudOnly(String path) {
        return path.startsWith("/api/billing/")
                || (path.startsWith("/api/v1/tenants/platform/") && !path.equals(PUBLIC_SETTINGS))
                || path.equals("/api/v1/tenants/analytics")
                || SUBSCRIPTION_PATH.matcher(path).matches();
    }

    /** Never routed from outside: organisations are created through POST /api/auth/register. */
    public static boolean isInternalOnly(String path) {
        return path.startsWith("/api/v1/tenants/organization/") || path.startsWith("/internal/");
    }

    /** Platform-operator endpoints. */
    public static boolean requiresSuperAdmin(String method, String path) {
        return (path.startsWith("/api/v1/tenants/platform/") && !path.equals(PUBLIC_SETTINGS))
                || path.equals("/api/v1/tenants/analytics")
                || path.startsWith("/api/v1/tenants/status/")
                || path.startsWith("/api/v1/tenants/id/")
                || ("PATCH".equals(method) && TENANT_STATUS_PATH.matcher(path).matches())
                || SERVICE_ADMIN_PATH.matcher(path).matches();
    }

    /** Creating, changing or removing tenants is for organisation admins. */
    public static boolean requiresOrgAdmin(String method, String path) {
        return path.startsWith("/api/v1/tenants") && !"GET".equals(method) && !"HEAD".equals(method)
                && !"OPTIONS".equals(method);
    }

    /** Tenant codes named in the URL; each must be within the caller's reach. */
    public static List<String> tenantsInPath(String path) {
        List<String> tenants = new ArrayList<>(1);
        Matcher m = TENANT_PATH.matcher(path);
        if (m.matches() && !TENANT_ROUTE_WORDS.contains(m.group(1))) {
            tenants.add(m.group(1));
        }
        m = ALERT_TENANT_PATH.matcher(path);
        if (m.matches()) {
            tenants.add(m.group(1));
        }
        return tenants;
    }

    /** Organisation code named in the URL (/api/v1/tenants/org/{orgCode}), or null. */
    public static String orgInPath(String path) {
        Matcher m = ORG_PATH.matcher(path);
        return m.matches() ? m.group(1) : null;
    }
}
