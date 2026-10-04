package com.app.alertsvc.repositories;

import com.app.alertsvc.entity.WorkflowRun;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;

public interface WorkflowRunRepository extends JpaRepository<WorkflowRun, Long> {

    List<WorkflowRun> findByWorkflowIdOrderByExecutedAtDesc(Long workflowId, Pageable pageable);

    List<WorkflowRun> findByOrgIdAndMatchedTrueOrderByExecutedAtDesc(String orgId, Pageable pageable);

    /** Rows of [workflowId, evaluations, matched, failed, lastMatchedAt] — only counted since the given time */
    @Query("SELECT r.workflowId, COUNT(r), SUM(CASE WHEN r.matched = true THEN 1 ELSE 0 END), " +
           "SUM(CASE WHEN r.status = 'FAILED' THEN 1 ELSE 0 END), " +
           "MAX(CASE WHEN r.matched = true THEN r.executedAt ELSE NULL END) " +
           "FROM WorkflowRun r WHERE r.orgId = :orgId AND r.executedAt >= :since GROUP BY r.workflowId")
    List<Object[]> statsForOrgSince(@Param("orgId") String orgId, @Param("since") LocalDateTime since);

    @Modifying
    @Query("DELETE FROM WorkflowRun r WHERE r.workflowId = :workflowId")
    void deleteByWorkflowId(@Param("workflowId") Long workflowId);
}
