package org.example.warehousemcs.Agent;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.example.warehousemcs.model.Warehouse;
import org.example.warehousemcs.repository.WarehouseRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "agent.warehouse-optimizer.enabled", havingValue = "true", matchIfMissing = true)
public class WarehouseOptimizerAgent {

    static final String AGENT_KEY = "warehouse-optimizer";

    private final WarehouseRepository warehouseRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final AgentRuntime agentRuntime;

    @Value("${agent.warehouse-optimizer.over-utilized-pct:0.90}")
    private double overUtilizedPct;

    @Value("${agent.warehouse-optimizer.under-utilized-pct:0.30}")
    private double underUtilizedPct;

    @Value("${agent.warehouse-optimizer.min-transfer-qty:50}")
    private int minTransferQty;

    @Scheduled(cron = "${agent.warehouse-optimizer.cron:0 0 2 * * *}")
    public void executeOptimization() {
        run(null, "SCHEDULE");
    }

    @KafkaListener(topics = AgentRuntime.COMMANDS_TOPIC, groupId = "warehouse-optimizer-agent-commands")
    public void onCommand(ConsumerRecord<String, Object> record) {
        agentRuntime.runNowRequest(AGENT_KEY, record.value()).ifPresent(orgId -> run(orgId, "MANUAL"));
    }

    /** @param orgId limit the run to one organization's tenants (manual runs), or null for all tenants */
    synchronized void run(String orgId, String triggerType) {
        log.info("Running Warehouse Optimizer Agent ({}{})...", triggerType, orgId != null ? ", org " + orgId : "");

        List<String> tenants;
        try {
            tenants = warehouseRepository.findDistinctTenantIds().stream()
                    .filter(t -> orgId == null || AgentRuntime.belongsToOrg(t, orgId))
                    .toList();
        } catch (Exception e) {
            log.error("Failed to load tenants for warehouse optimizer", e);
            agentRuntime.report(AGENT_KEY, null, orgId, triggerType, "FAILED", 0, 0, e.getMessage(), System.currentTimeMillis());
            return;
        }
        if (tenants.isEmpty()) {
            if (orgId != null) {
                agentRuntime.report(AGENT_KEY, null, orgId, triggerType, "SKIPPED", 0, 0,
                        "No warehouses found for this organization", System.currentTimeMillis());
            }
            return;
        }

        for (String tenantId : tenants) {
            if (agentRuntime.isPaused(AGENT_KEY, tenantId)) {
                continue;
            }
            long startedAt = System.currentTimeMillis();
            try {
                List<Warehouse> warehouses = warehouseRepository.findByTenantIdAndActive(tenantId, true);
                if (warehouses.size() < 2) {
                    agentRuntime.report(AGENT_KEY, tenantId, orgId, triggerType, "SKIPPED", warehouses.size(), 0,
                            "Needs at least 2 active warehouses to balance", startedAt);
                    continue;
                }
                int suggestions = optimizeTenant(tenantId, warehouses);
                agentRuntime.report(AGENT_KEY, tenantId, orgId, triggerType, "SUCCESS", warehouses.size(), suggestions,
                        warehouses.size() + " warehouse(s) analysed, " + suggestions + " transfer suggestion(s)", startedAt);
            } catch (Exception e) {
                log.error("Failed to run warehouse optimizer for tenant {}", tenantId, e);
                agentRuntime.report(AGENT_KEY, tenantId, orgId, triggerType, "FAILED", 0, 0, e.getMessage(), startedAt);
            }
        }

        log.info("Warehouse Optimizer Agent run completed.");
    }

    private int optimizeTenant(String tenantId, List<Warehouse> warehouses) {
        List<Warehouse> sources = new ArrayList<>();
        List<Warehouse> destinations = new ArrayList<>();

        for (Warehouse w : warehouses) {
            if (w.getCapacity() != null && w.getCapacity() > 0 && w.getCurrentUtilization() != null) {
                double utilizationPct = w.getCurrentUtilization() / w.getCapacity();

                if (utilizationPct > overUtilizedPct) {
                    sources.add(w);
                } else if (utilizationPct < underUtilizedPct) {
                    destinations.add(w);
                }
            }
        }

        int suggestions = 0;
        for (Warehouse source : sources) {
            for (Warehouse destination : destinations) {
                double excess = source.getCurrentUtilization() - (source.getCapacity() * overUtilizedPct);
                double available = (destination.getCapacity() * underUtilizedPct) - destination.getCurrentUtilization();

                int transferQty = (int) Math.min(excess, available);

                if (transferQty >= minTransferQty) {
                    Map<String, Object> event = new HashMap<>();
                    event.put("eventType", "OPTIMIZATION_SUGGESTION");
                    event.put("tenantId", tenantId);
                    event.put("source", source.getWarehouseCode());
                    event.put("destination", destination.getWarehouseCode());
                    event.put("suggestedQty", transferQty);

                    kafkaTemplate.send("warehouse-events", tenantId, event);
                    suggestions++;
                    log.info("Suggest transfer: {} units from {} to {}", transferQty, source.getWarehouseCode(), destination.getWarehouseCode());

                    // Adjust in memory to prevent suggesting the same excess again
                    source.setCurrentUtilization(source.getCurrentUtilization() - transferQty);
                    destination.setCurrentUtilization(destination.getCurrentUtilization() + transferQty);
                }
            }
        }
        return suggestions;
    }
}
