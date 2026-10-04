package com.app.alertsvc.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.*;
import java.util.Map;

/** Dry-run a (possibly unsaved) workflow against a sample event payload — no actions are executed */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowTestRequest {
    @Valid
    @NotNull
    private WorkflowRequest workflow;

    @NotNull
    private Map<String, Object> payload;
}
