package com.example.microservice1.Agent;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Shared plumbing for Smart Automation agents, controlled from the admin panel via AlertSvc:
 * pause flags (Redis set "agent:paused:{agentKey}" of orgIds), run reports ("agent-run-reports")
 * and on-demand run commands ("agent-commands").
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class AgentRuntime {

    public static final String COMMANDS_TOPIC = "agent-commands";
    private static final String REPORTS_TOPIC = "agent-run-reports";
    private static final String PAUSED_PREFIX = "agent:paused:";
    private static final long COMMAND_MAX_AGE_MS = 10 * 60 * 1000;

    private final StringRedisTemplate redis;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectMapper objectMapper;

    /** Tenant codes are generated as "{orgCode}-{slug}" by the tenant service */
    public static boolean belongsToOrg(String tenantId, String orgId) {
        return tenantId != null && orgId != null && (tenantId.equals(orgId) || tenantId.startsWith(orgId + "-"));
    }

    public boolean isPaused(String agentKey, String tenantId) {
        try {
            Set<String> orgs = redis.opsForSet().members(PAUSED_PREFIX + agentKey);
            return orgs != null && orgs.stream().anyMatch(org -> belongsToOrg(tenantId, org));
        } catch (Exception e) {
            log.warn("Could not read pause flags for {}: {}", agentKey, e.getMessage());
            return false;
        }
    }

    public void report(String agentKey, String tenantId, String orgId, String triggerType, String status,
                       int itemsProcessed, int actionsTaken, String message, long startedAt) {
        try {
            Map<String, Object> report = new HashMap<>();
            report.put("agentKey", agentKey);
            report.put("tenantId", tenantId);
            report.put("orgId", orgId);
            report.put("triggerType", triggerType);
            report.put("status", status);
            report.put("itemsProcessed", itemsProcessed);
            report.put("actionsTaken", actionsTaken);
            report.put("message", message);
            report.put("startedAt", startedAt);
            report.put("durationMs", System.currentTimeMillis() - startedAt);
            kafkaTemplate.send(REPORTS_TOPIC, agentKey, report);
        } catch (Exception e) {
            log.warn("Could not report {} run: {}", agentKey, e.getMessage());
        }
    }

    /** Returns the requesting orgId when a fresh RUN_NOW command targets the given agent */
    public Optional<String> runNowRequest(String agentKey, Object commandValue) {
        Map<String, Object> command = toMap(commandValue);
        if (!agentKey.equals(command.get("agentKey")) || !"RUN_NOW".equals(command.get("command"))) {
            return Optional.empty();
        }
        if (command.get("requestedAt") instanceof Number requestedAt
                && System.currentTimeMillis() - requestedAt.longValue() > COMMAND_MAX_AGE_MS) {
            log.info("Ignoring stale {} run command", agentKey);
            return Optional.empty();
        }
        Object orgId = command.get("orgId");
        return orgId != null ? Optional.of(orgId.toString()) : Optional.empty();
    }

    /** Kafka values may arrive as a Map, a JSON string or a typed event object depending on the service's deserializer */
    public Map<String, Object> toMap(Object value) {
        try {
            if (value instanceof String json) {
                return objectMapper.readValue(json, new TypeReference<>() {});
            }
            return value != null ? objectMapper.convertValue(value, new TypeReference<>() {}) : Map.of();
        } catch (Exception e) {
            log.warn("Unreadable Kafka payload: {}", e.getMessage());
            return Map.of();
        }
    }
}
