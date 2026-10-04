package com.app.alertsvc.controllers;

import com.app.alertsvc.dto.*;
import com.app.alertsvc.services.SmartAgentService;
import com.app.alertsvc.services.WorkflowService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/**
 * Admin-panel API for Smart Automations (built-in agents) and Workflow Automations (custom rules).
 * Everything is scoped to the caller's organization from the gateway-injected X-Org-Id header.
 */
@RestController
@RequestMapping("/api/v1/agents")
@RequiredArgsConstructor
public class AgentController {

    private final SmartAgentService smartAgentService;
    private final WorkflowService workflowService;

    // ---- Smart Automations ----

    @GetMapping("/smart")
    public List<SmartAgentDTO> listSmartAgents(@RequestHeader Map<String, String> headers) {
        return smartAgentService.list(adminOrg(headers));
    }

    @PatchMapping("/smart/{agentKey}/status")
    public List<SmartAgentDTO> setSmartAgentStatus(@RequestHeader Map<String, String> headers,
                                                   @PathVariable String agentKey,
                                                   @RequestBody Map<String, Boolean> body) {
        String orgId = adminOrg(headers);
        smartAgentService.setEnabled(orgId, agentKey, Boolean.TRUE.equals(body.get("enabled")));
        return smartAgentService.list(orgId);
    }

    @PostMapping("/smart/{agentKey}/run")
    public ResponseEntity<Map<String, String>> runSmartAgent(@RequestHeader Map<String, String> headers,
                                                             @PathVariable String agentKey) {
        smartAgentService.runNow(adminOrg(headers), agentKey);
        return ResponseEntity.accepted().body(Map.of("status", "QUEUED"));
    }

    @GetMapping("/smart/runs")
    public List<AgentRunDTO> smartAgentRuns(@RequestHeader Map<String, String> headers,
                                            @RequestParam(required = false) String agentKey,
                                            @RequestParam(defaultValue = "50") int limit) {
        return smartAgentService.runs(adminOrg(headers), agentKey, limit);
    }

    // ---- Workflow Automations ----

    @GetMapping("/workflows")
    public List<WorkflowDTO> listWorkflows(@RequestHeader Map<String, String> headers) {
        return workflowService.list(adminOrg(headers));
    }

    @GetMapping("/workflows/{id}")
    public WorkflowDTO getWorkflow(@RequestHeader Map<String, String> headers, @PathVariable Long id) {
        return workflowService.get(adminOrg(headers), id);
    }

    @PostMapping("/workflows")
    public ResponseEntity<WorkflowDTO> createWorkflow(@RequestHeader Map<String, String> headers,
                                                      @Valid @RequestBody WorkflowRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.create(adminOrg(headers), request));
    }

    @PutMapping("/workflows/{id}")
    public WorkflowDTO updateWorkflow(@RequestHeader Map<String, String> headers, @PathVariable Long id,
                                      @Valid @RequestBody WorkflowRequest request) {
        return workflowService.update(adminOrg(headers), id, request);
    }

    @PatchMapping("/workflows/{id}/status")
    public WorkflowDTO setWorkflowStatus(@RequestHeader Map<String, String> headers, @PathVariable Long id,
                                         @RequestBody Map<String, Boolean> body) {
        return workflowService.setEnabled(adminOrg(headers), id, Boolean.TRUE.equals(body.get("enabled")));
    }

    @DeleteMapping("/workflows/{id}")
    public ResponseEntity<Void> deleteWorkflow(@RequestHeader Map<String, String> headers, @PathVariable Long id) {
        workflowService.delete(adminOrg(headers), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/workflows/{id}/runs")
    public List<WorkflowRunDTO> workflowRuns(@RequestHeader Map<String, String> headers, @PathVariable Long id,
                                             @RequestParam(defaultValue = "50") int limit) {
        return workflowService.runs(adminOrg(headers), id, limit);
    }

    @GetMapping("/workflows/matches")
    public List<WorkflowRunDTO> recentWorkflowMatches(@RequestHeader Map<String, String> headers,
                                                      @RequestParam(defaultValue = "50") int limit) {
        return workflowService.recentMatches(adminOrg(headers), limit);
    }

    @PostMapping("/workflows/test")
    public WorkflowTestResult testWorkflow(@RequestHeader Map<String, String> headers,
                                           @Valid @RequestBody WorkflowTestRequest request) {
        return workflowService.test(adminOrg(headers), request);
    }

    /**
     * Resolves the organization of an admin caller. Header names arrive lower-cased in the map.
     * Falls back to the tenant header for legacy admins whose token carries no orgId.
     */
    private static String adminOrg(Map<String, String> headers) {
        String roles = headers.getOrDefault("x-user-roles", "");
        if (!roles.contains("TENANT_ADMIN") && !roles.contains("SUPER_ADMIN") && !roles.contains("ROLE_ADMIN")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Agents are managed from the admin panel");
        }
        String orgId = headers.get("x-org-id");
        if (orgId == null || orgId.isBlank()) {
            orgId = headers.get("x-tenant-id");
        }
        if (orgId == null || orgId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No organization in request context");
        }
        return orgId;
    }
}
