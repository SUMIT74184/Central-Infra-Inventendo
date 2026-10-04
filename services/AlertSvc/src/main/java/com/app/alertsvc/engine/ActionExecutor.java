package com.app.alertsvc.engine;

import com.app.alertsvc.entity.Alert;
import com.app.alertsvc.entity.WorkflowAction;
import com.app.alertsvc.entity.WorkflowAgent;
import com.app.alertsvc.services.AlertService;
import com.app.alertsvc.services.EmailService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Dispatches the actions of a matched workflow (agent.md Part II §5C).
 * Messages it publishes are tagged with {@link #SOURCE_KEY} so the engine never re-processes its own output.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ActionExecutor {

    public static final String SOURCE_KEY = "_source";
    public static final String SOURCE_VALUE = "WORKFLOW_ENGINE";
    private static final Pattern PLACEHOLDER = Pattern.compile("\\{([a-zA-Z0-9_]+)}");

    private final AlertService alertService;
    private final EmailService emailService;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectMapper objectMapper;

    public void execute(WorkflowAgent workflow, WorkflowAction action, String tenantId, Map<String, Object> event) throws Exception {
        Map<String, Object> params = objectMapper.readValue(action.getParametersJson(), new TypeReference<>() {});
        log.info("Workflow {} executing {} for tenant {}", workflow.getId(), action.getActionType(), tenantId);

        switch (action.getActionType()) {
            case "CREATE_ALERT" -> createAlert(workflow, tenantId, params, event);
            case "SEND_EMAIL" -> emailService.sendWorkflowEmail(tenantId,
                    String.valueOf(params.get("recipient")),
                    render(String.valueOf(params.getOrDefault("subject", "Workflow triggered: " + workflow.getName())), event),
                    render(String.valueOf(params.getOrDefault("body",
                            "Your workflow automation \"" + workflow.getName() + "\" matched an event.\n" + event)), event));
            case "CREATE_TRANSFER_SUGGESTION" -> publishTransferSuggestion(workflow, tenantId, params, event);
            case "CREATE_REORDER_SUGGESTION" -> publishReorderSuggestion(workflow, tenantId, params, event);
            default -> throw new IllegalArgumentException("Unknown action type: " + action.getActionType());
        }
    }

    private void createAlert(WorkflowAgent workflow, String tenantId, Map<String, Object> params, Map<String, Object> event) throws Exception {
        Map<String, Object> metadata = new HashMap<>();
        metadata.put("workflowId", workflow.getId());
        metadata.put("trigger", workflow.getTriggerType());
        metadata.put("sku", event.get("sku"));

        Alert alert = Alert.builder()
                .tenantId(tenantId)
                .alertType(Alert.AlertType.THRESHOLD_BREACH)
                .severity(toSeverity(String.valueOf(params.getOrDefault("severity", "WARNING"))))
                .sourceService("WORKFLOW_ENGINE")
                .sourceId("WF-" + workflow.getId())
                .title(render(String.valueOf(params.getOrDefault("title", workflow.getName())), event))
                .message(render(String.valueOf(params.getOrDefault("message",
                        "Workflow \"" + workflow.getName() + "\" matched on " + workflow.getTriggerType())), event))
                .metadata(objectMapper.writeValueAsString(metadata))
                .status(Alert.AlertStatus.PENDING)
                .build();
        alertService.createAlert(alert);
    }

    private void publishTransferSuggestion(WorkflowAgent workflow, String tenantId, Map<String, Object> params, Map<String, Object> event) {
        Map<String, Object> suggestion = new HashMap<>();
        suggestion.put("eventType", "TRANSFER_SUGGESTION");
        suggestion.put("tenantId", tenantId);
        suggestion.put("sku", event.get("sku"));
        suggestion.put("source", event.get("warehouseId"));
        suggestion.put("destination", params.get("toWarehouseId"));
        suggestion.put("suggestedQty", toInt(params.get("quantity"), 50));
        suggestion.put("reason", "Workflow: " + workflow.getName());
        suggestion.put(SOURCE_KEY, SOURCE_VALUE);
        kafkaTemplate.send("warehouse-events", tenantId, suggestion);
    }

    private void publishReorderSuggestion(WorkflowAgent workflow, String tenantId, Map<String, Object> params, Map<String, Object> event) {
        int base;
        if (event.get("suggestedQty") != null) {
            base = toInt(event.get("suggestedQty"), 0);
        } else if (event.get("maxStockLevel") != null && event.get("quantity") != null) {
            base = Math.max(toInt(event.get("maxStockLevel"), 0) - toInt(event.get("quantity"), 0), 0);
        } else {
            base = toInt(params.get("suggestedQty"), 100);
        }
        int increasePct = toInt(params.get("increasePercentage"), 0);
        int suggestedQty = (int) Math.ceil(base * (1 + increasePct / 100.0));

        Map<String, Object> suggestion = new HashMap<>();
        suggestion.put("tenantId", tenantId);
        suggestion.put("sku", event.get("sku"));
        suggestion.put("warehouseId", event.get("warehouseId"));
        suggestion.put("quantity", event.get("quantity"));
        suggestion.put("reorderLevel", event.get("reorderLevel"));
        suggestion.put("suggestedQty", suggestedQty);
        suggestion.put("reason", "Workflow: " + workflow.getName());
        suggestion.put(SOURCE_KEY, SOURCE_VALUE);
        kafkaTemplate.send("low-stock-alert", String.valueOf(event.get("sku")), suggestion);
    }

    /** Replaces {field} placeholders with values from the triggering event */
    static String render(String template, Map<String, Object> event) {
        Matcher m = PLACEHOLDER.matcher(template);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            Object value = event.get(m.group(1));
            m.appendReplacement(sb, Matcher.quoteReplacement(value != null ? value.toString() : m.group(0)));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    private static Alert.Severity toSeverity(String severity) {
        return switch (severity.toUpperCase()) {
            case "CRITICAL" -> Alert.Severity.CRITICAL;
            case "HIGH" -> Alert.Severity.HIGH;
            case "INFO", "LOW" -> Alert.Severity.LOW;
            default -> Alert.Severity.MEDIUM;
        };
    }

    private static int toInt(Object value, int fallback) {
        if (value instanceof Number n) return n.intValue();
        try {
            return value != null ? (int) Double.parseDouble(value.toString()) : fallback;
        } catch (NumberFormatException e) {
            return fallback;
        }
    }
}
