package com.app.alertsvc.Agent;

import com.app.alertsvc.entity.Alert;
import com.app.alertsvc.entity.AgentRun;
import com.app.alertsvc.services.AgentPauseRegistry;
import com.app.alertsvc.services.AlertService;
import com.app.alertsvc.services.SmartAgentService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "agent.anomaly-detector.enabled", havingValue = "true", matchIfMissing = true)
public class AnomalyDetectorAgent {

    private final AlertService alertService;
    private final RedisTemplate<String, Object> redisTemplate;
    private final AgentPauseRegistry pauseRegistry;
    private final SmartAgentService smartAgentService;

    @Value("${agent.anomaly-detector.large-change-pct:50}")
    private double largeChangePctThreshold;

    @Value("${agent.anomaly-detector.large-change-abs:100}")
    private int largeChangeAbsThreshold;

    private static final String SNAPSHOT_PREFIX = "inventory-snapshot:";

    @KafkaListener(topics = "inventory-updated", groupId = "anomaly-detector-agent")
    public void detectAnomalies(Map<String, Object> event) {
        long startedAt = System.currentTimeMillis();
        String sku = (String) event.get("sku");
        String tenantId = (String) event.get("tenantId");

        if (sku == null || !(event.get("quantity") instanceof Number quantity)) {
            return;
        }
        if (tenantId != null && pauseRegistry.isPausedForTenant(SmartAgentCatalog.ANOMALY_DETECTOR, tenantId)) {
            return;
        }

        int alertsRaised = 0;
        try {
            int currentQty = quantity.intValue();
            String cacheKey = SNAPSHOT_PREFIX + tenantId + ":" + sku;

            Object previousObj = redisTemplate.opsForValue().get(cacheKey);

            if (previousObj instanceof Number previous) {
                int previousQty = previous.intValue();
                int delta = currentQty - previousQty;
                double deltaPct = (double) Math.abs(delta) / Math.max(previousQty, 1) * 100.0;

                if (deltaPct > largeChangePctThreshold && Math.abs(delta) > largeChangeAbsThreshold) {
                    Alert alert = Alert.builder()
                            .tenantId(tenantId != null ? tenantId : "UNKNOWN")
                            .alertType(Alert.AlertType.MOVEMENT_ANOMALY)
                            .severity(Alert.Severity.HIGH)
                            .title("Unusual inventory change detected")
                            .message(String.format("SKU %s changed by %d units (%.2f%%)", sku, delta, deltaPct))
                            .sourceService("ANOMALY_DETECTOR")
                            .sourceId(sku)
                            .status(Alert.AlertStatus.PENDING)
                            .build();

                    alertService.createAlert(alert);
                    alertsRaised++;
                    log.warn("Anomaly detected for SKU {}: {} units changed", sku, delta);
                }
            }

            if (currentQty < 0) {
                Alert alert = Alert.builder()
                        .tenantId(tenantId != null ? tenantId : "UNKNOWN")
                        .alertType(Alert.AlertType.SYSTEM_ERROR)
                        .severity(Alert.Severity.CRITICAL)
                        .title("Negative stock detected")
                        .message(String.format("SKU %s has negative quantity: %d", sku, currentQty))
                        .sourceService("ANOMALY_DETECTOR")
                        .sourceId(sku)
                        .status(Alert.AlertStatus.PENDING)
                        .build();

                alertService.createAlert(alert);
                alertsRaised++;
                log.error("CRITICAL: Negative stock detected for SKU {}: {}", sku, currentQty);
            }

            // Update snapshot for next comparison (TTL 7 days)
            redisTemplate.opsForValue().set(cacheKey, currentQty, 7, TimeUnit.DAYS);

            record(tenantId, "SUCCESS", alertsRaised, alertsRaised > 0
                    ? "Raised " + alertsRaised + " alert(s) for SKU " + sku
                    : "SKU " + sku + " within normal range", startedAt);
        } catch (Exception e) {
            log.error("Failed to process inventory-updated event for anomaly detection", e);
            record(tenantId, "FAILED", alertsRaised, e.getMessage(), startedAt);
        }
    }

    private void record(String tenantId, String status, int alertsRaised, String message, long startedAt) {
        try {
            smartAgentService.record(AgentRun.builder()
                    .agentKey(SmartAgentCatalog.ANOMALY_DETECTOR)
                    .tenantId(tenantId)
                    .triggerType("EVENT")
                    .status(status)
                    .itemsProcessed(1)
                    .actionsTaken(alertsRaised)
                    .message(message)
                    .durationMs(System.currentTimeMillis() - startedAt)
                    .startedAt(LocalDateTime.now())
                    .build());
        } catch (Exception e) {
            log.warn("Could not record anomaly detector run: {}", e.getMessage());
        }
    }
}
