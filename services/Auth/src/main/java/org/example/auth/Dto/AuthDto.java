package org.example.auth.Dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.example.auth.Entity.Role;
import java.util.Set;

public class AuthDto {

    @Data
    @Builder
    @AllArgsConstructor
    @NoArgsConstructor
    public static class Register{

        @NotBlank(message = "First name is required")
        private String firstName;

        /** Optional: many people have a single name. */
        @Size(max = 100, message = "Last name is too long")
        private String lastName;

        @NotBlank(message = "Email is required")
        @Email(message = "Please provide a valid email address")
        private String email;

        @NotBlank(message = "Password is required")
        @Size(min = 8, message = "Password must be at least 8 characters")
        private String password;

        /** Sign-up: name of the new organisation. */
        @Size(max = 120, message = "Organization name is too long")
        private String organizationName;

        /** Admin-created users only: which tenant of the admin's organisation they join. Ignored on sign-up. */
        private String tenantId;

        /** Ignored: the organisation comes from the admin creating the user, or from sign-up. */
        private String orgId;

        /** Admin-created users only. Ignored on sign-up, where the person becomes the organisation's admin. */
        private Set<Role> roles;
    }


    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LoginRequest{

        @NotBlank(message = "Email is required")
        @Email(message = "Please provide a valid email")
        private String email;

        @NotBlank(message = "Password is required")
        private String password;
    }


    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuthResponse{

        private String accessToken;
        private String refreshToken;
        private String tokenType;
        private long expiresIn;
        private String userId;
        private String email;
        private String tenantId;
        private Set<Role>roles;
        private String firstName;
        private String lastName;
        private boolean emailVerified;
        /** Sign-up only: true when no tokens are returned because the email must be confirmed first. */
        private boolean verificationRequired;

    }
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RefreshTokenRequest{

        @NotBlank(message = "Refresh Token is required")
        private String refreshToken;
    }


    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TokenValidationResponse {
        private boolean valid;
        private String userId;
        private String email;
        private String tenantId;
        private Set<Role> roles;
        private String message; // Error message if token is invalid
    }

    @Data
    @Builder
    @AllArgsConstructor
    @NoArgsConstructor
    public static class UpdateUserRequest {
        private String firstName;
        private String lastName;
        /** Optional — if provided, password is updated */
        @Size(min = 8, message = "Password must be at least 8 characters")
        private String newPassword;
        private Set<Role> roles;
        private Boolean enabled;
    }


    // ------------------------------------------------------------------ account recovery & invitations

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmailRequest {
        @NotBlank(message = "Email is required")
        @Email(message = "Please provide a valid email address")
        private String email;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TokenRequest {
        @NotBlank(message = "The link is incomplete")
        private String token;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResetPasswordRequest {
        @NotBlank(message = "The link is incomplete")
        private String token;
        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 128, message = "Password must be 8 to 128 characters")
        private String newPassword;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InviteRequest {
        @NotBlank(message = "Email is required")
        @Email(message = "Please provide a valid email address")
        private String email;
        /** Defaults to STAFF. */
        private Role role;
        /** Tenant of the admin's organisation to join; defaults to the admin's own tenant. */
        private String tenantId;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AcceptInviteRequest {
        @NotBlank(message = "The invitation link is incomplete")
        private String token;
        @NotBlank(message = "Name is required")
        @Size(max = 100)
        private String firstName;
        @Size(max = 100)
        private String lastName;
        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 128, message = "Password must be 8 to 128 characters")
        private String password;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InvitationView {
        private String id;
        private String email;
        private String tenantId;
        private String tenantName;
        private Role role;
        private String invitedBy;
        private java.time.LocalDateTime createdAt;
        private java.time.LocalDateTime expiresAt;
        private boolean expired;
        /** Returned to the admin who created it, so the link can be shared by hand if email isn't set up. */
        private String inviteUrl;
        private boolean emailSent;
    }

    /** What the sign-in and sign-up pages need to know before anyone is signed in. */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuthOptions {
        private java.util.List<String> providers;
        private boolean emailEnabled;
        private boolean emailVerificationRequired;
        private int passwordMinLength;
        private boolean passwordRequireComplexity;
    }
}
