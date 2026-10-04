package com.app.alertsvc.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Fetch;
import org.hibernate.annotations.FetchMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** A tenant-defined declarative "if this then that" Workflow Automation (agent.md Part II). */
@Entity
@Table(name = "workflow_agents", indexes = {
        @Index(name = "idx_workflow_trigger", columnList = "triggerType, enabled"),
        @Index(name = "idx_workflow_org", columnList = "orgId")
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowAgent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String orgId;

    /** Restrict to one tenant of the org; null means every tenant in the org */
    @Column(length = 100)
    private String tenantId;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 255)
    private String description;

    /** inventory-updated, order-created, low-stock-alert, stock-moved */
    @Column(nullable = false, length = 50)
    private String triggerType;

    /** Optional restrictions e.g. {"warehouseId":"WH-1","category":"ELECTRONICS"} */
    @Column(columnDefinition = "TEXT")
    private String scopeJson;

    @Builder.Default
    private Integer priority = 5;

    @Builder.Default
    @Column(nullable = false)
    private Boolean enabled = true;

    @Builder.Default
    @OneToMany(mappedBy = "workflow", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @Fetch(FetchMode.SUBSELECT)
    @OrderBy("id ASC")
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private List<WorkflowCondition> conditions = new ArrayList<>();

    @Builder.Default
    @OneToMany(mappedBy = "workflow", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @Fetch(FetchMode.SUBSELECT)
    @OrderBy("id ASC")
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private List<WorkflowAction> actions = new ArrayList<>();

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
