package com.app.apigateways.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Checks a login token's signature and expiry with the key the auth service signs with,
 * and accepts only access tokens (a refresh token cannot be used to call the API).
 */
@Component
public class TokenVerifier {

    private final SecretKey key;

    public TokenVerifier(@Value("${JWT_SECRET:}") String secret) {
        this.key = Keys.hmacShaKeyFor(JwtSecretValidator.validate(secret));
    }

    /** The caller, or empty if the token is forged, expired, malformed or not an access token. */
    public Optional<Caller> verify(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .clockSkewSeconds(30)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            if (!"ACCESS".equals(claims.get("tokenType", String.class))) {
                return Optional.empty();
            }
            if (claims.getExpiration() == null || claims.getSubject() == null) {
                return Optional.empty();
            }
            return Optional.of(new Caller(
                    text(claims.get("userId")),
                    claims.getSubject(),
                    text(claims.get("tenantId")),
                    text(claims.get("orgId")),
                    roles(claims.get("roles")),
                    claims.getIssuedAt() != null ? claims.getIssuedAt().toInstant().getEpochSecond() : 0));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static String text(Object value) {
        return value == null ? null : value.toString();
    }

    private static List<String> roles(Object value) {
        List<String> roles = new ArrayList<>();
        if (value instanceof Collection<?> c) {
            c.forEach(r -> roles.add(String.valueOf(r)));
        }
        return List.copyOf(roles);
    }
}
