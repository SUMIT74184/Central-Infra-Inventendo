package com.example.microservice1.Repository;

import com.example.microservice1.model.StockReceipt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface StockReceiptRepository extends JpaRepository<StockReceipt, Long> {

    boolean existsByTenantIdAndReceiptKey(String tenantId, String receiptKey);

    List<StockReceipt> findByTenantIdAndSkuOrderByReceivedAtDesc(String tenantId, String sku);

    List<StockReceipt> findByTenantIdAndPurchaseOrderIdOrderByReceivedAtDesc(String tenantId, Long purchaseOrderId);

    @Query("SELECT r FROM StockReceipt r WHERE r.tenantId = :tenantId AND r.expiryDate IS NOT NULL " +
            "AND r.expiryDate <= :before ORDER BY r.expiryDate ASC")
    List<StockReceipt> findExpiringBefore(@Param("tenantId") String tenantId, @Param("before") LocalDate before);
}
