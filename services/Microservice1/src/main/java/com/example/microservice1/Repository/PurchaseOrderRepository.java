package com.example.microservice1.Repository;

import com.example.microservice1.model.PurchaseOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long> {

    @EntityGraph(attributePaths = {"supplier", "lines"})
    List<PurchaseOrder> findByTenantIdOrderByCreatedAtDesc(String tenantId);

    @EntityGraph(attributePaths = {"supplier", "lines"})
    List<PurchaseOrder> findByTenantIdAndStatusOrderByCreatedAtDesc(String tenantId, PurchaseOrder.Status status);

    @EntityGraph(attributePaths = {"supplier", "lines"})
    Optional<PurchaseOrder> findByIdAndTenantId(Long id, String tenantId);

    /** Serialises concurrent receipts against the same PO. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT po FROM PurchaseOrder po WHERE po.id = :id AND po.tenantId = :tenantId")
    Optional<PurchaseOrder> findForUpdate(@Param("id") Long id, @Param("tenantId") String tenantId);

    boolean existsByTenantIdAndPoNumber(String tenantId, String poNumber);

    boolean existsBySupplierId(Long supplierId);
}
