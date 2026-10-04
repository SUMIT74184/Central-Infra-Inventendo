package com.app.alertsvc.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowConditionDTO {
    @NotBlank
    private String field;
    @NotBlank
    private String operator;
    @NotNull
    private Object value;
}
