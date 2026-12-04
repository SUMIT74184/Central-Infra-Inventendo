package org.example.auth.Service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.auth.Dto.AuthDto;
import org.example.auth.Entity.User;
import org.example.auth.Repository.UserRepository;
import org.example.auth.Util.SessionRevocation;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/** Self-service account flows: forgotten password, email verification, and what the sign-in page may offer. */
@Service
@Slf4j
@RequiredArgsConstructor
public class AccountService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AccountEmails accountEmails;
    private final SessionRevocation sessionRevocation;
    private final AuthService authService;
    private final TenantPlanClient tenantPlanClient;

    @Value("${spring.security.oauth2.client.registration.google.client-id:}")
    private String googleClientId;
    @Value("${spring.security.oauth2.client.registration.facebook.client-id:}")
    private String facebookClientId;

    /** Always succeeds, whether or not the address has an account, so it can't be used to find accounts. */
    public void forgotPassword(String email) {
        userRepository.findByEmail(email.trim())
                .filter(User::isEnabled)
                .ifPresentOrElse(accountEmails::sendPasswordReset,
                        () -> log.info("Password reset requested for an unknown or disabled address"));
    }

    /** Sets the new password, confirms the email (the link proved inbox access) and signs out every session. */
    @Transactional
    public void resetPassword(String token, String newPassword) {
        String userId = accountEmails.consumePasswordReset(token)
                .orElseThrow(() -> new IllegalArgumentException("This reset link is invalid or has expired. Ask for a new one."));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("This reset link is invalid or has expired. Ask for a new one."));
        authService.enforcePasswordPolicy(newPassword);
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setEmailVerified(true);
        userRepository.save(user);
        sessionRevocation.revokeAll(user.getId());
        authService.evictTenantUsersCache(user.getTenantId());
        log.info("Password reset for user {}", user.getId());
    }

    @Transactional
    public void verifyEmail(String token) {
        String userId = accountEmails.consumeVerification(token)
                .orElseThrow(() -> new IllegalArgumentException("This confirmation link is invalid or has expired. Sign in to get a new one."));
        userRepository.findById(userId).ifPresent(user -> {
            user.setEmailVerified(true);
            userRepository.save(user);
            log.info("Email verified for user {}", user.getId());
        });
    }

    /** Always succeeds; sends a new link only to an existing, unconfirmed account. */
    public void resendVerification(String email) {
        userRepository.findByEmail(email.trim())
                .filter(u -> !u.isEmailVerified() && u.isEnabled())
                .ifPresent(accountEmails::sendVerification);
    }

    public AuthDto.AuthOptions options() {
        List<String> providers = new ArrayList<>();
        if (configured(googleClientId)) providers.add("google");
        if (configured(facebookClientId)) providers.add("facebook");
        TenantPlanClient.PasswordPolicy policy = tenantPlanClient.passwordPolicy();
        return AuthDto.AuthOptions.builder()
                .providers(providers)
                .emailEnabled(accountEmails.emailEnabled())
                .emailVerificationRequired(accountEmails.verificationRequired())
                .passwordMinLength(policy.minLength())
                .passwordRequireComplexity(policy.requireComplexity())
                .build();
    }

    private static boolean configured(String clientId) {
        return clientId != null && !clientId.isBlank() && !clientId.startsWith("placeholder");
    }
}
