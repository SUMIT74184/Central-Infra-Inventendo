package com.app.alertsvc.engine;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Feeds the four supported workflow triggers into the rule engine, adding derived fields
 * (deltaQuantity, itemCount, totalQuantity) that workflow conditions can reference.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WorkflowEventListener {

    private static final String GROUP = "workflow-engine";
    private static final String SNAPSHOT_PREFIX = "workflow-snapshot:";

    private final RuleEngineService ruleEngine;
    private final StringRedisTemplate redis;

    @KafkaListener(topics = "inventory-updated", groupId = GROUP)
    public void onInventoryUpdated(Map<String, Object> event) {
        dispatch("inventory-updated", withInventoryDelta(event));
    }

    @KafkaListener(topics = "order-created", groupId = GROUP)
    public void onOrderCreated(Map<String, Object> event) {
        Map<String, Object> payload = new HashMap<>(event);
        if (event.get("items") instanceof List<?> items) {
            int totalQuantity = 0;
            for (Object item : items) {
                if (item instanceof Map<?, ?> m && m.get("quantity") instanceof Number q) {
                    totalQuantity += q.intValue();
                }
            }
            payload.put("itemCount", items.size());
            payload.put("totalQuantity", totalQuantity);
        }
        dispatch("order-created", payload);
    }

    @KafkaListener(topics = "low-stock-alert", groupId = GROUP)
    public void onLowStockAlert(Map<String, Object> event) {
        dispatch("low-stock-alert", event);
    }

    @KafkaListener(topics = "stock-moved", groupId = GROUP)
    public void onStockMoved(Map<String, Object> event) {
        dispatch("stock-moved", event);
    }

    private void dispatch(String trigger, Map<String, Object> payload) {
        try {
            ruleEngine.processEvent(trigger, payload);
        } catch (Exception e) {
            log.error("Workflow engine failed to process {} event: {}", trigger, e.getMessage(), e);
        }
    }

    /** deltaQuantity = quantity now minus the last quantity seen for the same tenant + SKU */
    private Map<String, Object> withInventoryDelta(Map<String, Object> event) {
        Map<String, Object> payload = new HashMap<>(event);
        Object sku = event.get("sku");
        Object tenantId = event.get("tenantId");
        if (sku == null || tenantId == null || !(event.get("quantity") instanceof Number qty)) {
            return payload;
        }
        String key = SNAPSHOT_PREFIX + tenantId + ":" + sku;
        try {
            String previous = redis.opsForValue().get(key);
            if (previous != null) {
                payload.put("deltaQuantity", qty.intValue() - Integer.parseInt(previous));
            }
            redis.opsForValue().set(key, String.valueOf(qty.intValue()), 30, TimeUnit.DAYS);
        } catch (Exception e) {
            log.warn("Could not compute deltaQuantity for {}: {}", key, e.getMessage());
        }
        return payload;
    }
}
