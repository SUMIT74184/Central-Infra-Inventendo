package org.example.tenantmvc.Entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/** Platform-wide settings managed by super admins. A single row with id = 1. */
@Entity
@Table(name = "platform_settings")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlatformSettings {

    public static final long SINGLETON_ID = 1L;

    @Id
    private Long id;

    // General
    @Builder.Default
    private String platformName = "InventoryOS";
    @Builder.Default
    private String supportEmail = "support@inventoryos.io";

    // Maintenance: blocks every non-super-admin API call at the gateway
    @Builder.Default
    private boolean maintenanceMode = false;
    @Builder.Default
    @Column(length = 500)
    private String maintenanceMessage = "We're performing scheduled maintenance and will be back shortly.";

    // Announcement banner shown to every signed-in user
    @Builder.Default
    private boolean announcementEnabled = false;
    @Column(length = 500)
    private String announcementMessage;
    @Builder.Default
    private String announcementLevel = "info"; // info | warning | critical

    // Registration
    @Builder.Default
    private boolean allowSignups = true;
    @Enumerated(EnumType.STRING)
    @Builder.Default
    private Tenant.SubscriptionTier defaultTier = Tenant.SubscriptionTier.BASIC;
    /** When > 0 and the default tier is paid, new organizations start a trial that downgrades to Free when it ends. */
    @Builder.Default
    private int trialDays = 0;

    // Security
    @Builder.Default
    private int passwordMinLength = 8;
    @Builder.Default
    private boolean passwordRequireComplexity = false;

    // Features
    @Builder.Default
    private boolean aiAssistantEnabled = true;

    private LocalDateTime updatedAt;
    private String updatedBy;
}
