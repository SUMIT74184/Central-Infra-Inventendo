package org.example.tenantmvc.Entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

/** Who changed what on the platform (settings, plans, subscriptions, tenant status). */
@Entity
@Table(name = "audit_events", indexes = @Index(columnList = "createdAt"))
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuditEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String actor;
    private String action;
    private String target;

    @Column(length = 2000)
    private String details;

    @CreationTimestamp
    private LocalDateTime createdAt;
}
