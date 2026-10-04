package com.app.alertsvc.services;

import com.app.alertsvc.dto.*;
import com.app.alertsvc.dto.WorkflowTestResult.CheckResult;
import com.app.alertsvc.engine.ConditionEvaluator;
import com.app.alertsvc.engine.RuleEngineService;
import com.app.alertsvc.engine.RuleEngineService.Condition;
import com.app.alertsvc.entity.WorkflowAction;
import com.app.alertsvc.entity.WorkflowAgent;
import com.app.alertsvc.entity.WorkflowCondition;
import com.app.alertsvc.entity.WorkflowRun;
import com.app.alertsvc.repositories.WorkflowAgentRepository;
import com.app.alertsvc.repositories.WorkflowRunRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkflowService {

    public static final Set<String> ACTION_TYPES = Set.of(
            "CREATE_ALERT", "SEND_EMAIL", "CREATE_TRANSFER_SUGGESTION", "CREATE_REORDER_SUGGESTION");
    private static final Set<String> SCOPE_KEYS = Set.of("warehouseId", "category", "sku");
    private static final int STATS_DAYS = 30;

    private final WorkflowAgentRepository agentRepository;
    private final WorkflowRunRepository runRepository;
    private final RuleEngineService ruleEngine;
    private final ObjectMapper objectMapper;

    public List<WorkflowDTO> list(String orgId) {
        Map<Long, Object[]> stats = runRepository.statsForOrgSince(orgId, LocalDateTime.now().minusDays(STATS_DAYS)).stream()
                .collect(Collectors.toMap(row -> (Long) row[0], Function.identity()));
        return agentRepository.findByOrgIdOrderByCreatedAtDesc(orgId).stream()
                .map(wf -> toDTO(wf, stats.get(wf.getId())))
                .toList();
    }

    public WorkflowDTO get(String orgId, Long id) {
        return toDTO(require(orgId, id), null);
    }

    @Transactional
    public WorkflowDTO create(String orgId, WorkflowRequest request) {
        validate(orgId, request);
        WorkflowAgent workflow = WorkflowAgent.builder().orgId(orgId).build();
        apply(workflow, request);
        WorkflowAgent saved = agentRepository.save(workflow);
        log.info("Org {} created workflow {} ({})", orgId, saved.getId(), saved.getName());
        return toDTO(saved, null);
    }

    @Transactional
    public WorkflowDTO update(String orgId, Long id, WorkflowRequest request) {
        validate(orgId, request);
        WorkflowAgent workflow = require(orgId, id);
        apply(workflow, request);
        return toDTO(agentRepository.save(workflow), null);
    }

    @Transactional
    public WorkflowDTO setEnabled(String orgId, Long id, boolean enabled) {
        WorkflowAgent workflow = require(orgId, id);
        workflow.setEnabled(enabled);
        return toDTO(agentRepository.save(workflow), null);
    }

    @Transactional
    public void delete(String orgId, Long id) {
        WorkflowAgent workflow = require(orgId, id);
        runRepository.deleteByWorkflowId(workflow.getId());
        agentRepository.delete(workflow);
        log.info("Org {} deleted workflow {}", orgId, id);
    }

    public List<WorkflowRunDTO> runs(String orgId, Long id, int limit) {
        WorkflowAgent workflow = require(orgId, id);
        return runRepository.findByWorkflowIdOrderByExecutedAtDesc(id, PageRequest.of(0, clamp(limit))).stream()
                .map(run -> toRunDTO(run, workflow.getName()))
                .toList();
    }

    /** Matched runs across all workflows of the org, newest first */
    public List<WorkflowRunDTO> recentMatches(String orgId, int limit) {
        Map<Long, String> names = agentRepository.findByOrgIdOrderByCreatedAtDesc(orgId).stream()
                .collect(Collectors.toMap(WorkflowAgent::getId, WorkflowAgent::getName));
        return runRepository.findByOrgIdAndMatchedTrueOrderByExecutedAtDesc(orgId, PageRequest.of(0, clamp(limit))).stream()
                .map(run -> toRunDTO(run, names.getOrDefault(run.getWorkflowId(), "Deleted workflow")))
                .toList();
    }

    public WorkflowTestResult test(String orgId, WorkflowTestRequest request) {
        validate(orgId, request.getWorkflow());
        WorkflowRequest wf = request.getWorkflow();
        List<CheckResult> checks = ruleEngine.evaluate(cleanScope(wf.getScope()), toConditions(wf.getConditions()), request.getPayload());
        boolean scopeMatched = checks.stream().filter(c -> "SCOPE".equals(c.getKind())).allMatch(CheckResult::isPassed);
        boolean matched = checks.stream().allMatch(CheckResult::isPassed);
        return WorkflowTestResult.builder()
                .matched(matched)
                .scopeMatched(scopeMatched)
                .checks(checks)
                .actionsToRun(matched ? wf.getActions().stream().map(WorkflowActionDTO::getType).toList() : List.of())
                .build();
    }

    private void validate(String orgId, WorkflowRequest request) {
        if (request.getTenantId() != null && !request.getTenantId().isBlank()
                && !RuleEngineService.belongsToOrg(request.getTenantId(), orgId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tenant " + request.getTenantId() + " does not belong to your organization");
        }
        for (WorkflowConditionDTO c : request.getConditions()) {
            if (!ConditionEvaluator.OPERATORS.contains(c.getOperator().toUpperCase())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported operator: " + c.getOperator());
            }
        }
        for (WorkflowActionDTO a : request.getActions()) {
            if (!ACTION_TYPES.contains(a.getType())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported action: " + a.getType());
            }
            Object recipient = a.getParameters() != null ? a.getParameters().get("recipient") : null;
            if ("SEND_EMAIL".equals(a.getType()) && (recipient == null || !recipient.toString().contains("@"))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Send Email needs a valid recipient address");
            }
        }
    }

    private void apply(WorkflowAgent workflow, WorkflowRequest request) {
        workflow.setName(request.getName().trim());
        workflow.setDescription(request.getDescription());
        workflow.setTriggerType(request.getTrigger());
        workflow.setTenantId(request.getTenantId() == null || request.getTenantId().isBlank() ? null : request.getTenantId());
        workflow.setPriority(request.getPriority() != null ? request.getPriority() : 5);
        workflow.setEnabled(request.getEnabled() == null || request.getEnabled());
        Map<String, String> scope = cleanScope(request.getScope());
        workflow.setScopeJson(scope.isEmpty() ? null : writeJson(scope));

        workflow.getConditions().clear();
        for (WorkflowConditionDTO c : request.getConditions()) {
            workflow.getConditions().add(WorkflowCondition.builder()
                    .workflow(workflow)
                    .fieldName(c.getField())
                    .operator(c.getOperator().toUpperCase())
                    .expectedValue(String.valueOf(c.getValue()))
                    .build());
        }
        workflow.getActions().clear();
        for (WorkflowActionDTO a : request.getActions()) {
            workflow.getActions().add(WorkflowAction.builder()
                    .workflow(workflow)
                    .actionType(a.getType())
                    .parametersJson(writeJson(a.getParameters() != null ? a.getParameters() : Map.of()))
                    .build());
        }
    }

    private WorkflowDTO toDTO(WorkflowAgent wf, Object[] stats) {
        return WorkflowDTO.builder()
                .id(wf.getId())
                .name(wf.getName())
                .description(wf.getDescription())
                .trigger(wf.getTriggerType())
                .tenantId(wf.getTenantId())
                .scope(ruleEngine.scopeOf(wf))
                .conditions(wf.getConditions().stream()
                        .map(c -> WorkflowConditionDTO.builder()
                                .field(c.getFieldName())
                                .operator(c.getOperator())
                                .value(c.getExpectedValue())
                                .build())
                        .toList())
                .actions(wf.getActions().stream()
                        .map(a -> WorkflowActionDTO.builder()
                                .type(a.getActionType())
                                .parameters(readJson(a.getParametersJson()))
                                .build())
                        .toList())
                .priority(wf.getPriority())
                .enabled(Boolean.TRUE.equals(wf.getEnabled()))
                .createdAt(wf.getCreatedAt())
                .updatedAt(wf.getUpdatedAt())
                .evaluations30d(stats != null ? ((Number) stats[1]).longValue() : 0)
                .matches30d(stats != null && stats[2] != null ? ((Number) stats[2]).longValue() : 0)
                .failures30d(stats != null && stats[3] != null ? ((Number) stats[3]).longValue() : 0)
                .lastMatchedAt(stats != null ? (LocalDateTime) stats[4] : null)
                .build();
    }

    private static WorkflowRunDTO toRunDTO(WorkflowRun run, String workflowName) {
        return WorkflowRunDTO.builder()
                .id(run.getId())
                .workflowId(run.getWorkflowId())
                .workflowName(workflowName)
                .tenantId(run.getTenantId())
                .eventId(run.getEventId())
                .matched(Boolean.TRUE.equals(run.getMatched()))
                .status(run.getStatus())
                .actionsExecuted(run.getActionsExecuted())
                .errorMessage(run.getErrorMessage())
                .executionDurationMs(run.getExecutionDurationMs())
                .executedAt(run.getExecutedAt())
                .build();
    }

    private WorkflowAgent require(String orgId, Long id) {
        return agentRepository.findByIdAndOrgId(id, orgId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow not found"));
    }

    private static List<Condition> toConditions(List<WorkflowConditionDTO> conditions) {
        return conditions.stream()
                .map(c -> new Condition(c.getField(), c.getOperator().toUpperCase(), String.valueOf(c.getValue())))
                .toList();
    }

    private static Map<String, String> cleanScope(Map<String, String> scope) {
        Map<String, String> clean = new LinkedHashMap<>();
        if (scope != null) {
            scope.forEach((k, v) -> {
                if (SCOPE_KEYS.contains(k) && v != null && !v.isBlank()) {
                    clean.put(k, v.trim());
                }
            });
        }
        return clean;
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid parameters");
        }
    }

    private Map<String, Object> readJson(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }

    private static int clamp(int limit) {
        return Math.min(Math.max(limit, 1), 200);
    }
}
