package com.app.alertsvc.repositories;

import com.app.alertsvc.entity.AgentRun;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;

public interface AgentRunRepository extends JpaRepository<AgentRun, Long> {

    /** Runs belonging to an org: tenants are named "{orgId}-{slug}" or the run was requested by the org */
    String ORG_FILTER = "(r.orgId = :orgId OR r.tenantId = :orgId OR r.tenantId LIKE CONCAT(:orgId, '-%'))";

    @Query("SELECT r FROM AgentRun r WHERE " + ORG_FILTER + " ORDER BY r.startedAt DESC")
    List<AgentRun> findRecentForOrg(@Param("orgId") String orgId, Pageable pageable);

    @Query("SELECT r FROM AgentRun r WHERE r.agentKey = :agentKey AND " + ORG_FILTER + " ORDER BY r.startedAt DESC")
    List<AgentRun> findRecentForOrgAndAgent(@Param("orgId") String orgId, @Param("agentKey") String agentKey, Pageable pageable);

    /** Rows of [agentKey, total, successCount, lastStartedAt] since the given time */
    @Query("SELECT r.agentKey, COUNT(r), SUM(CASE WHEN r.status = 'SUCCESS' THEN 1 ELSE 0 END), MAX(r.startedAt) " +
           "FROM AgentRun r WHERE r.startedAt >= :since AND " + ORG_FILTER + " GROUP BY r.agentKey")
    List<Object[]> statsForOrgSince(@Param("orgId") String orgId, @Param("since") LocalDateTime since);
}
