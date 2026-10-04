package com.app.alertsvc.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "workflow_actions")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowAction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "workflow_id", nullable = false)
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private WorkflowAgent workflow;

    /** CREATE_ALERT, SEND_EMAIL, CREATE_TRANSFER_SUGGESTION, CREATE_REORDER_SUGGESTION */
    @Column(nullable = false, length = 50)
    private String actionType;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String parametersJson;
}
