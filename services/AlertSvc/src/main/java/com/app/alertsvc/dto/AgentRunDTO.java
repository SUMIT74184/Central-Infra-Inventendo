package com.app.alertsvc.dto;

import lombok.*;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AgentRunDTO {
    private Long id;
    private String agentKey;
    private String agentName;
    private String tenantId;
    private String triggerType;
    private String status;
    private Integer itemsProcessed;
    private Integer actionsTaken;
    private String message;
    private Long durationMs;
    private LocalDateTime startedAt;
}
