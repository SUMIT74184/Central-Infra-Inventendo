package com.app.alertsvc.dto;

import lombok.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SmartAgentDTO {
    private String key;
    private String name;
    private String category;
    private String description;
    private String hostService;
    private String triggerType;
    private String schedule;
    private List<String> listensTo;
    private List<String> produces;
    private Map<String, Object> config;
    private List<String> permissions;
    private boolean available;
    private boolean runnable;
    private boolean enabled;
    private long runs30d;
    private Double successRate;
    private LocalDateTime lastRunAt;
    private String lastStatus;
    private String lastMessage;
}
