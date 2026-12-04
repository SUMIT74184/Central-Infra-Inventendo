package org.example.auth.Service;

import lombok.extern.slf4j.Slf4j;
import org.example.auth.Entity.User;
import org.example.auth.Util.OneTimeTokens;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Locale;
import java.util.Optional;

/**
 * Single-use links sent by email: email verification (48 h) and password reset (1 h).
 * Tokens are kept in Redis under their SHA-256 hash and deleted when used.
 *
 * EMAIL_VERIFICATION: off | optional (default: link sent, sign-in allowed) | required (sign-in waits for it).
 * Verification only happens when SMTP is configured; "required" without SMTP falls back to optional,
 * otherwise nobody could ever sign in.
 */
@Service
@Slf4j
public class AccountEmails {

    static final String VERIFY_PREFIX = "verify_email:";
    static final String RESET_PREFIX = "password_reset:";
    static final Duration VERIFY_TTL = Duration.ofHours(48);
    static final Duration RESET_TTL = Duration.ofHours(1);

    private final MailService mail;
    private final RedisTemplate<String, String> redis;
    private final String frontendUrl;
    private final String mode;

    public AccountEmails(MailService mail, RedisTemplate<String, String> redisTemplate,
                         @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl,
                         @Value("${EMAIL_VERIFICATION:optional}") String mode) {
        this.mail = mail;
        this.redis = redisTemplate;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
        this.mode = mode == null ? "optional" : mode.trim().toLowerCase(Locale.ROOT);
        if (!this.mode.equals("off") && !this.mode.equals("optional") && !this.mode.equals("required")) {
            throw new IllegalStateException("EMAIL_VERIFICATION must be off, optional or required, got '" + mode + "'");
        }
        if (this.mode.equals("required") && !mail.isConfigured()) {
            log.warn("EMAIL_VERIFICATION=required needs SMTP_HOST; until it is set, verification is optional");
        }
    }

    public boolean emailEnabled() {
        return mail.isConfigured();
    }

    public boolean verificationEnabled() {
        return mail.isConfigured() && !mode.equals("off");
    }

    public boolean verificationRequired() {
        return mail.isConfigured() && mode.equals("required");
    }

    public String frontendUrl() {
        return frontendUrl;
    }

    // ------------------------------------------------------------------ verification

    public void sendVerification(User user) {
        if (!verificationEnabled() || user.isEmailVerified()) return;
        String token = OneTimeTokens.generate();
        redis.opsForValue().set(VERIFY_PREFIX + OneTimeTokens.hash(token), user.getId(), VERIFY_TTL);
        mail.send(user.getEmail(), "Confirm your email for InventoryOS",
                "Hi " + user.getFirstName() + ",\n\n"
                        + "Please confirm your email address by opening this link:\n\n"
                        + frontendUrl + "/verify-email#token=" + token + "\n\n"
                        + "The link works for 48 hours. If you didn't create an InventoryOS account, ignore this email.\n");
    }

    /** The user id the link was issued for, if it is valid. The link stops working once used. */
    public Optional<String> consumeVerification(String token) {
        return consume(VERIFY_PREFIX, token);
    }

    // ------------------------------------------------------------------ password reset

    public void sendPasswordReset(User user) {
        String token = OneTimeTokens.generate();
        redis.opsForValue().set(RESET_PREFIX + OneTimeTokens.hash(token), user.getId(), RESET_TTL);
        mail.send(user.getEmail(), "Reset your InventoryOS password",
                "Hi " + user.getFirstName() + ",\n\n"
                        + "Someone (hopefully you) asked to reset the password for this account. To choose a new one, open:\n\n"
                        + frontendUrl + "/reset-password#token=" + token + "\n\n"
                        + "The link works for 1 hour and only once. Resetting signs you out on every device.\n"
                        + "If you didn't ask for this, ignore this email; your password stays the same.\n");
    }

    public Optional<String> consumePasswordReset(String token) {
        return consume(RESET_PREFIX, token);
    }

    // ------------------------------------------------------------------ invitations

    public String inviteUrl(String token) {
        return frontendUrl + "/invite#token=" + token;
    }

    /** Returns whether an email was actually sent (false when SMTP isn't configured). */
    public boolean sendInvitation(String to, String inviter, String workspace, String role, String url) {
        mail.send(to, inviter + " invited you to InventoryOS",
                "Hi,\n\n" + inviter + " has invited you to join " + workspace + " on InventoryOS as " + role + ".\n\n"
                        + "Accept the invitation and choose your password here:\n\n" + url + "\n\n"
                        + "The invitation expires in 7 days.\n");
        return mail.isConfigured();
    }

    private Optional<String> consume(String prefix, String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        return Optional.ofNullable(redis.opsForValue().getAndDelete(prefix + OneTimeTokens.hash(token.trim())));
    }
}
