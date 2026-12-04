package com.app.apigateways.security;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Set;

/**
 * Refuses to start with a missing, weak or publicly known token-signing key.
 * Anyone who knows the key can mint a login token for any user, so the keys that were ever
 * committed to this repository (and the old example key) are rejected outright.
 */
public final class JwtSecretValidator {

    /** Keys that have appeared in this repository's history. They must never sign tokens. */
    static final Set<String> KNOWN_PUBLIC_KEYS = Set.of(
            "bXktc3VwZXItc2VjcmV0LWtleS1teS1zdXBlci1zZWNyZXQta2V5LTEyMzQ1Njc4OQ==",
            "bXktc3VwZXItc2VjcmV0LWtleS1teS1zdXBlci1zZWNyZXQta2V5LTEyMzQ1",
            "SU5TRUNVUkUtREVNTy1LRVktY2hhbmdlLW1lLWJlZm9yZS1kZXBsb3lpbmctYW55d2hlcmUtcHVibGljISEhIQ==");

    static final int MIN_BYTES = 32; // HMAC-SHA256 needs a 256-bit key

    private JwtSecretValidator() {}

    /** Returns the decoded key bytes, or throws with a message that says how to fix it. */
    public static byte[] validate(String secret) {
        String hint = " Generate one with ./scripts/init-env.sh or: openssl rand -base64 64 | tr -d '\\n'";
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET is not set." + hint);
        }
        String trimmed = secret.trim();
        if (KNOWN_PUBLIC_KEYS.contains(trimmed)) {
            throw new IllegalStateException("JWT_SECRET is a publicly known example key; anyone could forge logins with it." + hint);
        }
        byte[] key;
        try {
            key = Base64.getDecoder().decode(trimmed);
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("JWT_SECRET must be base64." + hint);
        }
        if (key.length < MIN_BYTES) {
            throw new IllegalStateException("JWT_SECRET must decode to at least " + MIN_BYTES + " bytes (got " + key.length + ")." + hint);
        }
        if (new String(key, StandardCharsets.UTF_8).toUpperCase().contains("CHANGE-ME")) {
            throw new IllegalStateException("JWT_SECRET is still a placeholder." + hint);
        }
        return key;
    }
}
