package com.app.alertsvc.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

/** Audit trail of every rule evaluation (agent.md Part II §4). */
@Entity
@Table(name = "workflow_runs", indexes = {
        @Index(name = "idx_workflow_runs_history", columnList = "workflowId, executedAt")
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long workflowId;

    @Column(nullable = false, length = 100)
    private String orgId;

    @Column(length = 100)
    private String tenantId;

    @Column(length = 100)
    private String eventId;

    @Column(nullable = false)
    private Boolean matched;

    /** SUCCESS, FAILED, SKIPPED */
    @Column(nullable = false, length = 20)
    private String status;

    private Integer actionsExecuted;

    @Column(columnDefinition = "TEXT")
    private String errorMessage;

    private Integer executionDurationMs;

    @Column(nullable = false)
    private LocalDateTime executedAt;
}
