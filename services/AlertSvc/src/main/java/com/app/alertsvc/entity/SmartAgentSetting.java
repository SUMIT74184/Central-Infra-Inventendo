package com.app.alertsvc.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

/** Per-organization on/off switch for a built-in Smart Automation agent. */
@Entity
@Table(name = "smart_agent_settings",
        uniqueConstraints = @UniqueConstraint(columnNames = {"orgId", "agentKey"}))
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SmartAgentSetting {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String orgId;

    @Column(nullable = false, length = 50)
    private String agentKey;

    @Column(nullable = false)
    private Boolean enabled;

    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    protected void touch() {
        updatedAt = LocalDateTime.now();
    }
}
