package org.example.auth.Service;

import org.example.auth.Dto.AuthDto;
import org.example.auth.Entity.Invitation;
import org.example.auth.Entity.Role;
import org.example.auth.Entity.User;
import org.example.auth.Repository.InvitationRepository;
import org.example.auth.Repository.UserRepository;
import org.example.auth.Util.OneTimeTokens;
import org.example.auth.Util.SessionRevocation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AccountFlowsTest {

    @Mock UserRepository users;
    @Mock InvitationRepository invitations;
    @Mock PasswordEncoder passwordEncoder;
    @Mock AuthService authService;
    @Mock TenantPlanClient tenantPlanClient;
    @Mock SessionRevocation sessionRevocation;
    @Mock MailService mail;
    @Mock RedisTemplate<String, String> redis;
    @Mock ValueOperations<String, String> values;

    AccountEmails emails;
    AccountService accounts;
    InvitationService invites;

    final InvitationService.Admin orgAdmin = new InvitationService.Admin("boss@acme.test", "Asha Boss", "acme-default", "acme", false);

    @BeforeEach
    void setUp() {
        when(redis.opsForValue()).thenReturn(values);
        when(mail.isConfigured()).thenReturn(true);
        when(passwordEncoder.encode(anyString())).thenReturn("hash");
        when(users.save(any(User.class))).thenAnswer(i -> i.getArgument(0));
        when(invitations.save(any(Invitation.class))).thenAnswer(i -> i.getArgument(0));
        when(tenantPlanClient.tenantName(anyString())).thenReturn("Acme Main");
        when(authService.resolveTargetTenant(any(), eq("acme-default"), eq("acme"), eq(false))).thenReturn("acme-default");
        emails = new AccountEmails(mail, redis, "https://inv.example.com/", "optional");
        accounts = new AccountService(users, passwordEncoder, emails, sessionRevocation, authService, tenantPlanClient);
        invites = new InvitationService(invitations, users, passwordEncoder, authService, emails, tenantPlanClient);
    }

    // ------------------------------------------------------------------ password reset

    @Test
    void forgotPasswordForAnUnknownAddressSendsNothing() {
        when(users.findByEmail("nobody@x.test")).thenReturn(Optional.empty());
        accounts.forgotPassword("nobody@x.test");
        verify(mail, never()).send(any(), any(), any());
    }

    @Test
    void forgotPasswordStoresOnlyTheHashAndEmailsTheLink() {
        User u = User.builder().id("u1").email("a@x.test").firstName("A").enabled(true).build();
        when(users.findByEmail("a@x.test")).thenReturn(Optional.of(u));
        accounts.forgotPassword("a@x.test");

        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(mail).send(eq("a@x.test"), anyString(), body.capture());
        String token = body.getValue().split("reset-password#token=")[1].split("\\s")[0];
        verify(values).set(eq(AccountEmails.RESET_PREFIX + OneTimeTokens.hash(token)), eq("u1"), eq(Duration.ofHours(1)));
        assertThat(body.getValue()).startsWith("Hi A").contains("https://inv.example.com/reset-password#token=");
    }

    @Test
    void resetWithAnUnknownOrUsedLinkFails() {
        when(values.getAndDelete(anyString())).thenReturn(null);
        assertThatThrownBy(() -> accounts.resetPassword("bogus", "NewPassword1!"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("invalid or has expired");
    }

    @Test
    void resetChangesThePasswordAndSignsOutEverywhere() {
        User u = User.builder().id("u1").email("a@x.test").firstName("A").tenantId("acme-default").build();
        when(values.getAndDelete(AccountEmails.RESET_PREFIX + OneTimeTokens.hash("tok"))).thenReturn("u1");
        when(users.findById("u1")).thenReturn(Optional.of(u));
        accounts.resetPassword("tok", "NewPassword1!");
        assertThat(u.getPassword()).isEqualTo("hash");
        assertThat(u.isEmailVerified()).isTrue();
        verify(authService).enforcePasswordPolicy("NewPassword1!");
        verify(sessionRevocation).revokeAll("u1");
    }

    // ------------------------------------------------------------------ verification

    @Test
    void verificationNeedsSmtpAndRequiredModeBlocksOnlyWithSmtp() {
        assertThat(new AccountEmails(mail, redis, "x", "required").verificationRequired()).isTrue();
        when(mail.isConfigured()).thenReturn(false);
        assertThat(new AccountEmails(mail, redis, "x", "required").verificationRequired()).isFalse();
        assertThat(new AccountEmails(mail, redis, "x", "optional").verificationEnabled()).isFalse();
        assertThatThrownBy(() -> new AccountEmails(mail, redis, "x", "sometimes")).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void verifyingMarksTheEmailConfirmed() {
        User u = User.builder().id("u2").email("b@x.test").build();
        when(values.getAndDelete(AccountEmails.VERIFY_PREFIX + OneTimeTokens.hash("v"))).thenReturn("u2");
        when(users.findById("u2")).thenReturn(Optional.of(u));
        accounts.verifyEmail("v");
        assertThat(u.isEmailVerified()).isTrue();
    }

    // ------------------------------------------------------------------ invitations

    @Test
    void inviteStoresAHashSendsTheLinkAndReturnsIt() {
        AuthDto.InviteRequest req = new AuthDto.InviteRequest("New.Person@X.test", Role.MANAGER, null);
        AuthDto.InvitationView view = invites.invite(req, orgAdmin);

        ArgumentCaptor<Invitation> saved = ArgumentCaptor.forClass(Invitation.class);
        verify(invitations).save(saved.capture());
        Invitation inv = saved.getValue();
        String token = view.getInviteUrl().split("#token=")[1];
        assertThat(inv.getEmail()).isEqualTo("new.person@x.test");
        assertThat(inv.getRole()).isEqualTo(Role.MANAGER);
        assertThat(inv.getOrgId()).isEqualTo("acme");
        assertThat(inv.getTokenHash()).isEqualTo(OneTimeTokens.hash(token)).isNotEqualTo(token);
        assertThat(view.isEmailSent()).isTrue();
        verify(mail).send(eq("new.person@x.test"), contains("Asha Boss"), contains(view.getInviteUrl()));
        verify(authService).enforceUserLimit("acme-default");
    }

    @Test
    void cannotInviteSomeoneWhoAlreadyHasAnAccountOrAsSuperAdmin() {
        when(users.existsByEmail("taken@x.test")).thenReturn(true);
        assertThatThrownBy(() -> invites.invite(new AuthDto.InviteRequest("taken@x.test", Role.STAFF, null), orgAdmin))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> invites.invite(new AuthDto.InviteRequest("x@x.test", Role.SUPER_ADMIN, null), orgAdmin))
                .isInstanceOf(SecurityException.class);
        verify(invitations, never()).save(any());
    }

    @Test
    void acceptCreatesAVerifiedAccountWithTheInvitedRoleAndSignsIn() {
        Invitation inv = pending("tok", LocalDateTime.now().plusDays(1));
        when(invitations.findByTokenHash(OneTimeTokens.hash("tok"))).thenReturn(Optional.of(inv));
        invites.accept(new AuthDto.AcceptInviteRequest("tok", "Ravi", null, "Password123!"));

        ArgumentCaptor<User> user = ArgumentCaptor.forClass(User.class);
        verify(users).save(user.capture());
        assertThat(user.getValue().getRoles()).containsExactly(Role.STAFF);
        assertThat(user.getValue().getTenantId()).isEqualTo("acme-default");
        assertThat(user.getValue().getOrgId()).isEqualTo("acme");
        assertThat(user.getValue().isEmailVerified()).isTrue();
        assertThat(inv.getAcceptedAt()).isNotNull();
        verify(authService).issueTokens(any(User.class));
    }

    @Test
    void expiredOrUsedInvitationsCannotBeAccepted() {
        Invitation expired = pending("old", LocalDateTime.now().minusMinutes(1));
        Invitation used = pending("used", LocalDateTime.now().plusDays(1));
        used.setAcceptedAt(LocalDateTime.now());
        when(invitations.findByTokenHash(OneTimeTokens.hash("old"))).thenReturn(Optional.of(expired));
        when(invitations.findByTokenHash(OneTimeTokens.hash("used"))).thenReturn(Optional.of(used));
        assertThatThrownBy(() -> invites.accept(new AuthDto.AcceptInviteRequest("old", "R", null, "Password123!")))
                .hasMessageContaining("expired");
        assertThatThrownBy(() -> invites.accept(new AuthDto.AcceptInviteRequest("used", "R", null, "Password123!")))
                .hasMessageContaining("already been used");
        assertThatThrownBy(() -> invites.accept(new AuthDto.AcceptInviteRequest("nope", "R", null, "Password123!")))
                .hasMessageContaining("no longer valid");
    }

    @Test
    void adminsOnlySeeAndRevokeTheirOrganisationsInvitations() {
        Invitation other = pending("t", LocalDateTime.now().plusDays(1));
        other.setOrgId("beta");
        when(invitations.findById("i1")).thenReturn(Optional.of(other));
        assertThatThrownBy(() -> invites.revoke("i1", orgAdmin)).isInstanceOf(IllegalArgumentException.class);
        when(invitations.findPendingByOrg("acme")).thenReturn(List.of(pending("a", LocalDateTime.now().plusDays(1))));
        assertThat(invites.pending(orgAdmin)).hasSize(1);
    }

    private static Invitation pending(String token, LocalDateTime expires) {
        return Invitation.builder().id("i1").email("ravi@x.test").tenantId("acme-default").orgId("acme")
                .role(Role.STAFF).tokenHash(OneTimeTokens.hash(token)).invitedBy("boss@acme.test")
                .createdAt(LocalDateTime.now().minusDays(1)).expiresAt(expires).build();
    }
}
