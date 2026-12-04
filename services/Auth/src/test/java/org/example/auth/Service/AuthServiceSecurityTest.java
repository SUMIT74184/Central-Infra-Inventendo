package org.example.auth.Service;

import org.example.auth.Dto.AuthDto;
import org.example.auth.Entity.Role;
import org.example.auth.Entity.User;
import org.example.auth.Repository.UserRepository;
import org.example.auth.Util.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AuthServiceSecurityTest {

    @Mock UserRepository userRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock JwtUtil jwtUtil;
    @Mock AuthenticationManager authenticationManager;
    @Mock RedisTemplate<String, String> redisTemplate;
    @Mock ValueOperations<String, String> valueOps;
    @Mock KafkaTemplate<String, String> kafkaTemplate;
    @Mock UserDetailsServiceImpl userDetailsService;
    @Mock TenantPlanClient tenantPlanClient;
    @Mock AccountEmails accountEmails;
    @Mock org.example.auth.Util.SessionRevocation sessionRevocation;
    @InjectMocks AuthService authService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(authService, "edition", "self-hosted");
        when(tenantPlanClient.passwordPolicy()).thenReturn(new TenantPlanClient.PasswordPolicy(8, false));
        when(tenantPlanClient.limitFor(anyString(), anyString())).thenReturn(TenantPlanClient.UNLIMITED);
        when(passwordEncoder.encode(anyString())).thenReturn("hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId("u-1");
            return u;
        });
        when(redisTemplate.opsForValue()).thenReturn(valueOps);
    }

    @Test
    void signUpCreatesANewOrganisationAndIgnoresRequestedRolesAndTenant() {
        when(tenantPlanClient.registerOrganization("Acme Ltd", "a@example.com"))
                .thenReturn(new TenantPlanClient.Organization("acme-ltd", "acme-ltd-default"));
        AuthDto.Register req = register("a@example.com");
        req.setOrganizationName("Acme Ltd");
        req.setRoles(Set.of(Role.SUPER_ADMIN));
        req.setTenantId("victim-default");
        req.setOrgId("victim");

        authService.register(req);

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertThat(saved.getValue().getRoles()).containsExactly(Role.TENANT_ADMIN);
        assertThat(saved.getValue().getTenantId()).isEqualTo("acme-ltd-default");
        assertThat(saved.getValue().getOrgId()).isEqualTo("acme-ltd");
    }

    @Test
    void signUpFailsWhenSignUpsAreClosed() {
        when(tenantPlanClient.registerOrganization(anyString(), anyString()))
                .thenThrow(new SecurityException("Sign-ups are closed"));
        AuthDto.Register req = register("b@example.com");
        req.setOrganizationName("Beta");
        assertThatThrownBy(() -> authService.register(req)).isInstanceOf(SecurityException.class);
        verify(userRepository, never()).save(any());
    }

    @Test
    void orgAdminCannotCreateASuperAdmin() {
        AuthDto.Register req = register("c@example.com");
        req.setRoles(Set.of(Role.SUPER_ADMIN));
        assertThatThrownBy(() -> authService.registerUserFromAdmin(req, "acme-default", "acme", false))
                .isInstanceOf(SecurityException.class);
        verify(userRepository, never()).save(any());
    }

    @Test
    void orgAdminCannotAddUsersToAnotherOrganisationsTenantWithASimilarName() {
        when(tenantPlanClient.orgOf("acme-101-default")).thenReturn("acme-101");
        AuthDto.Register req = register("d@example.com");
        req.setTenantId("acme-101-default");
        assertThatThrownBy(() -> authService.registerUserFromAdmin(req, "acme-default", "acme", false))
                .isInstanceOf(SecurityException.class);
    }

    @Test
    void orgAdminCanAddUsersToTheirOwnOrganisationsTenants() {
        when(tenantPlanClient.orgOf("acme-north")).thenReturn("acme");
        AuthDto.Register req = register("e@example.com");
        req.setTenantId("acme-north");
        req.setRoles(Set.of(Role.MANAGER));
        User created = authService.registerUserFromAdmin(req, "acme-default", "acme", false);
        assertThat(created.getTenantId()).isEqualTo("acme-north");
        assertThat(created.getRoles()).containsExactly(Role.MANAGER);
    }

    @Test
    void userCannotPromoteThemselvesToSuperAdmin() {
        User admin = User.builder().id("u-1").email("admin@example.com").tenantId("acme-default")
                .roles(Set.of(Role.TENANT_ADMIN)).build();
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));
        when(userRepository.findById("u-1")).thenReturn(Optional.of(admin));
        AuthDto.UpdateUserRequest req = new AuthDto.UpdateUserRequest();
        req.setRoles(Set.of(Role.SUPER_ADMIN));
        assertThatThrownBy(() -> authService.updateUser("u-1", req, "admin@example.com"))
                .isInstanceOf(SecurityException.class);
    }

    @Test
    void superAdminCannotSignInOnSelfHosted() {
        User sa = User.builder().id("sa").email("sa@example.com").roles(Set.of(Role.SUPER_ADMIN)).build();
        when(userRepository.findByEmail("sa@example.com")).thenReturn(Optional.of(sa));
        assertThatThrownBy(() -> authService.login(new AuthDto.LoginRequest("sa@example.com", "pw")))
                .isInstanceOf(SecurityException.class);
        ReflectionTestUtils.setField(authService, "edition", "cloud");
        authService.login(new AuthDto.LoginRequest("sa@example.com", "pw"));
    }

    private static AuthDto.Register register(String email) {
        AuthDto.Register r = new AuthDto.Register();
        r.setEmail(email);
        r.setPassword("Password123!");
        r.setFirstName("Test");
        r.setLastName("User");
        return r;
    }
}
