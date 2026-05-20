package com.app.alertsvc.Agent;

import com.app.alertsvc.entity.Alert;
import com.app.alertsvc.services.AlertService;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.TimeUnit;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "agent.anomaly-detector.enabled", havingValue = "true", matchIfMissing = true)
public class AnomalyDetectorAgent {

    private final AlertService alertService;
    private final RedisTemplate<String, Object> redisTemplate;
    private final ObjectMapper objectMapper;

    @Value("${agent.anomaly-detector.large-change-pct:50}")
    private double largeChangePctThreshold;

    @Value("${agent.anomaly-detector.large-change-abs:100}")
    private int largeChangeAbsThreshold;

    private static final String SNAPSHOT_PREFIX = "inventory-snapshot:";

    @KafkaListener(topics = "inventory-updated", groupId = "anomaly-detector-agent")
    public void detectAnomalies(String message) {
        try {
            Map<String, Object> event = objectMapper.readValue(message, Map.class);
            String sku = (String) event.get("sku");
            String tenantId = (String) event.get("tenantId");
            
            if (sku == null || !event.containsKey("quantity")) {
                return;
            }
            
            int currentQty = (Integer) event.get("quantity");
            String cacheKey = SNAPSHOT_PREFIX + sku;

            Object previousObj = redisTemplate.opsForValue().get(cacheKey);

            if (previousObj != null) {
                int previousQty = (Integer) previousObj;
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
                log.error("CRITICAL: Negative stock detected for SKU {}: {}", sku, currentQty);
            }

            // Update snapshot for next comparison (TTL 7 days)
            redisTemplate.opsForValue().set(cacheKey, currentQty, 7, TimeUnit.DAYS);
            
        } catch (Exception e) {
            log.error("Failed to process inventory-updated event for anomaly detection", e);
        }
    }
}
