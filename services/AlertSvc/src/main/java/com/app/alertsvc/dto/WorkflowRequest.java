package com.app.alertsvc.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Mirrors the WorkflowAutomation JSON schema in agent.md Part II §3 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowRequest {
    @NotBlank
    @Size(max = 100)
    private String name;

    @Size(max = 255)
    private String description;

    @NotBlank
    @Pattern(regexp = "inventory-updated|order-created|low-stock-alert|stock-moved", message = "Unsupported trigger")
    private String trigger;

    /** Optional: restrict to one tenant of the org */
    private String tenantId;

    private Map<String, String> scope;

    @Valid
    private List<WorkflowConditionDTO> conditions = new ArrayList<>();

    @Valid
    @NotEmpty(message = "At least one action is required")
    private List<WorkflowActionDTO> actions = new ArrayList<>();

    @Min(1)
    @Max(10)
    private Integer priority = 5;

    private Boolean enabled = true;
}
