package com.app.apigateways.security;

import org.junit.jupiter.api.Test;

import java.security.SecureRandom;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtSecretValidatorTest {

    @Test
    void acceptsARandom64ByteKey() {
        byte[] key = new byte[64];
        new SecureRandom().nextBytes(key);
        assertThat(JwtSecretValidator.validate(Base64.getEncoder().encodeToString(key))).hasSize(64);
    }

    @Test
    void rejectsMissingShortOrKnownKeys() {
        assertThatThrownBy(() -> JwtSecretValidator.validate(null)).hasMessageContaining("not set");
        assertThatThrownBy(() -> JwtSecretValidator.validate("  ")).hasMessageContaining("not set");
        assertThatThrownBy(() -> JwtSecretValidator.validate("not base64 !!")).hasMessageContaining("base64");
        assertThatThrownBy(() -> JwtSecretValidator.validate(Base64.getEncoder().encodeToString(new byte[16])))
                .hasMessageContaining("at least 32 bytes");
        for (String known : JwtSecretValidator.KNOWN_PUBLIC_KEYS) {
            assertThatThrownBy(() -> JwtSecretValidator.validate(known)).hasMessageContaining("publicly known");
        }
        String placeholder = Base64.getEncoder().encodeToString("change-me-change-me-change-me-change-me".getBytes());
        assertThatThrownBy(() -> JwtSecretValidator.validate(placeholder)).hasMessageContaining("placeholder");
    }
}
