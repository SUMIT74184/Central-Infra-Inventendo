package com.app.alertsvc.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;
import java.util.HashMap;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowActionDTO {
    @NotBlank
    private String type;
    @Builder.Default
    private Map<String, Object> parameters = new HashMap<>();
}
