package org.example.auth.Util;

import org.example.auth.Entity.Role;
import org.example.auth.Entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class JwtUtilTest {

    @Test
    void twoSignInsInTheSameSecondGetDifferentTokens() {
        byte[] key = new byte[64];
        new SecureRandom().nextBytes(key);
        JwtUtil jwt = new JwtUtil();
        ReflectionTestUtils.setField(jwt, "secretKey", Base64.getEncoder().encodeToString(key));
        ReflectionTestUtils.setField(jwt, "accessTokenExpiration", 60_000L);
        ReflectionTestUtils.setField(jwt, "refreshTokenExpiration", 60_000L);
        jwt.init();
        User u = User.builder().id("u1").email("a@x.test").tenantId("t").roles(Set.of(Role.STAFF)).build();

        String a = jwt.generateAccessToken(u);
        String b = jwt.generateAccessToken(u);
        assertThat(a).isNotEqualTo(b);
        assertThat(jwt.isTokenValid(a, "a@x.test")).isTrue();
        assertThat(jwt.isTokenValid(jwt.generateRefreshToken(u), "a@x.test")).isFalse(); // refresh tokens can't call the API
    }
}
