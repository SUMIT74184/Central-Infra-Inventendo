package org.example.auth.Controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.auth.Dto.AuthDto;
import org.example.auth.Repository.UserRepository;
import org.example.auth.Service.AccountService;
import org.example.auth.Service.InvitationService;
import org.example.auth.Util.JwtUtil;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Account self-service and invitations.
 * Public: options, forgot/reset password, verify/resend email, invitation preview/accept.
 * Admins (TENANT_ADMIN, SUPER_ADMIN): create, list and revoke invitations.
 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AccountController {

    private final AccountService accountService;
    private final InvitationService invitationService;
    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;

    @GetMapping("/options")
    public AuthDto.AuthOptions options() {
        return accountService.options();
    }

    @PostMapping("/password/forgot")
    public ResponseEntity<Map<String, String>> forgotPassword(@Valid @RequestBody AuthDto.EmailRequest request) {
        accountService.forgotPassword(request.getEmail());
        return ResponseEntity.accepted().body(Map.of("message",
                "If an account exists for that address, we've sent a link to reset the password. It works for 1 hour."));
    }

    @PostMapping("/password/reset")
    public Map<String, String> resetPassword(@Valid @RequestBody AuthDto.ResetPasswordRequest request) {
        accountService.resetPassword(request.getToken(), request.getNewPassword());
        return Map.of("message", "Your password has been changed. Sign in with the new password.");
    }

    @PostMapping("/email/verify")
    public Map<String, String> verifyEmail(@Valid @RequestBody AuthDto.TokenRequest request) {
        accountService.verifyEmail(request.getToken());
        return Map.of("message", "Your email address is confirmed.");
    }

    @PostMapping("/email/resend")
    public ResponseEntity<Map<String, String>> resendVerification(@Valid @RequestBody AuthDto.EmailRequest request) {
        accountService.resendVerification(request.getEmail());
        return ResponseEntity.accepted().body(Map.of("message",
                "If that account still needs confirming, we've sent a new link."));
    }

    @GetMapping("/invitations/preview")
    public AuthDto.InvitationView previewInvitation(@RequestParam String token) {
        return invitationService.preview(token);
    }

    @PostMapping("/invitations/accept")
    public ResponseEntity<AuthDto.AuthResponse> acceptInvitation(@Valid @RequestBody AuthDto.AcceptInviteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(invitationService.accept(request));
    }

    @PostMapping("/invitations")
    @PreAuthorize("hasAnyRole('TENANT_ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<AuthDto.InvitationView> invite(@RequestHeader("Authorization") String authHeader,
                                                         @Valid @RequestBody AuthDto.InviteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(invitationService.invite(request, admin(authHeader)));
    }

    @GetMapping("/invitations")
    @PreAuthorize("hasAnyRole('TENANT_ADMIN', 'SUPER_ADMIN')")
    public List<AuthDto.InvitationView> invitations(@RequestHeader("Authorization") String authHeader) {
        return invitationService.pending(admin(authHeader));
    }

    @DeleteMapping("/invitations/{id}")
    @PreAuthorize("hasAnyRole('TENANT_ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<Void> revokeInvitation(@RequestHeader("Authorization") String authHeader, @PathVariable String id) {
        invitationService.revoke(id, admin(authHeader));
        return ResponseEntity.noContent().build();
    }

    private InvitationService.Admin admin(String authHeader) {
        String token = authHeader.substring(7);
        String email = jwtUtil.extractEmail(token);
        boolean superAdmin = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_SUPER_ADMIN"));
        String name = userRepository.findByEmail(email)
                .map(u -> (u.getFirstName() + " " + (u.getLastName() == null ? "" : u.getLastName())).trim())
                .orElse(email);
        return new InvitationService.Admin(email, name, jwtUtil.extractTenantId(token), jwtUtil.extractOrgId(token), superAdmin);
    }
}
