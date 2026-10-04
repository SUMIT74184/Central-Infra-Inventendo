package com.app.alertsvc.dto;

import lombok.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowDTO {
    private Long id;
    private String name;
    private String description;
    private String trigger;
    private String tenantId;
    private Map<String, String> scope;
    private List<WorkflowConditionDTO> conditions;
    private List<WorkflowActionDTO> actions;
    private Integer priority;
    private boolean enabled;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private long evaluations30d;
    private long matches30d;
    private long failures30d;
    private LocalDateTime lastMatchedAt;
}
