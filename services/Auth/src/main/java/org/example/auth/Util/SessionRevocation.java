package org.example.auth.Util;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;

/**
 * Signs a user out everywhere: access tokens issued before the stored moment are refused
 * (by the API gateway and this service), and the refresh token is deleted.
 * Used after a password reset and when an admin disables or deletes an account.
 */
@Component
@RequiredArgsConstructor
public class SessionRevocation {

    /** Read by the API gateway too; keep the key format in sync with JwtFilter.REVOKED_PREFIX. */
    public static final String PREFIX = "user_revoked_before:";
    /** Longer than any access token lives. */
    private static final Duration TTL = Duration.ofDays(2);

    private final RedisTemplate<String, String> redisTemplate;

    public void revokeAll(String userId) {
        redisTemplate.opsForValue().set(PREFIX + userId, String.valueOf(Instant.now().getEpochSecond()), TTL);
        redisTemplate.delete("refresh_token:" + userId);
    }

    /**
     * True if the token was issued no later than the revocation. Token times have one-second precision,
     * so a token from the same second as the revocation counts as revoked.
     */
    public boolean isRevoked(String userId, java.util.Date issuedAt) {
        if (userId == null || issuedAt == null) return false;
        String before = redisTemplate.opsForValue().get(PREFIX + userId);
        return before != null && issuedAt.toInstant().getEpochSecond() <= Long.parseLong(before);
    }
}
