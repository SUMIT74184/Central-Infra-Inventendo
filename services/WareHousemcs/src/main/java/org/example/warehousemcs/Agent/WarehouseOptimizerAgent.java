package org.example.warehousemcs.Agent;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.warehousemcs.model.Warehouse;
import org.example.warehousemcs.repository.WarehouseRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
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

    private final WarehouseRepository warehouseRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${agent.warehouse-optimizer.over-utilized-pct:0.90}")
    private double overUtilizedPct;

    @Value("${agent.warehouse-optimizer.under-utilized-pct:0.30}")
    private double underUtilizedPct;

    @Value("${agent.warehouse-optimizer.min-transfer-qty:50}")
    private int minTransferQty;

    @Scheduled(cron = "${agent.warehouse-optimizer.cron:0 0 2 * * *}")
    public void executeOptimization() {
        log.info("Running Warehouse Optimizer Agent...");

        try {
            List<String> tenants = warehouseRepository.findDistinctTenantIds();
            if (tenants == null || tenants.isEmpty()) {
                return;
            }

            for (String tenantId : tenants) {
                List<Warehouse> warehouses = warehouseRepository.findByTenantIdAndActive(tenantId, true);
                if (warehouses.size() < 2) continue; // Need at least 2 warehouses to balance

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
                            log.info("Suggest transfer: {} units from {} to {}", transferQty, source.getWarehouseCode(), destination.getWarehouseCode());
                            
                            // Adjust in memory to prevent suggesting the same excess again
                            source.setCurrentUtilization(source.getCurrentUtilization() - transferQty);
                            destination.setCurrentUtilization(destination.getCurrentUtilization() + transferQty);
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.error("Failed to run warehouse optimizer", e);
        }
        
        log.info("Warehouse Optimizer Agent run completed.");
    }
}
