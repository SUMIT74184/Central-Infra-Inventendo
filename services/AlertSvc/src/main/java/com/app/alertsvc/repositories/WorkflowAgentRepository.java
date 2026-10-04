package com.app.alertsvc.repositories;

import com.app.alertsvc.entity.WorkflowAgent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface WorkflowAgentRepository extends JpaRepository<WorkflowAgent, Long> {
    List<WorkflowAgent> findByOrgIdOrderByCreatedAtDesc(String orgId);
    Optional<WorkflowAgent> findByIdAndOrgId(Long id, String orgId);
    List<WorkflowAgent> findByTriggerTypeAndEnabledTrue(String triggerType);
    long countByOrgId(String orgId);
}
