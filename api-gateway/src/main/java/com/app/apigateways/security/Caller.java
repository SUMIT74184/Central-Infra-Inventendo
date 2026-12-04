package com.app.apigateways.security;

import java.util.List;

/** The signed-in user, as read from a verified access token. */
/** issuedAt: when the token was issued, in epoch seconds (0 if unknown). */
public record Caller(String userId, String email, String tenantId, String orgId, List<String> roles, long issuedAt) {

    public static final String SUPER_ADMIN = "SUPER_ADMIN";
    public static final String TENANT_ADMIN = "TENANT_ADMIN";

    public boolean isSuperAdmin() {
        return roles.contains(SUPER_ADMIN);
    }

    public boolean isOrgAdmin() {
        return roles.contains(TENANT_ADMIN);
    }

    public boolean hasOrg() {
        return orgId != null && !orgId.isBlank();
    }
}
