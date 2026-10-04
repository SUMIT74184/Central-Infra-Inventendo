package com.app.alertsvc.repositories;

import com.app.alertsvc.entity.SmartAgentSetting;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface SmartAgentSettingRepository extends JpaRepository<SmartAgentSetting, Long> {
    List<SmartAgentSetting> findByOrgId(String orgId);
    Optional<SmartAgentSetting> findByOrgIdAndAgentKey(String orgId, String agentKey);
    List<SmartAgentSetting> findByEnabledFalse();
}
