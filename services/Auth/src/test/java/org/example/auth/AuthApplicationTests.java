package org.example.auth;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Boots the service against an empty PostgreSQL: Flyway must create the schema and Hibernate
 * (ddl-auto=validate) must accept it. Fails if an entity changes without a migration.
 */
@Testcontainers
@SpringBootTest(properties = {
        "spring.kafka.bootstrap-servers=localhost:1",
        "spring.kafka.admin.auto-create=false",
        "spring.data.redis.port=1",
        "eureka.client.enabled=false",
        "JWT_SECRET=tnCfTWhiocl+4Y2wiLeFiYJUrJYusSIW/C/O3kNAijFQBzLSmxLZxWZBqdmrvSA4c6nDjEigTc5E5rM/B0/Wfg==" // random, test only
})
class AuthApplicationTests {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    Flyway flyway;

    @Autowired
    org.example.auth.Controller.AccountController accountController;

    @Autowired
    org.example.auth.Controller.AuthController authController;

    @Test
    void migrationsCreateASchemaThatMatchesTheEntities() {
        assertThat(flyway.info().current()).isNotNull();
        assertThat(flyway.info().pending()).isEmpty();
    }

    /** @PreAuthorize only works with @EnableMethodSecurity; without it staff could create admins. */
    @Test
    void adminEndpointsRefuseStaff() {
        var staff = new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                "staff@example.com", null,
                java.util.List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_STAFF")));
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(staff);
        try {
            org.assertj.core.api.Assertions.assertThatThrownBy(() -> accountController.invitations("Bearer x"))
                    .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
            org.assertj.core.api.Assertions.assertThatThrownBy(() -> authController.createUser("Bearer x", new org.example.auth.Dto.AuthDto.Register()))
                    .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        } finally {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
        }
    }
}
