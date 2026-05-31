package org.app.movementmcs.Repository;

import org.app.movementmcs.Entity.MovementTracking;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MovementTrackingRepository extends JpaRepository<MovementTracking, Long> {
    
    List<MovementTracking> findByMovementIdOrderByTimestampAsc(Long movementId);
    
    Optional<MovementTracking> findFirstByMovementIdOrderByTimestampDesc(Long movementId);

    void deleteByMovementId(Long movementId);
}
