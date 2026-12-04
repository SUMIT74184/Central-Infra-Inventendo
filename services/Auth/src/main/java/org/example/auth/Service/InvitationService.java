package org.example.auth.Service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.auth.Dto.AuthDto;
import org.example.auth.Entity.Invitation;
import org.example.auth.Entity.Role;
import org.example.auth.Entity.User;
import org.example.auth.Repository.InvitationRepository;
import org.example.auth.Repository.UserRepository;
import org.example.auth.Util.OneTimeTokens;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Admins invite colleagues by email; the colleague opens the link and chooses their own name and password.
 * Invitations last 7 days and work once. Re-inviting the same address to the same tenant replaces the old link.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class InvitationService {

    static final Duration VALIDITY = Duration.ofDays(7);

    private final InvitationRepository invitations;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AuthService authService;
    private final AccountEmails accountEmails;
    private final TenantPlanClient tenantPlanClient;

    /** The admin creating or managing invitations, as read from their verified token. */
    public record Admin(String email, String name, String tenantId, String orgId, boolean superAdmin) {}

    @Transactional
    public AuthDto.InvitationView invite(AuthDto.InviteRequest request, Admin admin) {
        String email = request.getEmail().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email) || users.existsByEmail(request.getEmail().trim())) {
            throw new IllegalArgumentException("Someone with this email already has an account");
        }
        Role role = request.getRole() != null ? request.getRole() : Role.STAFF;
        AuthService.assertCanGrant(Set.of(role), admin.superAdmin());
        String tenantId = authService.resolveTargetTenant(request.getTenantId(), admin.tenantId(), admin.orgId(), admin.superAdmin());
        String orgId = admin.superAdmin() ? tenantPlanClient.orgOf(tenantId) : admin.orgId();
        authService.enforceUserLimit(tenantId);

        invitations.deleteAll(invitations.findPending(email, tenantId)); // the newest link replaces older ones

        String token = OneTimeTokens.generate();
        LocalDateTime now = LocalDateTime.now();
        Invitation invitation = invitations.save(Invitation.builder()
                .id(UUID.randomUUID().toString())
                .email(email)
                .tenantId(tenantId)
                .orgId(orgId)
                .role(role)
                .tokenHash(OneTimeTokens.hash(token))
                .invitedBy(admin.email())
                .createdAt(now)
                .expiresAt(now.plus(VALIDITY))
                .build());

        String url = accountEmails.inviteUrl(token);
        String tenantName = tenantPlanClient.tenantName(tenantId);
        boolean sent = accountEmails.sendInvitation(email, admin.name(), tenantName, roleLabel(role), url);
        log.info("{} invited {} to {} as {}", admin.email(), email, tenantId, role);

        AuthDto.InvitationView view = toView(invitation, tenantName);
        view.setInviteUrl(url);
        view.setEmailSent(sent);
        return view;
    }

    /** Pending invitations the admin can see: their organisation's (or tenant's), or all for a super admin. */
    public List<AuthDto.InvitationView> pending(Admin admin) {
        List<Invitation> list = admin.superAdmin() ? invitations.findAllPending()
                : hasText(admin.orgId()) ? invitations.findPendingByOrg(admin.orgId())
                : invitations.findPendingByTenant(admin.tenantId());
        return list.stream().map(i -> toView(i, null)).toList();
    }

    @Transactional
    public void revoke(String id, Admin admin) {
        Invitation invitation = invitations.findById(id)
                .filter(i -> i.getAcceptedAt() == null && canManage(i, admin))
                .orElseThrow(() -> new IllegalArgumentException("Invitation not found"));
        invitations.delete(invitation);
        log.info("{} revoked the invitation for {}", admin.email(), invitation.getEmail());
    }

    /** What the invitation page shows before the person accepts. */
    public AuthDto.InvitationView preview(String token) {
        Invitation invitation = usable(token);
        return toView(invitation, tenantPlanClient.tenantName(invitation.getTenantId()));
    }

    /** Creates the account (email counts as verified: the link reached that inbox) and signs the person in. */
    @Transactional
    public AuthDto.AuthResponse accept(AuthDto.AcceptInviteRequest request) {
        Invitation invitation = usable(request.getToken());
        if (users.existsByEmail(invitation.getEmail())) {
            throw new IllegalArgumentException("An account with this email already exists. Sign in instead.");
        }
        authService.enforcePasswordPolicy(request.getPassword());
        authService.enforceUserLimit(invitation.getTenantId());

        User user = users.save(User.builder()
                .email(invitation.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .firstName(request.getFirstName().trim())
                .lastName(hasText(request.getLastName()) ? request.getLastName().trim() : null)
                .tenantId(invitation.getTenantId())
                .orgId(invitation.getOrgId())
                .roles(Set.of(invitation.getRole()))
                .enabled(true)
                .accountNonLocked(true)
                .emailVerified(true)
                .build());
        invitation.setAcceptedAt(LocalDateTime.now());
        invitations.save(invitation);
        authService.evictTenantUsersCache(invitation.getTenantId());
        log.info("{} accepted the invitation to {}", user.getEmail(), invitation.getTenantId());
        return authService.issueTokens(user);
    }

    private Invitation usable(String token) {
        if (!hasText(token)) throw new IllegalArgumentException("This invitation link is incomplete.");
        Invitation invitation = invitations.findByTokenHash(OneTimeTokens.hash(token.trim()))
                .orElseThrow(() -> new IllegalArgumentException("This invitation is no longer valid. Ask your admin to invite you again."));
        if (invitation.getAcceptedAt() != null) {
            throw new IllegalArgumentException("This invitation has already been used. Sign in instead.");
        }
        if (invitation.isExpired()) {
            throw new IllegalArgumentException("This invitation has expired. Ask your admin to invite you again.");
        }
        return invitation;
    }

    private static boolean canManage(Invitation i, Admin admin) {
        if (admin.superAdmin()) return true;
        if (hasText(admin.orgId())) return admin.orgId().equals(i.getOrgId());
        return i.getTenantId().equals(admin.tenantId());
    }

    private static AuthDto.InvitationView toView(Invitation i, String tenantName) {
        return AuthDto.InvitationView.builder()
                .id(i.getId())
                .email(i.getEmail())
                .tenantId(i.getTenantId())
                .tenantName(tenantName)
                .role(i.getRole())
                .invitedBy(i.getInvitedBy())
                .createdAt(i.getCreatedAt())
                .expiresAt(i.getExpiresAt())
                .expired(i.isExpired())
                .build();
    }

    private static String roleLabel(Role role) {
        return switch (role) {
            case TENANT_ADMIN -> "an admin";
            case MANAGER -> "a manager";
            case VIEWER -> "a viewer";
            case SUPER_ADMIN -> "a platform administrator";
            default -> "a team member";
        };
    }

    private static boolean hasText(String s) {
        return s != null && !s.isBlank();
    }
}
