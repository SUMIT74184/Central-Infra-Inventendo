package com.app.alertsvc.services;

import com.app.alertsvc.engine.RuleEngineService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.util.Set;

/**
 * Redis set "agent:paused:{agentKey}" holds the orgIds that paused a Smart Automation.
 * Host services read the same key before acting on a tenant's data.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AgentPauseRegistry {

    public static final String PAUSED_PREFIX = "agent:paused:";

    private final StringRedisTemplate redis;

    public void setPaused(String agentKey, String orgId, boolean paused) {
        if (paused) {
            redis.opsForSet().add(PAUSED_PREFIX + agentKey, orgId);
        } else {
            redis.opsForSet().remove(PAUSED_PREFIX + agentKey, orgId);
        }
    }

    public boolean isPausedForTenant(String agentKey, String tenantId) {
        try {
            Set<String> orgs = redis.opsForSet().members(PAUSED_PREFIX + agentKey);
            return orgs != null && orgs.stream().anyMatch(org -> RuleEngineService.belongsToOrg(tenantId, org));
        } catch (Exception e) {
            log.warn("Could not read pause flags for {}: {}", agentKey, e.getMessage());
            return false;
        }
    }
}
