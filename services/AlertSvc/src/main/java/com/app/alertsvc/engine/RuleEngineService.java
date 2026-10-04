package com.app.alertsvc.engine;

import com.app.alertsvc.dto.WorkflowTestResult.CheckResult;
import com.app.alertsvc.entity.WorkflowAction;
import com.app.alertsvc.entity.WorkflowAgent;
import com.app.alertsvc.entity.WorkflowRun;
import com.app.alertsvc.repositories.WorkflowAgentRepository;
import com.app.alertsvc.repositories.WorkflowRunRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Core orchestrator (agent.md Part II §5D): matches an incoming event against the enabled
 * workflows of the event's tenant, executes the actions of matching ones and logs every evaluation.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RuleEngineService {

    /** A condition independent of its storage form (entity or request DTO) */
    public record Condition(String field, String operator, String expected) {
    }

    private final WorkflowAgentRepository agentRepository;
    private final WorkflowRunRepository runRepository;
    private final ConditionEvaluator conditionEvaluator;
    private final ActionExecutor actionExecutor;
    private final ObjectMapper objectMapper;

    public void processEvent(String trigger, Map<String, Object> payload) {
        Object tenantObj = payload.get("tenantId");
        if (tenantObj == null || ActionExecutor.SOURCE_VALUE.equals(payload.get(ActionExecutor.SOURCE_KEY))) {
            return;
        }
        String tenantId = tenantObj.toString();

        List<WorkflowAgent> rules = agentRepository.findByTriggerTypeAndEnabledTrue(trigger).stream()
                .filter(rule -> appliesToTenant(rule, tenantId))
                .sorted(Comparator.comparing(WorkflowAgent::getPriority, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
        if (rules.isEmpty()) {
            return;
        }

        String eventId = eventId(payload);
        log.debug("Evaluating {} workflow(s) for tenant {} on {}", rules.size(), tenantId, trigger);

        for (WorkflowAgent rule : rules) {
            long start = System.currentTimeMillis();
            WorkflowRun run = WorkflowRun.builder()
                    .workflowId(rule.getId())
                    .orgId(rule.getOrgId())
                    .tenantId(tenantId)
                    .eventId(eventId)
                    .matched(false)
                    .actionsExecuted(0)
                    .executedAt(LocalDateTime.now())
                    .build();
            try {
                boolean matched = evaluate(scopeOf(rule), conditionsOf(rule), payload).stream().allMatch(CheckResult::isPassed);
                run.setMatched(matched);
                if (matched) {
                    for (WorkflowAction action : rule.getActions()) {
                        actionExecutor.execute(rule, action, tenantId, payload);
                        run.setActionsExecuted(run.getActionsExecuted() + 1);
                    }
                    run.setStatus("SUCCESS");
                } else {
                    run.setStatus("SKIPPED");
                }
            } catch (Exception e) {
                log.error("Workflow {} failed on event {}: {}", rule.getId(), eventId, e.getMessage());
                run.setStatus("FAILED");
                run.setErrorMessage(e.getMessage());
            } finally {
                run.setExecutionDurationMs((int) (System.currentTimeMillis() - start));
                runRepository.save(run);
            }
        }
    }

    /** Scope entries are implicit EQUALS checks; all checks must pass for the workflow to match */
    public List<CheckResult> evaluate(Map<String, String> scope, List<Condition> conditions, Map<String, Object> payload) {
        List<CheckResult> checks = new ArrayList<>();
        if (scope != null) {
            scope.forEach((field, value) -> {
                if (value != null && !value.isBlank()) {
                    checks.add(conditionEvaluator.check("SCOPE", field, "EQUALS", value, payload));
                }
            });
        }
        for (Condition c : conditions) {
            checks.add(conditionEvaluator.check("CONDITION", c.field(), c.operator(), c.expected(), payload));
        }
        return checks;
    }

    public static boolean appliesToTenant(WorkflowAgent rule, String tenantId) {
        if (rule.getTenantId() != null && !rule.getTenantId().isBlank()) {
            return rule.getTenantId().equals(tenantId);
        }
        return belongsToOrg(tenantId, rule.getOrgId());
    }

    /** Tenant codes are generated as "{orgCode}-{slug}" by the tenant service */
    public static boolean belongsToOrg(String tenantId, String orgId) {
        return tenantId != null && orgId != null && (tenantId.equals(orgId) || tenantId.startsWith(orgId + "-"));
    }

    public Map<String, String> scopeOf(WorkflowAgent rule) {
        if (rule.getScopeJson() == null || rule.getScopeJson().isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(rule.getScopeJson(), new TypeReference<>() {});
        } catch (Exception e) {
            log.warn("Invalid scope JSON on workflow {}", rule.getId());
            return Map.of();
        }
    }

    private List<Condition> conditionsOf(WorkflowAgent rule) {
        return rule.getConditions().stream()
                .map(c -> new Condition(c.getFieldName(), c.getOperator(), c.getExpectedValue()))
                .toList();
    }

    private static String eventId(Map<String, Object> payload) {
        for (String key : List.of("eventId", "orderNumber", "referenceNumber")) {
            if (payload.get(key) != null) {
                return payload.get(key).toString();
            }
        }
        Object sku = payload.get("sku");
        return (sku != null ? sku + "@" : "") + System.currentTimeMillis();
    }
}
