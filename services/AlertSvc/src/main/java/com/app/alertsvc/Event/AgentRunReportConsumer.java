package com.app.alertsvc.Event;

import com.app.alertsvc.entity.AgentRun;
import com.app.alertsvc.services.SmartAgentService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;

/** Records Smart Automation runs reported by the host services on "agent-run-reports". */
@Component
@RequiredArgsConstructor
@Slf4j
public class AgentRunReportConsumer {

    private final SmartAgentService smartAgentService;

    @KafkaListener(topics = "agent-run-reports", groupId = "agent-run-recorder")
    public void consume(Map<String, Object> report) {
        try {
            Object startedAt = report.get("startedAt");
            smartAgentService.record(AgentRun.builder()
                    .agentKey(String.valueOf(report.get("agentKey")))
                    .tenantId(str(report.get("tenantId")))
                    .orgId(str(report.get("orgId")))
                    .triggerType(String.valueOf(report.getOrDefault("triggerType", "SCHEDULE")))
                    .status(String.valueOf(report.getOrDefault("status", "SUCCESS")))
                    .itemsProcessed(num(report.get("itemsProcessed")))
                    .actionsTaken(num(report.get("actionsTaken")))
                    .message(truncate(str(report.get("message"))))
                    .durationMs(report.get("durationMs") instanceof Number n ? n.longValue() : null)
                    .startedAt(startedAt instanceof Number n
                            ? LocalDateTime.ofInstant(Instant.ofEpochMilli(n.longValue()), ZoneId.systemDefault())
                            : LocalDateTime.now())
                    .build());
        } catch (Exception e) {
            log.error("Failed to record agent run report {}: {}", report, e.getMessage());
        }
    }

    private static String str(Object value) {
        return value != null ? value.toString() : null;
    }

    private static Integer num(Object value) {
        return value instanceof Number n ? n.intValue() : null;
    }

    private static String truncate(String value) {
        return value != null && value.length() > 1000 ? value.substring(0, 1000) : value;
    }
}
