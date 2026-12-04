package org.example.auth.Dto;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RegisterValidationTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void lastNameIsOptionalButFirstNameEmailAndPasswordAreNot() {
        AuthDto.Register ok = new AuthDto.Register();
        ok.setFirstName("Priya");
        ok.setEmail("priya@example.com");
        ok.setPassword("Password1!");
        ok.setOrganizationName("Priya Traders");
        assertThat(validator.validate(ok)).isEmpty();

        AuthDto.Register missing = new AuthDto.Register();
        assertThat(validator.validate(missing)).extracting(v -> v.getPropertyPath().toString())
                .contains("firstName", "email", "password")
                .doesNotContain("lastName");
    }
}
