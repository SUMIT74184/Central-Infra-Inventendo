package com.app.alertsvc.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "workflow_conditions")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowCondition {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "workflow_id", nullable = false)
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private WorkflowAgent workflow;

    @Column(nullable = false, length = 100)
    private String fieldName;

    /** EQUALS, NOT_EQUALS, GREATER_THAN, LESS_THAN, CONTAINS */
    @Column(nullable = false, length = 20)
    private String operator;

    @Column(nullable = false, length = 255)
    private String expectedValue;
}
