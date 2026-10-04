package com.app.alertsvc.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

/**
 * One execution of a built-in Smart Automation agent, reported by the host service
 * over the "agent-run-reports" topic (or recorded directly for agents living in AlertSvc).
 */
@Entity
@Table(name = "agent_runs", indexes = {
        @Index(name = "idx_agent_runs_key_time", columnList = "agentKey, startedAt"),
        @Index(name = "idx_agent_runs_tenant", columnList = "tenantId")
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AgentRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String agentKey;

    /** Tenant the run processed; null for org-level runs that found no tenant data */
    @Column(length = 100)
    private String tenantId;

    /** Org that requested a manual run; null for scheduled / event runs */
    @Column(length = 100)
    private String orgId;

    /** SCHEDULE, MANUAL, EVENT */
    @Column(nullable = false, length = 20)
    private String triggerType;

    /** SUCCESS, FAILED, SKIPPED */
    @Column(nullable = false, length = 20)
    private String status;

    private Integer itemsProcessed;

    private Integer actionsTaken;

    @Column(length = 1000)
    private String message;

    private Long durationMs;

    @Column(nullable = false)
    private LocalDateTime startedAt;
}
