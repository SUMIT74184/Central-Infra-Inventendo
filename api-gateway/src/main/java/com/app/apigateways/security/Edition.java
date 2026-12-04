package com.app.apigateways.security;

/**
 * Which flavour of InventoryOS this installation runs (INVENTORYOS_EDITION).
 * <ul>
 *   <li>SELF_HOSTED (default): no subscription billing and no platform super-admin;
 *       organisations get the plan set by SELF_HOSTED_PLAN.</li>
 *   <li>CLOUD: the hosted service, with billing, plans and the super-admin console.</li>
 * </ul>
 */
public enum Edition {
    SELF_HOSTED, CLOUD;

    public static Edition parse(String value) {
        if (value == null || value.isBlank()) return SELF_HOSTED;
        return switch (value.trim().toLowerCase().replace('_', '-')) {
            case "cloud" -> CLOUD;
            case "self-hosted", "selfhosted", "community" -> SELF_HOSTED;
            default -> throw new IllegalStateException(
                    "INVENTORYOS_EDITION must be 'self-hosted' or 'cloud', got '" + value + "'");
        };
    }
}
