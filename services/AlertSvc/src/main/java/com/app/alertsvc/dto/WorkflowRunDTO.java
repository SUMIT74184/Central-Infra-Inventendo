package com.app.alertsvc.dto;

import lombok.*;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowRunDTO {
    private Long id;
    private Long workflowId;
    private String workflowName;
    private String tenantId;
    private String eventId;
    private boolean matched;
    private String status;
    private Integer actionsExecuted;
    private String errorMessage;
    private Integer executionDurationMs;
    private LocalDateTime executedAt;
}
