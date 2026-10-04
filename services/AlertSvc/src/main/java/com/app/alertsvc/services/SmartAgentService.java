package com.app.alertsvc.services;

import com.app.alertsvc.Agent.SmartAgentCatalog;
import com.app.alertsvc.Agent.SmartAgentCatalog.Definition;
import com.app.alertsvc.dto.AgentRunDTO;
import com.app.alertsvc.dto.SmartAgentDTO;
import com.app.alertsvc.entity.AgentRun;
import com.app.alertsvc.entity.SmartAgentSetting;
import com.app.alertsvc.repositories.AgentRunRepository;
import com.app.alertsvc.repositories.SmartAgentSettingRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SmartAgentService {

    public static final String COMMANDS_TOPIC = "agent-commands";
    private static final int STATS_DAYS = 30;

    private final SmartAgentSettingRepository settingRepository;
    private final AgentRunRepository runRepository;
    private final AgentPauseRegistry pauseRegistry;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    /** Re-publish pause flags on startup in case Redis was flushed */
    @EventListener(ApplicationReadyEvent.class)
    public void syncPauseFlags() {
        try {
            settingRepository.findByEnabledFalse()
                    .forEach(s -> pauseRegistry.setPaused(s.getAgentKey(), s.getOrgId(), true));
        } catch (Exception e) {
            log.warn("Could not sync agent pause flags to Redis: {}", e.getMessage());
        }
    }

    public List<SmartAgentDTO> list(String orgId) {
        Map<String, Boolean> enabled = settingRepository.findByOrgId(orgId).stream()
                .collect(Collectors.toMap(SmartAgentSetting::getAgentKey, SmartAgentSetting::getEnabled));
        Map<String, Object[]> stats = runRepository.statsForOrgSince(orgId, LocalDateTime.now().minusDays(STATS_DAYS)).stream()
                .collect(Collectors.toMap(row -> (String) row[0], Function.identity()));

        return SmartAgentCatalog.all().stream().map(def -> {
            Object[] row = stats.get(def.key());
            long total = row != null ? ((Number) row[1]).longValue() : 0;
            long success = row != null && row[2] != null ? ((Number) row[2]).longValue() : 0;
            AgentRun last = total > 0
                    ? runRepository.findRecentForOrgAndAgent(orgId, def.key(), PageRequest.of(0, 1)).stream().findFirst().orElse(null)
                    : null;

            return SmartAgentDTO.builder()
                    .key(def.key())
                    .name(def.name())
                    .category(def.category())
                    .description(def.description())
                    .hostService(def.hostService())
                    .triggerType(def.triggerType())
                    .schedule(def.schedule())
                    .listensTo(def.listensTo())
                    .produces(def.produces())
                    .config(def.config())
                    .permissions(def.permissions())
                    .available(def.available())
                    .runnable(def.runnable())
                    .enabled(def.available() && enabled.getOrDefault(def.key(), true))
                    .runs30d(total)
                    .successRate(total > 0 ? Math.round(success * 1000.0 / total) / 10.0 : null)
                    .lastRunAt(last != null ? last.getStartedAt() : null)
                    .lastStatus(last != null ? last.getStatus() : null)
                    .lastMessage(last != null ? last.getMessage() : null)
                    .build();
        }).toList();
    }

    public void setEnabled(String orgId, String agentKey, boolean enabled) {
        Definition def = require(agentKey);
        if (!def.available()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, def.name() + " is not implemented yet");
        }
        SmartAgentSetting setting = settingRepository.findByOrgIdAndAgentKey(orgId, agentKey)
                .orElseGet(() -> SmartAgentSetting.builder().orgId(orgId).agentKey(agentKey).build());
        setting.setEnabled(enabled);
        settingRepository.save(setting);
        pauseRegistry.setPaused(agentKey, orgId, !enabled);
        log.info("Org {} {} smart agent {}", orgId, enabled ? "resumed" : "paused", agentKey);
    }

    public void runNow(String orgId, String agentKey) {
        Definition def = require(agentKey);
        if (!def.runnable()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, def.name() + " is event-driven and cannot be run on demand");
        }
        boolean enabled = settingRepository.findByOrgIdAndAgentKey(orgId, agentKey).map(SmartAgentSetting::getEnabled).orElse(true);
        if (!enabled) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, def.name() + " is paused — resume it first");
        }
        Map<String, Object> command = new HashMap<>();
        command.put("agentKey", agentKey);
        command.put("orgId", orgId);
        command.put("command", "RUN_NOW");
        command.put("requestedAt", System.currentTimeMillis());
        kafkaTemplate.send(COMMANDS_TOPIC, agentKey, command);
        log.info("Org {} requested an on-demand run of {}", orgId, agentKey);
    }

    public List<AgentRunDTO> runs(String orgId, String agentKey, int limit) {
        PageRequest page = PageRequest.of(0, Math.min(Math.max(limit, 1), 200));
        List<AgentRun> runs = agentKey == null || agentKey.isBlank()
                ? runRepository.findRecentForOrg(orgId, page)
                : runRepository.findRecentForOrgAndAgent(orgId, require(agentKey).key(), page);
        return runs.stream().map(this::toDTO).toList();
    }

    public void record(AgentRun run) {
        runRepository.save(run);
    }

    private AgentRunDTO toDTO(AgentRun run) {
        return AgentRunDTO.builder()
                .id(run.getId())
                .agentKey(run.getAgentKey())
                .agentName(SmartAgentCatalog.find(run.getAgentKey()).map(Definition::name).orElse(run.getAgentKey()))
                .tenantId(run.getTenantId())
                .triggerType(run.getTriggerType())
                .status(run.getStatus())
                .itemsProcessed(run.getItemsProcessed())
                .actionsTaken(run.getActionsTaken())
                .message(run.getMessage())
                .durationMs(run.getDurationMs())
                .startedAt(run.getStartedAt())
                .build();
    }

    private static Definition require(String agentKey) {
        return SmartAgentCatalog.find(agentKey)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown agent: " + agentKey));
    }
}
